// 把用藥排程轉成 iCalendar（.ics），讓手機內建行事曆在吃藥時間跳出系統提醒。前後端共用的純函式。
import { occurrences } from "@/lib/schedule";
import { isValidTime, todayTaipei, toUtcIso } from "@/lib/time";

const BYDAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const enc = new TextEncoder();

// 文字欄位跳脫（RFC 5545 3.3.11）
const esc = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

// 每行最多 75 個位元組，中文是 3 個位元組，不能切在字的中間
export function fold(line) {
  const out = [];
  let cur = "", size = 0, limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > limit) {
      out.push(cur);
      cur = ""; size = 0; limit = 74; // 續行開頭有一個空白
    }
    cur += ch; size += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const local = (date, time) => `${date.replace(/-/g, "")}T${time.replace(":", "")}00`;
const utc = (iso) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");

function rrule(s, endDate) {
  const until = endDate ? `;UNTIL=${utc(toUtcIso(endDate, "23:59"))}` : "";
  if (s.pattern === "daily") return `RRULE:FREQ=DAILY${until}`;
  if (s.pattern === "weekdays") return `RRULE:FREQ=WEEKLY;BYDAY=${[...new Set((s.weekdays || []).map(Number))].sort().map((d) => BYDAY[d]).join(",")}${until}`;
  if (s.pattern === "interval") return `RRULE:FREQ=DAILY;INTERVAL=${Math.max(2, Number(s.interval_days) || 2)}${until}`;
  return null;
}

/**
 * schedules、meds：資料庫原始資料；hideNames：鎖定畫面不顯示藥名；appUrl：點行事曆事件可回到 App
 * 回傳 { ics, count }，count 是產生的提醒數（不含「需要時才吃」與已結束的排程）
 */
export function buildIcs({ schedules = [], meds = [], hideNames = true, appUrl = "", today = todayTaipei(), stamp = new Date().toISOString() }) {
  const medById = Object.fromEntries(meds.map((m) => [m.id, m]));
  const ev = [];
  for (const s of schedules) {
    const med = medById[s.medication_id];
    if (!med || med.status === "ended" || med.status === "paused") continue;
    if (s.status !== "active" || !s.enabled || s.pattern === "prn") continue;
    const end = s.long_term ? null : s.end_date || null;
    if (end && end < today) continue;
    const name = [med.name, med.dose_amount ? `${med.dose_amount}${med.dose_unit || ""}` : ""].filter(Boolean).join(" ");
    const times = [...new Set((s.times || []).filter(isValidTime))].sort();
    times.forEach((time) => {
      const idx = (s.times || []).indexOf(time);
      const label = s.time_labels?.[idx] || "";
      const summary = hideNames ? `藥記得｜${label || "吃藥時間"}` : `藥記得｜${label ? `${label} ` : ""}${name}`;
      const desc = `${hideNames ? "該吃藥了" : `該吃 ${name} 了`}。吃完請打開藥記得按「我已經吃好了」${appUrl ? `：${appUrl}/home` : ""}`;
      const one = { dur: "PT15M", summary, desc };
      const from = !s.start_date || s.start_date < today ? today : s.start_date;
      if (s.pattern === "dates") {
        (s.dates || []).filter((d) => d >= today && (!end || d <= end)).sort().forEach((d) => ev.push({ ...one, uid: `${s.id}-${time}-${d}`, date: d, time }));
        return;
      }
      const firstOcc = occurrences({ ...s, status: "active", enabled: true }, from, 400).find((o) => o.time === time);
      if (!firstOcc) return;
      ev.push({ ...one, uid: `${s.id}-${time}`, date: firstOcc.date, time, rule: rrule(s, end) });
    });
  }
  const L = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MedRemember//藥記得//ZH-TW", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:藥記得 吃藥提醒", "X-WR-TIMEZONE:Asia/Taipei",
    "BEGIN:VTIMEZONE", "TZID:Asia/Taipei", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0800", "TZOFFSETTO:+0800", "TZNAME:CST", "END:STANDARD", "END:VTIMEZONE",
  ];
  for (const e of ev) {
    L.push(
      "BEGIN:VEVENT", `UID:${e.uid}@med-remember`, `DTSTAMP:${utc(stamp)}`, `DTSTART;TZID=Asia/Taipei:${local(e.date, e.time)}`, `DURATION:${e.dur}`,
      `SUMMARY:${esc(e.summary)}`, `DESCRIPTION:${esc(e.desc)}`,
    );
    if (e.rule) L.push(e.rule);
    if (appUrl) L.push(`URL:${appUrl}/home`);
    L.push("TRANSP:TRANSPARENT", "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.summary)}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return { ics: L.map(fold).join("\r\n") + "\r\n", count: ev.length };
}

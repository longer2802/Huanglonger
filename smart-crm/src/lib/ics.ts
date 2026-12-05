// 匯出 iCalendar (.ics)：可匯入 Google 日曆、iPhone 行事曆、Outlook。
// 這是「一次性匯出」，不是雙向同步；之後在 App 修改不會自動更新到手機行事曆。
import { addDays } from "./dates";
import type { Task } from "./tasks";
import type { Appointment } from "./types";

function esc(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

const ymd = (d: string) => d.replace(/-/g, "");

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

export function buildIcs(appointments: Appointment[], tasks: Task[]): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CRM//ZH-TW", "CALSCALE:GREGORIAN", "X-WR-TIMEZONE:Asia/Taipei"];
  const st = stamp();
  for (const a of appointments) {
    if (a.deletedAt || a.cancelled) continue;
    lines.push("BEGIN:VEVENT", `UID:${a.id}@smart-crm`, `DTSTAMP:${st}`);
    if (a.time) {
      const [h, m] = a.time.split(":").map(Number);
      const startMin = h * 60 + m;
      const endMin = startMin + (a.durationMin || 60);
      const dayShift = Math.floor(endMin / 1440);
      const end = endMin % 1440;
      const t = (x: number) => `${String(Math.floor(x / 60)).padStart(2, "0")}${String(x % 60).padStart(2, "0")}00`;
      lines.push(`DTSTART;TZID=Asia/Taipei:${ymd(a.date)}T${t(startMin)}`, `DTEND;TZID=Asia/Taipei:${ymd(addDays(a.date, dayShift))}T${t(end)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${ymd(a.date)}`, `DTEND;VALUE=DATE:${ymd(addDays(a.date, 1))}`);
    }
    lines.push(`SUMMARY:${esc(a.title + (a.timeTbd ? "（時間待確認）" : ""))}`);
    if (a.location) lines.push(`LOCATION:${esc(a.location)}`);
    if (a.note) lines.push(`DESCRIPTION:${esc(a.note)}`);
    lines.push("END:VEVENT");
  }
  for (const t of tasks) {
    if (t.done || t.source === "appointment") continue;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${t.key.replace(/[^\w-]/g, "_")}@smart-crm`,
      `DTSTAMP:${st}`,
      `DTSTART;VALUE=DATE:${ymd(t.effectiveDue)}`,
      `DTEND;VALUE=DATE:${ymd(addDays(t.effectiveDue, 1))}`,
      `SUMMARY:${esc(t.title)}`,
    );
    if (t.detail) lines.push(`DESCRIPTION:${esc(t.detail)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  // RFC 5545：每行最多 75 octets，超過要折行
  return lines.map(fold).join("\r\n") + "\r\n";
}

function fold(line: string) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}


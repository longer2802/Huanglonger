// 報表統計（純函式）：「服藥確認率」= 已記錄服用的項目 / 應確認項目，不代表實際服藥證明
import { addDays } from "@/lib/time";

export function summarize(events, from, to) {
  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const byDay = Object.fromEntries(days.map((d) => [d, { date: d, total: 0, done: 0, overdue: 0, uncertain: 0 }]));
  const byTime = {};
  let total = 0, done = 0, overdue = 0, uncertain = 0;
  for (const e of events) {
    const row = byDay[e.date];
    if (!row) continue;
    for (const it of e.items) {
      row.total++; total++;
      if (it.status === "taken") { row.done++; done++; }
      else if (it.status === "uncertain") { row.uncertain++; uncertain++; }
      else if (e.status === "overdue" || (e.status !== "upcoming" && Date.parse(e.expires_at || 0) < Date.now())) {
        row.overdue++; overdue++;
        byTime[e.time] = (byTime[e.time] || 0) + 1;
      }
    }
  }
  const worst = Object.entries(byTime).sort((a, b) => b[1] - a[1])[0] || null;
  return { days: Object.values(byDay).map((r) => ({ ...r, rate: r.total ? Math.round((r.done / r.total) * 100) : null })), total, done, overdue, uncertain, rate: total ? Math.round((done / total) * 100) : null, worstTime: worst ? { time: worst[0], count: worst[1] } : null };
}

const STATUS_TXT = { taken: "已記錄服用", pending: "未確認", uncertain: "不確定", skipped: "未服用" };
export function toCsv(events, name) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [["姓名", "日期", "時間", "時段", "藥名", "每次劑量", "狀態", "確認時間", "確認者"].map(esc).join(",")];
  for (const e of events) for (const it of e.items) lines.push([name, e.date, e.time, e.label, it.med_name, it.dose_text, STATUS_TXT[it.status] || it.status, it.taken_at ? new Date(it.taken_at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" }) : "", it.taken_by_name || ""].map(esc).join(","));
  return "\uFEFF" + lines.join("\r\n");
}

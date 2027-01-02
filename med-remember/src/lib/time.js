// 台灣時間（Asia/Taipei，UTC+8，無夏令時間）工具：資料庫一律存 UTC ISO
const OFFSET = 8 * 3600 * 1000;
const pad = (n) => String(n).padStart(2, "0");

export function taipeiParts(d = new Date()) {
  const t = new Date(new Date(d).getTime() + OFFSET);
  return {
    date: `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`,
    time: `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`,
    dow: t.getUTCDay(),
    hour: t.getUTCHours(),
  };
}
export const todayTaipei = (d) => taipeiParts(d).date;
export function toUtcIso(date, time = "00:00") {
  return new Date(`${date}T${time}:00+08:00`).toISOString();
}
export function addDays(date, n) {
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}
export function dowOf(date) {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}
export const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
export function fmtDate(date) {
  const [, m, d] = date.split("-").map(Number);
  return `${m}月${d}日（${WEEKDAYS[dowOf(date)]}）`;
}
export function fmtTime(iso) {
  return taipeiParts(iso).time;
}
export function fmtDateTime(iso) {
  if (!iso) return "";
  const p = taipeiParts(iso);
  return `${fmtDate(p.date)} ${p.time}`;
}
export function isValidTime(s) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ""));
}
export function isValidDate(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}
export function minutesLabel(ms) {
  const m = Math.round(ms / 60000);
  if (Math.abs(m) < 60) return `${Math.abs(m)} 分鐘`;
  const h = Math.floor(Math.abs(m) / 60);
  const r = Math.abs(m) % 60;
  return r ? `${h} 小時 ${r} 分` : `${h} 小時`;
}

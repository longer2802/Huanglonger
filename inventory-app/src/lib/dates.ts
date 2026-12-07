// 日期一律以台北時間的 YYYY-MM-DD 計算。

export function today(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" });
}

export function addDays(date: string, n: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 週一為一週的第一天 */
export function weekStart(date: string): string {
  const d = new Date(date + "T00:00:00Z");
  const dow = (d.getUTCDay() + 6) % 7;
  return addDays(date, -dow);
}

export function monthStart(date: string): string {
  return date.slice(0, 7) + "-01";
}

export function md(date: string): string {
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
}

const WD = ["日", "一", "二", "三", "四", "五", "六"];
export function weekday(date: string): string {
  return WD[new Date(date + "T00:00:00Z").getUTCDay()];
}

export function newId(prefix = ""): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

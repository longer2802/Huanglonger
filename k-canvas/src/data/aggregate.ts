// 日K → 週K、月K（依台北交易日期聚合）
import type { Bar, Timeframe } from "./types";

/** ISO 週的週一日期（YYYY-MM-DD）作為分組鍵。日期本身就是台北交易日，不需時區換算 */
export function weekKey(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = Date.UTC(y, m - 1, d);
  const dow = new Date(t).getUTCDay(); // 0=日
  const monday = new Date(t - ((dow + 6) % 7) * 86400000);
  return monday.toISOString().slice(0, 10);
}
export const monthKey = (date: string) => date.slice(0, 7);

/**
 * 開盤＝第一筆、最高＝最高值、最低＝最低值、收盤＝最後一筆、成交量加總。
 * K棒時間使用該期第一個實際交易日。
 */
export function aggregate(daily: Bar[], tf: Timeframe): Bar[] {
  if (tf === "D") return daily;
  const keyOf = tf === "W" ? weekKey : monthKey;
  const out: Bar[] = [];
  let cur: Bar | null = null;
  let curKey = "";
  for (const b of daily) {
    const k = keyOf(b.time);
    if (!cur || k !== curKey) {
      if (cur) out.push(cur);
      cur = { ...b };
      curKey = k;
    } else {
      cur.high = Math.max(cur.high, b.high);
      cur.low = Math.min(cur.low, b.low);
      cur.close = b.close;
      cur.volume += b.volume;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** 台北時間今天 YYYY-MM-DD */
export function taipeiToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * 86400000).toISOString().slice(0, 10);
}
export function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
}

/** from～to 之間每個月的第一天（YYYY-MM-01） */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = +from.slice(0, 4), m = +from.slice(5, 7);
  const ey = +to.slice(0, 4), em = +to.slice(5, 7);
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, "0")}-01`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}

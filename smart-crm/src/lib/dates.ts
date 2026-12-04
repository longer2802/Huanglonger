// 日期工具：一律以 Asia/Taipei 的「日曆日期」(YYYY-MM-DD) 計算，避免時區造成差一天。
import type { DateStr } from "./types";

export const TZ = "Asia/Taipei";

const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** 某個時間點在台北是哪一天 */
export function taipeiDate(d: Date = new Date()): DateStr {
  return fmt.format(d);
}

let fixedToday: DateStr | null = null;
/** 測試用：固定「今天」 */
export function setTodayForTest(d: DateStr | null) {
  fixedToday = d;
}
export function today(): DateStr {
  return fixedToday ?? taipeiDate();
}

export function isDateStr(s: unknown): s is DateStr {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

export function parts(s: DateStr): [number, number, number] {
  const [y, m, d] = s.split("-").map(Number);
  return [y, m, d];
}

export function make(y: number, m: number, d: number): DateStr {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function isLeap(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number) {
  return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

/** 以 UTC 計算純日期，不受本機時區影響 */
function toUtc(s: DateStr) {
  const [y, m, d] = parts(s);
  return Date.UTC(y, m - 1, d);
}

export function addDays(s: DateStr, n: number): DateStr {
  const t = new Date(toUtc(s) + n * 86400000);
  return make(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** 日曆月份加減：1/31 + 1 個月 = 2/28（閏年 2/29）；跨年度自動進位 */
export function addMonths(s: DateStr, n: number): DateStr {
  const [y, m, d] = parts(s);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return make(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

/** b - a 相差幾天 */
export function diffDays(a: DateStr, b: DateStr): number {
  return Math.round((toUtc(b) - toUtc(a)) / 86400000);
}

export function ageOn(birthday: DateStr | undefined | "", on: DateStr = today()): number | null {
  if (!birthday || !isDateStr(birthday)) return null;
  const [by, bm, bd] = parts(birthday);
  const [y, m, d] = parts(on);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age--;
  return age >= 0 ? age : null;
}

/** 下一次生日（2/29 生日在平年用 2/28） */
export function nextBirthday(birthday: DateStr, from: DateStr = today()): DateStr {
  const [, bm, bd] = parts(birthday);
  const [y] = parts(from);
  for (const yy of [y, y + 1]) {
    const cand = make(yy, bm, Math.min(bd, daysInMonth(yy, bm)));
    if (diffDays(from, cand) >= 0) return cand;
  }
  return make(y + 1, bm, Math.min(bd, daysInMonth(y + 1, bm)));
}

export function startOfMonth(s: DateStr): DateStr {
  const [y, m] = parts(s);
  return make(y, m, 1);
}
export function endOfMonth(s: DateStr): DateStr {
  const [y, m] = parts(s);
  return make(y, m, daysInMonth(y, m));
}
/** 週一為一週開始 */
export function startOfWeek(s: DateStr): DateStr {
  const dow = new Date(toUtc(s)).getUTCDay(); // 0=日
  return addDays(s, -((dow + 6) % 7));
}
export function startOfQuarter(s: DateStr): DateStr {
  const [y, m] = parts(s);
  return make(y, Math.floor((m - 1) / 3) * 3 + 1, 1);
}
export function startOfYear(s: DateStr): DateStr {
  return make(parts(s)[0], 1, 1);
}

export function inRange(d: DateStr | undefined | "", from: DateStr, to: DateStr) {
  return !!d && d >= from && d <= to;
}

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
export function weekdayLabel(s: DateStr) {
  return WEEK[new Date(toUtc(s)).getUTCDay()];
}

export function fmtDate(s: DateStr | undefined | "") {
  if (!s) return "—";
  const [y, m, d] = parts(s);
  return `${y}/${m}/${d}`;
}

export function fmtLongToday(s: DateStr = today()) {
  const [y, m, d] = parts(s);
  return `${y} 年 ${m} 月 ${d} 日（${weekdayLabel(s)}）`;
}

/** ISO 時間在台北的日期 */
export function isoToDate(iso: string): DateStr {
  return taipeiDate(new Date(iso));
}

export function nowIso() {
  return new Date().toISOString();
}

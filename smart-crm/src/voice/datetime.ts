// DateTimeParser：繁體中文自然語言日期與時間（Asia/Taipei）。
// 原則：說得出明確日期才給日期；「下週找時間」這類只給區間（window），不擅自指定某一天；
// 沒有明確時間就標示 timeTbd，由使用者確認。
import { addDays, addMonths, endOfMonth, make, parts, startOfWeek, today } from "../lib/dates";
import type { DateStr } from "../lib/types";
import { CN_NUM, cnToNumber } from "./normalize";

export interface ParsedWhen {
  /** 明確日期（kind = exact） */
  date?: DateStr;
  /** 區間（kind = window），例如「下週」「下個月」 */
  windowStart?: DateStr;
  windowEnd?: DateStr;
  kind: "exact" | "window";
  /** HH:MM；沒有說時間則為空 */
  time?: string;
  /** 每月固定日 */
  monthlyDay?: number;
  /** 原文 */
  text: string;
  /** 顯示用：2026/12/9（三）14:00 */
  label: string;
  warnings: string[];
}

const WD: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7, "1": 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7 };
const WEEK_WORD = "(?:週|禮拜|星期)";
const N = `(?:\\d+|${CN_NUM}+)`;

const WEEK_LABEL = ["日", "一", "二", "三", "四", "五", "六"];
function wd(d: DateStr) {
  const [y, m, dd] = parts(d);
  return new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
}
export function dateLabel(d: DateStr) {
  const [y, m, dd] = parts(d);
  return `${y}/${m}/${dd}（${WEEK_LABEL[wd(d)]}）`;
}
const num = (s: string) => cnToNumber(s) ?? NaN;

/** 解析時間：下午兩點、晚上七點半、上午九點、14點30分、14:30、中午 */
export function parseTime(text: string): { time: string; text: string } | null {
  const colon = text.match(/(?<!\d)([01]?\d|2[0-3])[:：]([0-5]\d)(?!\d)/);
  if (colon) {
    const pre = text.slice(0, colon.index).match(/(上午|早上|中午|下午|晚上|傍晚|凌晨)\s*$/)?.[1];
    let h = Number(colon[1]);
    if (pre && /下午|晚上|傍晚/.test(pre) && h < 12) h += 12;
    return { time: `${String(h).padStart(2, "0")}:${colon[2]}`, text: (pre ?? "") + colon[0] };
  }
  const re = new RegExp(`(上午|早上|早|中午|下午|晚上|晚|傍晚|凌晨)?\\s*(${N})\\s*(?:點|時)(?:\\s*(半|一刻|三刻|(${N})\\s*分?))?`);
  const m = text.match(re);
  if (m) {
    let h = num(m[2]);
    if (!Number.isFinite(h) || h > 24) return null;
    let min = 0;
    if (m[3] === "半") min = 30;
    else if (m[3] === "一刻") min = 15;
    else if (m[3] === "三刻") min = 45;
    else if (m[4]) min = num(m[4]);
    if (!Number.isFinite(min) || min > 59) return null;
    const p = m[1] ?? "";
    if (/下午|晚|傍晚/.test(p) && h < 12) h += 12;
    if (p === "中午" && h < 6) h += 12;
    if (/凌晨/.test(p) && h === 12) h = 0;
    if (h === 24) h = 0;
    return { time: `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`, text: m[0] };
  }
  const noon = text.match(/中午(?!\d|[一二三四五六七八九十])/);
  if (noon) return { time: "12:00", text: "中午" };
  return null;
}

/**
 * 解析一段文字中的第一個日期／區間＋時間。
 * now：口述當下的台北日期（預設今天）；nowTime：口述當下時間 HH:MM（用來提醒已過去的時間）。
 */
export function parseWhen(text: string, now: DateStr = today(), nowTime?: string): ParsedWhen | null {
  const t = text;
  let date: DateStr | undefined;
  let windowStart: DateStr | undefined;
  let windowEnd: DateStr | undefined;
  let monthlyDay: number | undefined;
  let matched = "";
  const warnings: string[] = [];
  const weekStart = startOfWeek(now); // 週一

  const tryRe = (re: RegExp) => {
    const m = t.match(re);
    if (m && !matched) matched = m[0];
    return m;
  };

  let m: RegExpMatchArray | null;
  if ((m = tryRe(/每(?:個)?月\s*(\d+|[一二三四五六七八九十]+)\s*(?:號|日)/))) {
    monthlyDay = num(m[1]);
    const [y, mo] = parts(now);
    const cand = clampDay(make(y, mo, 1), monthlyDay);
    date = cand >= now ? cand : clampDay(addMonths(make(y, mo, 1), 1), monthlyDay);
  } else if ((m = tryRe(/大後天/))) date = addDays(now, 3);
  else if ((m = tryRe(/後天/))) date = addDays(now, 2);
  else if ((m = tryRe(/明天|明日/))) date = addDays(now, 1);
  else if ((m = tryRe(/今天|今日|今晚|今早|剛剛|剛才/))) date = now;
  else if ((m = tryRe(/昨天|昨日/))) date = addDays(now, -1);
  else if ((m = tryRe(new RegExp(`(下下|下|這個|這|本|上)?\\s*${WEEK_WORD}\\s*([一二三四五六日天1-7])`)))) {
    const off = m[1] === "下下" ? 14 : m[1] === "下" ? 7 : m[1] === "上" ? -7 : 0;
    const target = addDays(weekStart, WD[m[2]] - 1 + off);
    // 只說「週三」且這週已過 → 下週三
    date = !m[1] && target < now ? addDays(target, 7) : target;
  } else if ((m = tryRe(new RegExp(`(${N})\\s*(天|週|個?禮拜|個?星期|個月)\\s*(?:後|之後|以後)`)))) {
    const n = num(m[1]);
    if (m[2] === "天") date = addDays(now, n);
    else if (m[2] === "個月") date = addMonths(now, n);
    else date = addDays(now, 7 * n);
  } else if ((m = tryRe(new RegExp(`(?:(\\d{4})\\s*年\\s*)?(${N})\\s*月\\s*(${N})\\s*(?:號|日)`)))) {
    const y = m[1] ? Number(m[1]) : parts(now)[0];
    const mo = num(m[2]);
    const d = num(m[3]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      date = make(y, mo, d);
      if (!m[1] && date < now) date = make(y + 1, mo, d);
    }
  } else if ((m = tryRe(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])/))) {
    const [y] = parts(now);
    date = make(y, Number(m[1]), Number(m[2]));
    if (date < now) date = make(y + 1, Number(m[1]), Number(m[2]));
  } else if ((m = tryRe(/下個?月\s*(\d+|[一二三四五六七八九十]+)\s*(?:號|日)/))) {
    date = clampDay(addMonths(make(parts(now)[0], parts(now)[1], 1), 1), num(m[1]));
  } else if ((m = tryRe(/下個?月底/))) date = endOfMonth(addMonths(now, 1));
  else if ((m = tryRe(/(這個?月|本月)?月底/))) date = endOfMonth(now);
  else if ((m = tryRe(/(?<![一-龥\d])(\d{1,2}|[一二三四五六七八九十]+)\s*(?:號|日)(?![子期])/))) {
    const d = num(m[1]);
    const [y, mo] = parts(now);
    if (d >= 1 && d <= 31) {
      date = clampDay(make(y, mo, 1), d);
      if (date < now) date = clampDay(addMonths(make(y, mo, 1), 1), d);
    }
  } else if ((m = tryRe(/下下(?:週|個?禮拜|個?星期)/))) {
    windowStart = addDays(weekStart, 14);
    windowEnd = addDays(weekStart, 20);
  } else if ((m = tryRe(/下(?:週|個?禮拜|個?星期)/))) {
    windowStart = addDays(weekStart, 7);
    windowEnd = addDays(weekStart, 13);
  } else if ((m = tryRe(/(這|本)(?:週|個?禮拜|個?星期)/))) {
    windowStart = now;
    windowEnd = addDays(weekStart, 6);
  } else if ((m = tryRe(/下個?月/))) {
    const first = addMonths(make(parts(now)[0], parts(now)[1], 1), 1);
    windowStart = first;
    windowEnd = endOfMonth(first);
  } else if ((m = tryRe(/(這|本)個?月/))) {
    windowStart = now;
    windowEnd = endOfMonth(now);
  }

  const tm = parseTime(t);
  if (!date && !windowStart && !tm) return null;
  if (!date && !windowStart && tm) date = now; // 只說「下午三點」= 今天
  const time = tm?.time;
  const kind = date ? "exact" : "window";
  if (kind === "window" && time) warnings.push("只有時間、沒有確定日期，請確認是哪一天");
  if (date && date < now) warnings.push("這個日期已經過去");
  if (date && date === now && time && nowTime && time < nowTime) warnings.push("這個時間已經過去");
  const label =
    kind === "exact"
      ? `${dateLabel(date!)}${time ? ` ${time}` : "（時間待確認）"}${monthlyDay ? `・每月 ${monthlyDay} 號` : ""}`
      : `待安排：${dateLabel(windowStart!)}～${dateLabel(windowEnd!)}`;
  return { date, windowStart, windowEnd, kind, time, monthlyDay, text: [matched, tm?.text].filter(Boolean).join(" "), label, warnings };
}

function clampDay(firstOfMonth: DateStr, d: number): DateStr {
  const end = endOfMonth(firstOfMonth);
  const [y, m] = parts(firstOfMonth);
  return make(y, m, Math.min(d, Number(end.slice(8))));
}

/** 台北目前時間 HH:MM */
export function nowTimeTaipei(d = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}

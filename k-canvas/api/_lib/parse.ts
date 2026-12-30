// 解析 TWSE／TPEx／FinMind 回傳格式（純函式，可在瀏覽器與 Serverless 共用）
import type { Bar } from "../../src/data/types";

/** 「1,234.5」→ 1234.5；「--」「---」「X0.00」「」→ null */
export function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const s = v.replace(/,/g, "").replace(/<[^>]*>/g, "").trim();
  if (!s || /^-+$/.test(s)) return null;
  const n = Number(s.replace(/^[+X]/, ""));
  return Number.isFinite(n) ? n : null;
}

/** 民國日期「115/12/01」或「1151201」→「2026-12-01」；西元「2026/12/01」「20261201」也可 */
export function rocToIso(v: string): string | null {
  const s = v.trim().replace(/[＊*]/g, "");
  let m = /^(\d{2,4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/.exec(s);
  let y: number, mo: number, d: number;
  if (m) {
    y = +m[1]; mo = +m[2]; d = +m[3];
  } else if ((m = /^(\d{3})(\d{2})(\d{2})$/.exec(s)) || (m = /^(\d{4})(\d{2})(\d{2})$/.exec(s))) {
    y = +m[1]; mo = +m[2]; d = +m[3];
  } else return null;
  if (y < 1000) y += 1911;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export interface ParseOut {
  bars: Bar[];
  skipped: { date: string; reason: string }[];
}

function pushBar(out: ParseOut, date: string | null, o: number | null, h: number | null, l: number | null, c: number | null, v: number | null) {
  if (!date) return;
  if (o == null || h == null || l == null || c == null) {
    out.skipped.push({ date, reason: "當日無成交（可能停牌或無交易）" });
    return;
  }
  if (h < l || o <= 0 || c <= 0) {
    out.skipped.push({ date, reason: "資料異常（最高價低於最低價或價格為 0）" });
    return;
  }
  out.bars.push({ time: date, open: o, high: Math.max(h, o, c), low: Math.min(l, o, c), close: c, volume: v ?? 0 });
}

function idx(fields: string[], ...names: string[]) {
  for (const n of names) {
    const i = fields.findIndex((f) => f.replace(/\s/g, "").includes(n));
    if (i >= 0) return i;
  }
  return -1;
}

/**
 * TWSE 個股日成交資訊（STOCK_DAY）
 * { stat: "OK", fields: ["日期","成交股數","成交金額","開盤價","最高價","最低價","收盤價","漲跌價差","成交筆數"], data: [[...]] }
 */
export function parseTwseStockDay(json: any): ParseOut {
  const out: ParseOut = { bars: [], skipped: [] };
  if (!json || (json.stat && json.stat !== "OK")) return out;
  const fields: string[] = json.fields ?? json.tables?.[0]?.fields ?? [];
  const data: unknown[][] = json.data ?? json.tables?.[0]?.data ?? [];
  const iD = idx(fields, "日期"), iV = idx(fields, "成交股數"), iO = idx(fields, "開盤"), iH = idx(fields, "最高"), iL = idx(fields, "最低"), iC = idx(fields, "收盤");
  if (iD < 0 || iO < 0 || iC < 0) return out;
  for (const r of data) pushBar(out, rocToIso(String(r[iD])), num(r[iO]), num(r[iH]), num(r[iL]), num(r[iC]), num(r[iV]));
  return out;
}

/**
 * TPEx 上櫃個股日成交（tradingStock）。成交量單位為「仟股（張）」，換算成股數。
 * { tables: [{ fields: ["日 期","成交張數","成交仟元","開盤","最高","最低","收盤","漲跌","筆數"], data: [[...]] }] }
 */
export function parseTpexTradingStock(json: any): ParseOut {
  const out: ParseOut = { bars: [], skipped: [] };
  const t = json?.tables?.[0] ?? json;
  const fields: string[] = t?.fields ?? [];
  const data: unknown[][] = t?.data ?? t?.aaData ?? [];
  const iD = idx(fields, "日期"), iV = idx(fields, "成交張數", "成交仟股"), iO = idx(fields, "開盤"), iH = idx(fields, "最高"), iL = idx(fields, "最低"), iC = idx(fields, "收盤");
  if (iD < 0 || iO < 0 || iC < 0) return out;
  for (const r of data) {
    const v = num(r[iV]);
    pushBar(out, rocToIso(String(r[iD])), num(r[iO]), num(r[iH]), num(r[iL]), num(r[iC]), v == null ? null : v * 1000);
  }
  return out;
}

/** FinMind TaiwanStockPrice：{ data: [{ date, open, max, min, close, Trading_Volume }] } */
export function parseFinMind(json: any): ParseOut {
  const out: ParseOut = { bars: [], skipped: [] };
  for (const r of json?.data ?? []) {
    const v = num(r.Trading_Volume);
    // FinMind 對無成交日回傳 0
    const o = num(r.open), c = num(r.close);
    if (!o || !c) {
      out.skipped.push({ date: String(r.date), reason: "當日無成交（可能停牌或無交易）" });
      continue;
    }
    pushBar(out, rocToIso(String(r.date)), o, num(r.max), num(r.min), c, v);
  }
  return out;
}

/** 依日期排序並去除重複（同一天保留後出現的資料） */
export function normalizeBars(bars: Bar[]): Bar[] {
  const m = new Map<string, Bar>();
  for (const b of bars) m.set(b.time, b);
  return [...m.values()].sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
}

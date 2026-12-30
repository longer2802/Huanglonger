// CSV 匯入：驗證格式，不執行任何內容
import type { Bar } from "./types";
import { num, rocToIso, normalizeBars } from "./parse";

export const CSV_MAX_BYTES = 5 * 1024 * 1024;

export interface CsvResult {
  bars: Bar[];
  errors: string[];
  skipped: number;
}

function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === "," || ch === "\t" || ch === ";") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const H: Record<string, string[]> = {
  time: ["date", "time", "日期", "交易日"],
  open: ["open", "開盤", "開盤價"],
  high: ["high", "最高", "最高價", "max"],
  low: ["low", "最低", "最低價", "min"],
  close: ["close", "收盤", "收盤價"],
  volume: ["volume", "vol", "成交量", "成交股數", "trading_volume"],
};

/** 欄位：日期、開、高、低、收、量（量可省略）。支援西元或民國日期、千分位。 */
export function parseCsv(text: string): CsvResult {
  const errors: string[] = [];
  if (text.length > CSV_MAX_BYTES) return { bars: [], errors: ["檔案超過 5 MB 上限"], skipped: 0 };
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { bars: [], errors: ["沒有資料列"], skipped: 0 };
  const head = splitLine(lines[0]).map((s) => s.toLowerCase().replace(/\s/g, ""));
  const col: Record<string, number> = {};
  for (const [k, names] of Object.entries(H)) col[k] = head.findIndex((h) => names.includes(h));
  let start = 1;
  if (col.time < 0 || col.open < 0 || col.close < 0) {
    // 沒有標題列：假設 日期,開,高,低,收,量
    if (rocToIso(splitLine(lines[0])[0] ?? "")) {
      Object.assign(col, { time: 0, open: 1, high: 2, low: 3, close: 4, volume: 5 });
      start = 0;
    } else return { bars: [], errors: ["找不到「日期、開盤、最高、最低、收盤」欄位"], skipped: 0 };
  }
  const bars: Bar[] = [];
  let skipped = 0;
  for (let i = start; i < lines.length; i++) {
    const r = splitLine(lines[i]);
    const t = rocToIso(r[col.time] ?? "");
    const o = num(r[col.open]), h = num(r[col.high]), l = num(r[col.low]), c = num(r[col.close]);
    const v = col.volume >= 0 ? num(r[col.volume]) : 0;
    if (!t || o == null || h == null || l == null || c == null || h < l) {
      skipped++;
      if (errors.length < 5) errors.push(`第 ${i + 1} 列格式不正確，已略過`);
      continue;
    }
    bars.push({ time: t, open: o, high: Math.max(h, o, c), low: Math.min(l, o, c), close: c, volume: v ?? 0 });
  }
  return { bars: normalizeBars(bars), errors, skipped };
}

/**
 * 解析貼上的尺寸表文字（也會用在下一階段的 OCR 結果）。
 * 支援「每列一個尺寸」與「每列一個部位」兩種排法；解析後一定要讓使用者確認。
 */
import type { ChartKey, MeasureType, SizeChart } from "./types";

const KEYWORDS: [ChartKey, RegExp][] = [
  ["inseam", /褲?內長|內側長|跨下長|inseam/i],
  ["outseam", /褲長|外長|outseam|pants\s*length/i],
  ["sleeve", /袖長|sleeve/i],
  ["length", /衣長|身長|總長|length/i],
  ["shoulder", /肩寬|肩|shoulder/i],
  ["chest", /胸圍|胸寬|胸|bust|chest/i],
  ["waist", /腰圍|腰寬|腰|waist/i],
  ["hip", /臀圍|臀寬|臀|hip/i],
  ["thigh", /大腿圍|大腿寬|腿圍|腿寬|thigh/i],
];

const SIZE_RE = /^(XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL|[2-6]L|F|FREE|ONE ?SIZE|\d{2,3})$/i;

export function keyOf(token: string): ChartKey | null {
  for (const [k, re] of KEYWORDS) if (re.test(token)) return k;
  return null;
}

const NUM = /^\d+(?:\.\d+)?(?:\s*[-~～]\s*\d+(?:\.\d+)?)?$/;

function tokenize(line: string): string[] {
  return line
    .replace(/[｜|\t,，;；]/g, " ")
    .replace(/(\d)\s*[~～〜–—]\s*(\d)/g, "$1-$2")
    .replace(/(\d)\s*(cm|公分|吋|inches|inch|in|")(?![a-z])/gi, "$1 ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export interface ParsedChart {
  chart: Pick<SizeChart, "unit" | "measureType" | "columns" | "rows">;
  notes: string[];
}

export function parseChartText(text: string): ParsedChart | null {
  const notes: string[] = [];
  const unit: SizeChart["unit"] = /inch|英吋|吋|\d\s*"/i.test(text) && !/cm|公分/i.test(text) ? "inch" : "cm";
  let measureType: MeasureType = "garmentFull";
  if (/平量|平鋪|平放|單邊|半圍|胸寬|腰寬|臀寬|腿寬/.test(text)) {
    measureType = "garmentFlat";
    notes.push("偵測到「平量／寬」字樣，圍度判定為平量（單邊寬度），計算時會乘以 2。");
  } else if (/適用|身體尺寸|人體|建議身材|body/i.test(text)) {
    measureType = "body";
    notes.push("偵測到「適用」字樣，判定為人體適用尺寸。");
  } else notes.push("沒有看到量法說明，先假設為衣服實際完整圍度，請確認。");
  if (unit === "inch") notes.push("偵測到英吋，計算時會換算成公分（×2.54）。");

  const lines = text.split(/\r?\n/).map(tokenize).filter((t) => t.length);
  if (!lines.length) return null;

  // 排法 A：表頭含部位名稱，每列開頭是尺寸
  const hi = lines.findIndex((t) => t.filter((x) => keyOf(x)).length >= 2);
  if (hi >= 0) {
    const header = lines[hi];
    const cols: (ChartKey | null)[] = header.filter((x) => !/^(尺寸|尺碼|size|碼)$/i.test(x)).map(keyOf);
    const rows: SizeChart["rows"] = [];
    for (const t of lines.slice(hi + 1)) {
      if (!SIZE_RE.test(t[0])) continue;
      const nums = t.slice(1).filter((x) => NUM.test(x));
      const values: Partial<Record<ChartKey, string>> = {};
      cols.forEach((k, i) => {
        if (k && nums[i] !== undefined) values[k] = nums[i];
      });
      rows.push({ size: t[0].toUpperCase(), values });
    }
    const columns = uniq(cols.filter((k): k is ChartKey => !!k));
    if (rows.length && columns.length) return { chart: { unit, measureType, columns, rows }, notes };
  }

  // 排法 B：第一列是尺寸，其他每列開頭是部位
  const si = lines.findIndex((t) => t.filter((x) => SIZE_RE.test(x)).length >= 2);
  if (si >= 0) {
    const sizes = lines[si].filter((x) => SIZE_RE.test(x)).map((s) => s.toUpperCase());
    const rows: SizeChart["rows"] = sizes.map((size) => ({ size, values: {} }));
    const columns: ChartKey[] = [];
    for (const t of lines.slice(si + 1)) {
      const k = keyOf(t[0]);
      if (!k) continue;
      const nums = t.slice(1).filter((x) => NUM.test(x));
      nums.slice(0, sizes.length).forEach((n, i) => (rows[i].values[k] = n));
      if (nums.length) columns.push(k);
    }
    if (columns.length) return { chart: { unit, measureType, columns: uniq(columns), rows }, notes };
  }
  return null;
}

const uniq = <T,>(a: T[]) => [...new Set(a)];

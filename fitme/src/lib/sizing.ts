/**
 * 尺寸推薦引擎：只用使用者量測資料＋賣家尺寸表計算，與穿搭圖片無關。
 * 流程：單位換算 → 平量轉圍度 → 每個部位算鬆量 → 排除關鍵部位過小的尺寸 → 依穿搭偏好挑最接近的。
 */
import type { BodyKey, BodyProfile, ChartKey, Cut, Preference, SizeChart, Stretch } from "./types";

export type FitStatus = "green" | "yellow" | "red" | "grey";

export interface FieldResult {
  key: ChartKey;
  status: FitStatus;
  word: string;
  /** 衣服－身體（cm）；人體尺寸表時為 尺寸表中間值－身體 */
  ease?: number;
  detail: string;
}

export interface SizeResult {
  size: string;
  fields: FieldResult[];
  excluded: boolean;
  reasons: string[];
  score: number;
  overall: string;
}

export interface Recommendation {
  status: "ok" | "insufficient" | "noFit";
  message: string;
  best?: SizeResult;
  alternative?: SizeResult;
  sizes: SizeResult[];
  /** 資料完整程度 0～1：可比較部位／此類商品應比較部位 */
  completeness: number;
  compared: ChartKey[];
  missing: string[];
}

export const DISCLAIMER = "尺寸推薦依照個人量測資料與賣家尺寸表計算，實際穿著仍可能因布料、剪裁及測量誤差而有所不同。";

/** 尺寸表欄位 ↔ 身體量測欄位 */
export const BODY_OF: Record<ChartKey, BodyKey> = { shoulder: "shoulder", chest: "chest", waist: "waist", hip: "hip", length: "upperBody", sleeve: "arm", outseam: "leg", thigh: "thigh", inseam: "inseam" };

type Kind = "top" | "bottom";
const FIELDS: Record<Kind, ChartKey[]> = { top: ["shoulder", "chest", "length"], bottom: ["waist", "hip", "thigh", "outseam", "inseam"] };
/** 缺少就不推薦的部位 */
const REQUIRED: Record<Kind, ChartKey[]> = { top: ["chest"], bottom: ["waist"] };
/** 過小就排除的關鍵部位（長度不足可修改或只是偏短，不排除） */
const CRITICAL: ChartKey[] = ["shoulder", "chest", "waist", "hip", "thigh"];
const WEIGHT: Partial<Record<ChartKey, number>> = { chest: 3, shoulder: 2, length: 1, waist: 3, hip: 2, thigh: 1.5, outseam: 1, inseam: 1 };

/** 鬆量目標（衣服－身體，cm）：[下限, 上限]；初始參考值，可依需求調整 */
export const EASE: Record<ChartKey, Record<Preference, [number, number]>> = {
  chest: { fit: [4, 8], regular: [8, 12], loose: [12, 20] },
  shoulder: { fit: [-1, 2], regular: [0, 3], loose: [2, 8] },
  length: { fit: [-5, 1], regular: [-3, 3], loose: [-2, 8] },
  sleeve: { fit: [-2, 1], regular: [-1, 2], loose: [0, 4] },
  waist: { fit: [0, 2], regular: [1, 4], loose: [3, 8] },
  hip: { fit: [2, 6], regular: [5, 10], loose: [10, 18] },
  thigh: { fit: [2, 6], regular: [5, 10], loose: [10, 18] },
  outseam: { fit: [-3, 2], regular: [-3, 3], loose: [-2, 4] },
  inseam: { fit: [-3, 2], regular: [-3, 3], loose: [-2, 4] },
};

/** 低於此鬆量就是「尺寸不足」（依布料彈性） */
export const HARD_MIN: Partial<Record<ChartKey, Record<Stretch, number>>> = {
  chest: { none: 0, low: -3, high: -8 },
  shoulder: { none: -2, low: -3, high: -4 },
  waist: { none: -1, low: -3, high: -6 },
  hip: { none: 0, low: -3, high: -6 },
  thigh: { none: 0, low: -2, high: -5 },
};

/** "88" → 88；"86-90"、"86~90"、"86～90" → [86,90]；無法解析 → null */
export function parseCell(s: string | undefined): { lo: number; hi: number } | null {
  if (!s) return null;
  const t = s.replace(/[，,]/g, ".").replace(/[～〜~–—]/g, "-").trim();
  const m = t.match(/^(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?$/);
  if (!m) return null;
  const lo = Number(m[1]);
  const hi = m[2] ? Number(m[2]) : lo;
  return lo <= hi ? { lo, hi } : { lo: hi, hi: lo };
}

/** 把尺寸表某格換成公分＋完整圍度（只有平量的圍度欄位才乘 2） */
export function cellToCm(chart: Pick<SizeChart, "unit" | "measureType">, key: ChartKey, raw: string | undefined): { lo: number; hi: number } | null {
  const c = parseCell(raw);
  if (!c) return null;
  let f = chart.unit === "inch" ? 2.54 : 1;
  if (chart.measureType === "garmentFlat" && (key === "chest" || key === "waist" || key === "hip" || key === "thigh")) f *= 2;
  return { lo: round1(c.lo * f), hi: round1(c.hi * f) };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const fmt = (n: number) => `${n > 0 ? "+" : ""}${round1(n)} cm`;

function easeRange(key: ChartKey, pref: Preference, cut: Cut): [number, number] {
  const [lo, hi] = EASE[key][pref];
  // 落肩／寬鬆版：肩線本來就會落在手臂上，肩寬大很多是設計，不算過大
  if (key === "shoulder" && cut === "oversize") return [lo, hi + 12];
  return [lo, hi];
}

function judgeGarment(key: ChartKey, ease: number, pref: Preference, stretch: Stretch, cut: Cut): FieldResult {
  const [lo, hi] = easeRange(key, pref, cut);
  const hard = HARD_MIN[key]?.[stretch];
  const isLen = key === "length" || key === "outseam" || key === "inseam" || key === "sleeve";
  const detail = `衣服比身體 ${fmt(ease)}（理想 ${lo}～${hi} cm）`;
  if (hard !== undefined && ease < hard) return { key, status: "red", word: "尺寸不足", ease, detail };
  if (ease < lo) {
    if (isLen) return { key, status: ease < lo - 6 ? "red" : "yellow", word: "偏短", ease, detail };
    return { key, status: "yellow", word: "稍緊", ease, detail };
  }
  if (ease > hi) {
    if (isLen) return { key, status: "yellow", word: key === "outseam" || key === "inseam" ? "偏長（可修改褲長）" : "偏長", ease, detail };
    return { key, status: ease > hi + 12 ? "red" : "yellow", word: ease > hi + 12 ? "過大" : "稍寬鬆", ease, detail };
  }
  const word = isLen ? "適中" : key === "chest" || key === "hip" || key === "thigh" ? (pref === "fit" ? "合身" : pref === "loose" ? "寬鬆" : "舒適") : "適中";
  return { key, status: "green", word, ease, detail };
}

/** 人體適用尺寸表：身體量測值落在範圍內＝符合 */
function judgeBody(key: ChartKey, body: number, r: { lo: number; hi: number }): FieldResult {
  const mid = (r.lo + r.hi) / 2;
  const range = r.lo === r.hi ? `${r.lo}` : `${r.lo}～${r.hi}`;
  const detail = `您 ${body} cm，此尺寸適用 ${range} cm`;
  const isLen = key === "length" || key === "outseam" || key === "inseam" || key === "sleeve";
  const tol = r.lo === r.hi ? 2 : 1;
  if (body > r.hi + tol) {
    const over = body - r.hi;
    if (isLen) return { key, status: "yellow", word: "偏短", ease: mid - body, detail };
    return { key, status: over > 4 ? "red" : "yellow", word: over > 4 ? "尺寸不足" : "稍緊", ease: mid - body, detail };
  }
  if (body < r.lo - tol) {
    const under = r.lo - body;
    if (isLen) return { key, status: "yellow", word: "偏長", ease: mid - body, detail };
    return { key, status: under > 8 ? "red" : "yellow", word: under > 8 ? "過大" : "稍寬鬆", ease: mid - body, detail };
  }
  return { key, status: "green", word: "符合", ease: mid - body, detail };
}

export function recommend(chart: SizeChart, profile: Pick<BodyProfile, "m" | "preference">, kind: Kind, prefOverride?: Preference): Recommendation {
  const pref = prefOverride ?? profile.preference;
  const fields = FIELDS[kind];
  const cols = chart.columns.filter((k) => fields.includes(k));
  const rows = chart.rows.filter((r) => r.size.trim());
  const compared = fields.filter((k) => cols.includes(k) && profile.m[BODY_OF[k]] && rows.some((r) => cellToCm(chart, k, r.values[k])));
  const completeness = compared.length / fields.length;
  const missing: string[] = [];
  for (const k of REQUIRED[kind]) {
    if (!profile.m[BODY_OF[k]]) missing.push(`您的${bodyName(BODY_OF[k])}`);
    if (!cols.includes(k) || !rows.some((r) => cellToCm(chart, k, r.values[k]))) missing.push(`尺寸表的${nameOf(k)}`);
  }
  const base = { sizes: [] as SizeResult[], completeness, compared, missing };
  if (!chart.confirmed) return { ...base, status: "insufficient", message: "請先確認尺寸表的數據、單位與量法，再計算推薦。" };
  if (!rows.length) return { ...base, status: "insufficient", message: "尺寸表沒有任何尺寸。" };
  if (missing.length) return { ...base, status: "insufficient", message: `資料不足，無法推薦：缺少${missing.join("、")}。` };

  const sizes: SizeResult[] = rows.map((r) => {
    const res: FieldResult[] = fields.map((k) => {
      const body = profile.m[BODY_OF[k]];
      const cell = cols.includes(k) ? cellToCm(chart, k, r.values[k]) : null;
      if (!body || !cell) return { key: k, status: "grey", word: "資料不足", detail: !body ? `尚未填寫${bodyName(BODY_OF[k])}` : "尺寸表沒有這一欄" };
      if (chart.measureType === "body") return judgeBody(k, body, cell);
      return judgeGarment(k, (cell.lo + cell.hi) / 2 - body, pref, chart.stretch, chart.cut);
    });
    const reasons = res.filter((f) => f.status === "red").map((f) => `${nameOf(f.key)}${f.word}（${f.detail}）`);
    const excluded = res.some((f) => f.status === "red" && (CRITICAL.includes(f.key) || f.word === "過大"));
    let score = 0;
    for (const f of res) {
      if (f.ease === undefined || f.status === "grey") continue;
      const w = WEIGHT[f.key] ?? 1;
      if (chart.measureType === "body") score += w * Math.abs(f.ease) / 4;
      else {
        const [lo, hi] = easeRange(f.key, pref, chart.cut);
        const dist = f.ease < lo ? lo - f.ease : f.ease > hi ? f.ease - hi : 0;
        // 範圍內也稍微偏好中間值，讓結果穩定
        score += w * (dist / Math.max(2, (hi - lo) / 2) + Math.abs(f.ease - (lo + hi) / 2) / 100);
      }
    }
    return { size: r.size.trim(), fields: res, excluded, reasons, score: round1(score * 100) / 100, overall: overallOf(res, kind, chart) };
  });

  const ok = sizes.filter((s) => !s.excluded).sort((a, b) => a.score - b.score);
  if (!ok.length) {
    const allSmall = sizes.every((s) => s.fields.some((f) => f.status === "red" && f.word === "尺寸不足"));
    const allBig = sizes.every((s) => s.fields.some((f) => f.status === "red" && f.word === "過大"));
    const message = allSmall ? "這個商品沒有合適尺寸：所有尺寸的關鍵部位都太小，建議尋找更大尺寸或有彈性的款式。" : allBig ? "這個商品沒有合適尺寸：所有尺寸都明顯過大。" : "這個商品沒有合適尺寸：每個尺寸都有關鍵部位不符合條件。";
    return { ...base, sizes, status: "noFit", message };
  }
  return { ...base, sizes, status: "ok", best: ok[0], alternative: ok[1], message: `推薦尺寸：${ok[0].size}` };
}

function overallOf(res: FieldResult[], kind: Kind, chart: SizeChart): string {
  const main = res.find((f) => f.key === (kind === "top" ? "chest" : "hip") && f.ease !== undefined) ?? res.find((f) => f.key === "waist" && f.ease !== undefined);
  if (!main || main.ease === undefined) return "資料不足";
  if (chart.measureType === "body") return main.status === "green" ? "符合尺寸表" : main.word;
  const e = EASE[main.key];
  if (main.ease < e.fit[0]) return "偏緊";
  if (main.ease < e.regular[0]) return "合身";
  if (main.ease <= e.loose[0]) return "一般舒適";
  if (main.ease <= e.loose[1]) return "寬鬆";
  return "非常寬鬆";
}

export const nameOf = (k: ChartKey) => ({ shoulder: "肩寬", chest: "胸圍", waist: "腰圍", hip: "臀圍", length: "衣長", sleeve: "袖長", outseam: "褲長", thigh: "大腿圍", inseam: "褲內長" })[k];
export const bodyName = (k: BodyKey) => ({ height: "身高", weight: "體重", shoulder: "肩寬", chest: "胸圍", waist: "腰圍", hip: "臀圍", upperBody: "上半身長度", leg: "腿長", inseam: "褲內長", thigh: "大腿圍", arm: "手臂長度" })[k];
export const kindFields = (kind: Kind) => FIELDS[kind];

// 規則式商品推薦引擎（不使用任何 AI 服務，完全在本機計算）。
// 分數 = 需求 40 + 族群 25 + 預算 20 + 人生階段 10 + 使用情境 5 = 100。
// 分數代表「資料條件的符合程度」，不是成交機率，也不代表商品一定適合客戶。
// 詳細規則見 docs/RECOMMENDATION_ENGINE.md。
import { ageOn, today } from "./dates";
import type { Customer, DateStr, ID, PricePeriod, Product, Tag } from "./types";
import { REGULATED_CATEGORIES } from "./types";

export const WEIGHTS = { needs: 40, segment: 25, budget: 20, lifeStage: 10, scenario: 5 } as const;
export const PRIMARY_NEED_WEIGHT = 3;
export const SECONDARY_NEED_WEIGHT = 1;
/** 超出預算 20% 以內給一半分數 */
export const BUDGET_TOLERANCE = 1.2;

export type PartStatus = "符合" | "部分符合" | "不符合" | "待確認";

export interface Part {
  points: number;
  max: number;
  status: PartStatus;
  note: string;
}

export interface RecResult {
  customerId: ID;
  productId: ID;
  score: number;
  level: Level;
  excluded: boolean;
  exclusions: string[];
  parts: { needs: Part; segment: Part; budget: Part; lifeStage: Part; scenario: Part };
  matchedNeedIds: ID[];
  matchedSegmentIds: ID[];
  reasons: string[];
  mismatches: string[];
  missing: string[];
  risks: string[];
  regulated: boolean;
}

export type Level = "高度符合" | "值得了解" | "需進一步確認" | "暫不優先推薦" | "已排除";

export const DISCLAIMER = "推薦分數只表示客戶資料與商品條件的符合程度，不代表成交機率，也不代表商品一定適合客戶。實際建議請依客戶完整需求判斷；保險、金融等受監管商品須由具資格的專業人員確認。";

export function levelOf(score: number): Exclude<Level, "已排除"> {
  if (score >= 80) return "高度符合";
  if (score >= 60) return "值得了解";
  if (score >= 40) return "需進一步確認";
  return "暫不優先推薦";
}

type TagMap = Map<ID, Tag>;

export function tagMap(tags: Tag[]): TagMap {
  return new Map(tags.map((t) => [t.id, t]));
}

/** 只計算啟用中的標籤；已合併的標籤指向新標籤 */
function live(ids: ID[] | undefined, tm: TagMap): ID[] {
  const out = new Set<ID>();
  for (const id of ids ?? []) {
    let t = tm.get(id);
    let guard = 0;
    while (t && t.mergedInto && guard++ < 5) t = tm.get(t.mergedInto);
    if (t && t.active && !t.deletedAt) out.add(t.id);
  }
  return [...out];
}

const names = (ids: ID[], tm: TagMap) => ids.map((id) => tm.get(id)?.name ?? "?").join("、");

const PERIOD_LABEL: Record<PricePeriod, string> = { once: "一次性", month: "每月", year: "每年" };

/** 把商品價格換算到客戶預算的週期；不能換算時回傳 null */
export function convertPrice(amount: number, from: PricePeriod, to: PricePeriod): number | null {
  if (from === to) return amount;
  if (from === "month" && to === "year") return amount * 12;
  if (from === "year" && to === "month") return amount / 12;
  return null; // 一次性 ↔ 定期 不能直接比較
}

export function entryPrice(p: Pick<Product, "price" | "priceMin" | "priceMax">): number | null {
  for (const v of [p.price, p.priceMin, p.priceMax]) if (v != null && Number.isFinite(v)) return v;
  return null;
}

export function scoreBudget(c: Customer, p: Product): Part {
  const max = WEIGHTS.budget;
  if (c.budgetMax == null) return { points: 0, max, status: "待確認", note: "客戶預算未填寫（未填不給分）" };
  const price = entryPrice(p);
  if (price == null) return { points: 0, max, status: "待確認", note: "商品價格未填寫" };
  const cc = c.budgetCurrency ?? "TWD";
  if (cc !== p.currency) return { points: 0, max, status: "待確認", note: `幣別不同（客戶 ${cc}、商品 ${p.currency}），不做換算比較` };
  const cp = c.budgetPeriod ?? "once";
  const conv = convertPrice(price, p.pricePeriod, cp);
  if (conv == null) return { points: 0, max, status: "待確認", note: `計價週期不同（客戶${PERIOD_LABEL[cp]}、商品${PERIOD_LABEL[p.pricePeriod]}），無法比較` };
  const shown = `${Math.round(conv).toLocaleString()} ${cc}／${PERIOD_LABEL[cp]}`;
  if (conv <= c.budgetMax) return { points: max, max, status: "符合", note: `價格 ${shown} 在預算內` };
  if (conv <= c.budgetMax * BUDGET_TOLERANCE) return { points: max / 2, max, status: "部分符合", note: `價格 ${shown} 略超出預算（20% 以內）` };
  return { points: 0, max, status: "不符合", note: `價格 ${shown} 超出預算` };
}

export function recommend(c: Customer, p: Product, tags: Tag[] | TagMap, on: DateStr = today()): RecResult {
  const tm = tags instanceof Map ? tags : tagMap(tags);
  const reasons: string[] = [];
  const mismatches: string[] = [];
  const missing: string[] = [];
  const risks: string[] = [];
  const exclusions: string[] = [];

  const cNeeds = live(c.needTagIds, tm);
  const cPrimary = new Set(live(c.primaryNeedTagIds, tm).filter((x) => cNeeds.includes(x)));
  const cSeg = live(c.segmentTagIds, tm);
  const cScen = live(c.scenarioTagIds, tm);
  const cAll = new Set([...cNeeds, ...cSeg, ...cScen, ...live(c.interestTagIds, tm)]);
  const pNeeds = new Set(live(p.needTagIds, tm));
  const pSeg = new Set(live(p.segmentTagIds, tm));
  const pScen = new Set(live(p.scenarioTagIds, tm));

  // ---- 需求（加權：主要需求 ×3，次要需求 ×1）----
  let needs: Part;
  let matchedNeedIds: ID[] = [];
  if (!cNeeds.length) {
    needs = { points: 0, max: WEIGHTS.needs, status: "待確認", note: "客戶需求未填寫" };
    missing.push("客戶需求");
  } else if (!pNeeds.size) {
    needs = { points: 0, max: WEIGHTS.needs, status: "待確認", note: "商品未設定可解決的需求" };
    missing.push("商品可解決的需求");
  } else {
    const w = (id: ID) => (cPrimary.has(id) ? PRIMARY_NEED_WEIGHT : SECONDARY_NEED_WEIGHT);
    const total = cNeeds.reduce((s, id) => s + w(id), 0);
    matchedNeedIds = cNeeds.filter((id) => pNeeds.has(id));
    const covered = matchedNeedIds.reduce((s, id) => s + w(id), 0);
    const pts = Math.round((WEIGHTS.needs * covered) / total * 10) / 10;
    const missPrimary = [...cPrimary].filter((id) => !pNeeds.has(id));
    needs = {
      points: pts,
      max: WEIGHTS.needs,
      status: covered === total ? "符合" : covered > 0 ? "部分符合" : "不符合",
      note: matchedNeedIds.length ? `符合需求：${names(matchedNeedIds, tm)}` : "沒有符合的需求",
    };
    if (matchedNeedIds.length) reasons.push(`可對應客戶需求「${names(matchedNeedIds, tm)}」${matchedNeedIds.some((x) => cPrimary.has(x)) ? "（含主要需求）" : ""}`);
    if (missPrimary.length) mismatches.push(`未涵蓋主要需求：${names(missPrimary, tm)}`);
  }

  // ---- 族群 ----
  let segment: Part;
  const matchedSegmentIds = cSeg.filter((id) => pSeg.has(id));
  if (!cSeg.length) {
    segment = { points: 0, max: WEIGHTS.segment, status: "待確認", note: "客戶族群未填寫" };
    missing.push("客戶族群");
  } else if (!pSeg.size) {
    segment = { points: 0, max: WEIGHTS.segment, status: "待確認", note: "商品未設定適合族群" };
    missing.push("商品適合族群");
  } else if (matchedSegmentIds.length) {
    segment = { points: WEIGHTS.segment, max: WEIGHTS.segment, status: "符合", note: `適合族群：${names(matchedSegmentIds, tm)}` };
    reasons.push(`適合「${names(matchedSegmentIds, tm)}」族群`);
  } else {
    segment = { points: 0, max: WEIGHTS.segment, status: "不符合", note: "客戶族群不在商品適合族群中" };
    mismatches.push("客戶族群不在商品適合族群中");
  }

  // ---- 預算 ----
  const budget = scoreBudget(c, p);
  if (budget.status === "待確認") missing.push(budget.note);
  else if (budget.status === "符合") reasons.push(budget.note);
  else mismatches.push(budget.note);

  // ---- 人生階段 ----
  let lifeStage: Part;
  if (!c.lifeStage) {
    lifeStage = { points: 0, max: WEIGHTS.lifeStage, status: "待確認", note: "客戶人生階段未填寫" };
    missing.push("客戶人生階段");
  } else if (!p.lifeStages.length) {
    lifeStage = { points: 0, max: WEIGHTS.lifeStage, status: "待確認", note: "商品未設定適合人生階段" };
  } else if (p.lifeStages.includes(c.lifeStage)) {
    lifeStage = { points: WEIGHTS.lifeStage, max: WEIGHTS.lifeStage, status: "符合", note: `適合「${c.lifeStage}」` };
    reasons.push(`適合「${c.lifeStage}」人生階段`);
  } else {
    lifeStage = { points: 0, max: WEIGHTS.lifeStage, status: "不符合", note: `商品不是針對「${c.lifeStage}」` };
    mismatches.push(`人生階段不符（${c.lifeStage}）`);
  }

  // ---- 使用情境 ----
  let scenario: Part;
  if (!cScen.length) {
    scenario = { points: 0, max: WEIGHTS.scenario, status: "待確認", note: "客戶使用情境未填寫" };
    missing.push("客戶使用情境");
  } else if (!pScen.size) {
    scenario = { points: 0, max: WEIGHTS.scenario, status: "待確認", note: "商品未設定使用情境" };
  } else {
    const m = cScen.filter((id) => pScen.has(id));
    const pts = Math.round((WEIGHTS.scenario * m.length) / cScen.length * 10) / 10;
    scenario = { points: pts, max: WEIGHTS.scenario, status: m.length === cScen.length ? "符合" : m.length ? "部分符合" : "不符合", note: m.length ? `情境：${names(m, tm)}` : "情境不符" };
    if (m.length) reasons.push(`使用情境「${names(m, tm)}」相符`);
  }

  // ---- 硬性排除條件（符合任一條就排除，不論分數多高）----
  if (p.status !== "active") exclusions.push("商品已停用／停售");
  const ex = live(p.excludeTagIds, tm).filter((id) => cAll.has(id));
  if (ex.length) exclusions.push(`客戶具有排除條件：${names(ex, tm)}`);
  const ns = live(p.notSuitableSegmentTagIds, tm).filter((id) => cSeg.includes(id));
  if (ns.length) exclusions.push(`不適合的族群：${names(ns, tm)}`);
  const req = live(p.requiredTagIds, tm).filter((id) => !cAll.has(id));
  if (req.length) exclusions.push(`缺少必要資格：${names(req, tm)}`);
  if (p.ageMin != null || p.ageMax != null) {
    const age = ageOn(c.birthday, on);
    if (age == null) missing.push("客戶生日（商品有年齡限制，無法確認）");
    else if ((p.ageMin != null && age < p.ageMin) || (p.ageMax != null && age > p.ageMax)) {
      exclusions.push(`年齡 ${age} 歲不在限制範圍 ${p.ageMin ?? 0}–${p.ageMax ?? "∞"} 歲`);
    }
  }
  if (c.rejectedCategories?.includes(p.category)) exclusions.push(`客戶已明確拒絕「${p.category}」類商品`);

  // ---- 限制與風險 ----
  const regulated = REGULATED_CATEGORIES.includes(p.category);
  if (regulated) risks.push("受監管商品：推薦前必須由具資格的專業人員確認適合度");
  if (p.limits) risks.push(`限制：${p.limits}`);
  if (p.risks) risks.push(`風險：${p.risks}`);

  const score = Math.round(needs.points + segment.points + budget.points + lifeStage.points + scenario.points);
  const excluded = exclusions.length > 0;
  return {
    customerId: c.id,
    productId: p.id,
    score,
    level: excluded ? "已排除" : levelOf(score),
    excluded,
    exclusions,
    parts: { needs, segment, budget, lifeStage, scenario },
    matchedNeedIds,
    matchedSegmentIds,
    reasons,
    mismatches,
    missing,
    risks,
    regulated,
  };
}

const byRank = (a: RecResult, b: RecResult) => Number(a.excluded) - Number(b.excluded) || b.score - a.score;

/** 客戶 → 推薦商品 */
export function recommendForCustomer(c: Customer, products: Product[], tags: Tag[], on?: DateStr): RecResult[] {
  const tm = tagMap(tags);
  return products.filter((p) => !p.deletedAt).map((p) => recommend(c, p, tm, on)).sort(byRank);
}

/** 商品 → 適合客戶 */
export function customersForProduct(p: Product, customers: Customer[], tags: Tag[], on?: DateStr): RecResult[] {
  const tm = tagMap(tags);
  return customers.filter((c) => !c.deletedAt).map((c) => recommend(c, p, tm, on)).sort(byRank);
}

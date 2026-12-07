// 純函式：庫存價值、低庫存、建議叫貨量、價格波動、調漲紀錄、進銷統計。都有單元測試。
import { addDays, monthStart, weekStart } from "./dates";
import type { Data, Movement, PriceChange, Product, Settings } from "./types";

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function inventoryValue(products: Product[]): number {
  return round2(products.reduce((s, p) => s + Math.max(0, p.stock) * p.price, 0));
}

export function isLow(p: Product): boolean {
  return p.minStock != null && p.stock <= p.minStock;
}

/**
 * 建議叫貨量：補到「建議補到量」（沒設就補到最低警告量），
 * 再依叫貨包裝量無條件進位，並至少達最低起訂量。不需要叫貨回傳 0。
 */
export function suggestQty(p: Product): number {
  const target = p.parLevel ?? p.minStock;
  if (target == null) return 0;
  let need = target - p.stock;
  if (need <= 0) return 0;
  if (p.packSize && p.packSize > 0) need = Math.ceil(need / p.packSize) * p.packSize;
  if (p.moq && need < p.moq) need = p.packSize && p.packSize > 0 ? Math.ceil(p.moq / p.packSize) * p.packSize : p.moq;
  return round2(need);
}

/** 叫貨數量檢查：低於起訂量、不是包裝量倍數時提醒 */
export function orderWarnings(p: Product, qty: number): string[] {
  const w: string[] = [];
  if (qty <= 0) return w;
  if (p.moq && qty < p.moq) w.push(`低於最低起訂量 ${p.moq}`);
  if (p.packSize && p.packSize > 0 && Math.abs(qty / p.packSize - Math.round(qty / p.packSize)) > 1e-9) w.push(`不是包裝量 ${p.packSize} 的倍數`);
  return w;
}

export function pctChange(from: number, to: number): number | null {
  if (!from) return null;
  return round2(((to - from) / from) * 100);
}

export interface Volatile {
  product: Product;
  count: number;
  min: number;
  max: number;
  /** 期間內最高與最低價差距 % */
  swing: number | null;
  changes: PriceChange[];
}

/** 高波動原物料：settings.volatilityDays 天內價格異動 ≥ settings.volatilityCount 次 */
export function volatileProducts(data: Pick<Data, "products" | "priceChanges">, settings: Settings, now: string): Volatile[] {
  const from = addDays(now, -(settings.volatilityDays - 1));
  const byP = new Map<string, PriceChange[]>();
  for (const c of data.priceChanges) if (c.date >= from && c.date <= now && c.oldPrice !== c.newPrice) byP.set(c.productId, [...(byP.get(c.productId) ?? []), c]);
  const out: Volatile[] = [];
  for (const [pid, cs] of byP) {
    const product = data.products.find((p) => p.id === pid);
    if (!product || cs.length < settings.volatilityCount) continue;
    const sorted = [...cs].sort((a, b) => a.at.localeCompare(b.at));
    const prices = [sorted[0].oldPrice, ...sorted.map((c) => c.newPrice)];
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    out.push({ product, count: cs.length, min, max, swing: pctChange(min, max), changes: sorted });
  }
  return out.sort((a, b) => b.count - a.count || (b.swing ?? 0) - (a.swing ?? 0));
}

/** 調漲紀錄（新到舊） */
export function priceIncreases(priceChanges: PriceChange[]): PriceChange[] {
  return priceChanges.filter((c) => c.newPrice > c.oldPrice).sort((a, b) => b.at.localeCompare(a.at));
}

/** 價格走勢：回傳 days 天內每次變動後的價格點（含期初價格與目前價格） */
export function priceSeries(product: Product, priceChanges: PriceChange[], now: string, days = 90): { date: string; price: number }[] {
  const from = addDays(now, -(days - 1));
  const cs = priceChanges.filter((c) => c.productId === product.id).sort((a, b) => a.at.localeCompare(b.at));
  const inWin = cs.filter((c) => c.date >= from);
  const startPrice = inWin.length ? inWin[0].oldPrice : product.price;
  const pts = [{ date: from, price: startPrice }, ...inWin.map((c) => ({ date: c.date, price: c.newPrice }))];
  pts.push({ date: now, price: product.price });
  return pts;
}

/** 價格趨勢摘要：days 天內有價格變動的品項，依漲跌幅排序 */
export function priceTrends(data: Pick<Data, "products" | "priceChanges">, now: string, days = 30) {
  const from = addDays(now, -(days - 1));
  const ids = new Set(data.priceChanges.filter((c) => c.date >= from).map((c) => c.productId));
  return data.products
    .filter((p) => ids.has(p.id))
    .map((p) => {
      const s = priceSeries(p, data.priceChanges, now, days);
      return { product: p, series: s, change: pctChange(s[0].price, p.price) };
    })
    .sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0));
}

export type Period = "day" | "week" | "month";

export function periodKey(date: string, period: Period): string {
  return period === "day" ? date : period === "week" ? weekStart(date) : monthStart(date);
}

export function periodEnd(key: string, period: Period): string {
  if (period === "day") return key;
  if (period === "week") return addDays(key, 6);
  const d = new Date(key + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + 1);
  return addDays(d.toISOString().slice(0, 10), -1);
}

/** 最近 n 個期間的 key（新到舊） */
export function recentPeriods(now: string, period: Period, n: number): string[] {
  const out: string[] = [];
  let k = periodKey(now, period);
  for (let i = 0; i < n; i++) {
    out.push(k);
    k = periodKey(addDays(k, -1), period);
  }
  return out;
}

export interface Bucket {
  key: string;
  inQty: number;
  outQty: number;
  inAmount: number;
  outAmount: number;
}

/** 依日／週／月統計進貨量、銷貨量與金額（盤點調整不計入） */
export function aggregate(movements: Movement[], period: Period, keys: string[]): Bucket[] {
  const m = new Map(keys.map((k) => [k, { key: k, inQty: 0, outQty: 0, inAmount: 0, outAmount: 0 }]));
  for (const mv of movements) {
    if (mv.type === "adjust") continue;
    const b = m.get(periodKey(mv.date, period));
    if (!b) continue;
    if (mv.type === "in") {
      b.inQty += mv.qty;
      b.inAmount += mv.qty * mv.unitPrice;
    } else {
      b.outQty += mv.qty;
      b.outAmount += mv.qty * mv.unitPrice;
    }
  }
  return keys.map((k) => {
    const b = m.get(k)!;
    return { ...b, inQty: round2(b.inQty), outQty: round2(b.outQty), inAmount: round2(b.inAmount), outAmount: round2(b.outAmount) };
  });
}

/** 某段期間每個產品的進貨與銷貨量 */
export function productBreakdown(movements: Movement[], products: Product[], from: string, to: string) {
  const m = new Map<string, { inQty: number; outQty: number; inAmount: number; outAmount: number }>();
  for (const mv of movements) {
    if (mv.type === "adjust" || mv.date < from || mv.date > to) continue;
    const r = m.get(mv.productId) ?? { inQty: 0, outQty: 0, inAmount: 0, outAmount: 0 };
    if (mv.type === "in") {
      r.inQty += mv.qty;
      r.inAmount += mv.qty * mv.unitPrice;
    } else {
      r.outQty += mv.qty;
      r.outAmount += mv.qty * mv.unitPrice;
    }
    m.set(mv.productId, r);
  }
  return [...m.entries()]
    .map(([id, r]) => {
      const p = products.find((x) => x.id === id);
      return { id, name: p?.name ?? "（已刪除的產品）", unit: p?.unit ?? "", inQty: round2(r.inQty), outQty: round2(r.outQty), inAmount: round2(r.inAmount), outAmount: round2(r.outAmount) };
    })
    .sort((a, b) => b.outAmount + b.inAmount - (a.outAmount + a.inAmount));
}

/** 搜尋：產品名稱、供應商、位置、分類、備註 */
export function matchProduct(p: Product, q: string, data: Pick<Data, "suppliers" | "locations">): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const sup = data.suppliers.find((x) => x.id === p.supplierId)?.name ?? "";
  const loc = data.locations.find((x) => x.id === p.locationId)?.name ?? "";
  return [p.name, sup, loc, p.category, p.note].some((t) => t.toLowerCase().includes(s));
}

export function money(n: number | null | undefined): string {
  if (n == null) return "—";
  return "$" + round2(n).toLocaleString("zh-TW", { maximumFractionDigits: 2 });
}

export function qtyText(n: number): string {
  return round2(n).toLocaleString("zh-TW", { maximumFractionDigits: 2 });
}

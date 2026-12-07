// 測試專用的匿名範例資料（App 裡已不提供「範例資料」按鈕）。
// 產生一份備份檔 JSON，日期以 t 為「今天」往前推，讓總覽與分析表有內容。
import { addDays, newId, today } from "../lib/dates";
import type { Location, Movement, PriceChange, Product, Supplier } from "../lib/types";

export function demoBackup(t = today()): string {
  const now = t + "T03:00:00.000Z";
  const loc = (name: string, sort: number): Location => ({ id: newId("l"), name, sort });
  const L = [loc("工作台", 1), loc("冰箱區", 2), loc("冷凍庫", 3), loc("庫房", 4)];
  const sup = (name: string, deliveryTime: string, minOrder: number): Supplier => ({ id: newId("s"), name, phone: "0900-000-" + String(100 + Math.floor(Math.random() * 900)), taxId: "", deliveryTime, minOrder, note: "" });
  const S = [sup("範例蔬果行", "每天 上午 9 點前", 1000), sup("範例肉品公司", "週一、三、五 上午", 2000), sup("範例包材行", "週二 下午", 1500)];
  const pr = (name: string, category: Product["category"], unit: string, stock: number, price: number, s: number, l: number, minStock: number, parLevel: number, packSize: number, moq: number): Product => ({
    id: newId("p"), name, category, unit, stock, price, supplierId: S[s].id, locationId: L[l].id, minStock, parLevel, packSize, moq, note: "", createdAt: now, updatedAt: now,
  });
  const P = [
    pr("高麗菜", "食材", "顆", 6, 45, 0, 1, 5, 12, 1, 3),
    pr("青蔥", "食材", "把", 2, 30, 0, 1, 3, 8, 1, 2),
    pr("雞蛋", "食材", "盒", 4, 75, 0, 1, 3, 10, 1, 2),
    pr("豬絞肉", "食材", "公斤", 3, 180, 1, 2, 2, 6, 1, 2),
    pr("雞胸肉", "食材", "公斤", 1, 150, 1, 2, 2, 5, 1, 2),
    pr("沙拉油", "食材", "桶", 2, 520, 1, 3, 1, 3, 1, 1),
    pr("外帶餐盒", "耗材", "條", 8, 120, 2, 3, 5, 20, 5, 10),
    pr("塑膠袋", "耗材", "包", 3, 60, 2, 0, 4, 10, 1, 5),
    pr("免洗筷", "耗材", "箱", 1, 450, 2, 3, 1, 2, 1, 1),
  ];
  const priceChanges: PriceChange[] = [];
  const movements: Movement[] = [];
  // 過去 30 天的進貨、銷貨與價格變動，讓儀表板與分析表有內容
  const hist: [number, number[]][] = [
    [0, [40, 42, 48, 45]],
    [1, [25, 35, 28, 30]],
    [3, [170, 175, 180]],
    [5, [480, 520]],
  ];
  for (const [i, prices] of hist) {
    prices.forEach((np, k) => {
      if (k === 0) return;
      const date = addDays(t, -28 + k * 8);
      priceChanges.push({ id: newId("c"), productId: P[i].id, date, at: date + "T02:00:00.000Z", oldPrice: prices[k - 1], newPrice: np, source: "進貨" });
    });
  }
  for (let k = 13; k >= 1; k--) {
    const date = addDays(t, -k);
    P.forEach((p, i) => {
      if ((k + i) % 3 === 0) movements.push({ id: newId("m"), batch: newId("b"), productId: p.id, type: "in", qty: p.packSize ?? 1, unitPrice: p.price, locationId: p.locationId, date, at: date + "T01:00:00.000Z", note: "" });
      if ((k + i) % 2 === 0) movements.push({ id: newId("m"), batch: newId("b"), productId: p.id, type: "out", qty: 1, unitPrice: p.price, locationId: p.locationId, date, at: date + "T09:00:00.000Z", note: "" });
    });
  }
  return JSON.stringify({ app: "inventory-app", version: 1, exportedAt: now, locations: L, suppliers: S, products: P, movements, priceChanges, settings: { id: "settings", volatilityDays: 30, volatilityCount: 3 } });
}

import { describe, expect, it } from "vitest";
import { addDays, weekStart } from "../lib/dates";
import { aggregate, inventoryValue, isLow, matchProduct, orderWarnings, priceIncreases, priceSeries, productBreakdown, recentPeriods, suggestQty, volatileProducts } from "../lib/logic";
import { DEFAULT_SETTINGS, type Movement, type PriceChange, type Product } from "../lib/types";

const P = (o: Partial<Product>): Product => ({
  id: "p1", name: "高麗菜", category: "食材", unit: "顆", stock: 0, price: 0, supplierId: "", locationId: "", note: "", minStock: null, parLevel: null, packSize: null, moq: null, createdAt: "", updatedAt: "", ...o,
});
const C = (date: string, oldPrice: number, newPrice: number, productId = "p1"): PriceChange => ({ id: date + newPrice, productId, date, at: date + "T00:00:00Z", oldPrice, newPrice, source: "進貨" });
const M = (date: string, type: Movement["type"], qty: number, unitPrice = 10, productId = "p1"): Movement => ({ id: date + type + qty, batch: "b", productId, type, qty, unitPrice, locationId: "", date, at: date, note: "" });

describe("庫存", () => {
  it("總庫存價值 = Σ 庫存 × 進貨單價（負庫存不計）", () => {
    expect(inventoryValue([P({ stock: 3, price: 45 }), P({ stock: 2.5, price: 10 }), P({ stock: -1, price: 99 })])).toBe(160);
  });
  it("低庫存：庫存 ≤ 最低警告量；沒設定就不算", () => {
    expect(isLow(P({ stock: 5, minStock: 5 }))).toBe(true);
    expect(isLow(P({ stock: 6, minStock: 5 }))).toBe(false);
    expect(isLow(P({ stock: 0 }))).toBe(false);
  });
  it("建議叫貨量：補到建議量、包裝量進位、至少起訂量", () => {
    expect(suggestQty(P({ stock: 2, parLevel: 10 }))).toBe(8);
    expect(suggestQty(P({ stock: 2, parLevel: 10, packSize: 5 }))).toBe(10);
    expect(suggestQty(P({ stock: 9, parLevel: 10, moq: 3 }))).toBe(3);
    expect(suggestQty(P({ stock: 9, parLevel: 10, packSize: 2, moq: 3 }))).toBe(4);
    expect(suggestQty(P({ stock: 1, minStock: 4 }))).toBe(3);
    expect(suggestQty(P({ stock: 12, parLevel: 10 }))).toBe(0);
    expect(suggestQty(P({ stock: 1 }))).toBe(0);
  });
  it("叫貨提醒：低於起訂量、不是包裝量倍數", () => {
    expect(orderWarnings(P({ moq: 5, packSize: 2 }), 3)).toEqual(["低於最低起訂量 5", "不是包裝量 2 的倍數"]);
    expect(orderWarnings(P({ moq: 5, packSize: 2 }), 6)).toEqual([]);
  });
});

describe("價格", () => {
  const now = "2026-12-07";
  it("一個月內價格異動 3 次以上列為高波動；2 次不算；超過 30 天的不算", () => {
    const products = [P({ id: "a", name: "A", price: 50 }), P({ id: "b", name: "B", price: 30 }), P({ id: "c", name: "C", price: 20 })];
    const priceChanges = [
      C(addDays(now, -25), 40, 45, "a"), C(addDays(now, -10), 45, 42, "a"), C(addDays(now, -1), 42, 50, "a"),
      C(addDays(now, -5), 25, 28, "b"), C(addDays(now, -2), 28, 30, "b"),
      C(addDays(now, -40), 10, 12, "c"), C(addDays(now, -35), 12, 15, "c"), C(addDays(now, -3), 15, 20, "c"),
    ];
    const v = volatileProducts({ products, priceChanges }, DEFAULT_SETTINGS, now);
    expect(v.map((x) => x.product.id)).toEqual(["a"]);
    expect(v[0]).toMatchObject({ count: 3, min: 40, max: 50, swing: 25 });
    expect(volatileProducts({ products, priceChanges }, { ...DEFAULT_SETTINGS, volatilityCount: 2 }, now).map((x) => x.product.id)).toEqual(["a", "b"]);
  });
  it("調漲紀錄只列漲價，新到舊", () => {
    const r = priceIncreases([C("2026-12-01", 10, 12), C("2026-12-02", 12, 11), C("2026-12-03", 11, 13)]);
    expect(r.map((c) => c.newPrice)).toEqual([13, 12]);
  });
  it("價格走勢含期初與目前價格", () => {
    const s = priceSeries(P({ price: 50 }), [C("2026-11-20", 40, 45), C("2026-12-01", 45, 50)], now, 30);
    expect(s.map((x) => x.price)).toEqual([40, 45, 50, 50]);
  });
});

describe("進銷分析", () => {
  it("日／週／月統計，盤點調整不計", () => {
    const mv = [M("2026-12-07", "in", 5, 10), M("2026-12-07", "out", 2, 10), M("2026-12-06", "out", 1, 10), M("2026-12-01", "in", 3, 20), M("2026-11-30", "in", 4, 10), M("2026-12-07", "adjust", 9)];
    const day = aggregate(mv, "day", recentPeriods("2026-12-07", "day", 2));
    expect(day).toEqual([
      { key: "2026-12-07", inQty: 5, outQty: 2, inAmount: 50, outAmount: 20 },
      { key: "2026-12-06", inQty: 0, outQty: 1, inAmount: 0, outAmount: 10 },
    ]);
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    const wk = aggregate(mv, "week", recentPeriods("2026-12-07", "week", 2));
    expect(wk.map((b) => [b.key, b.inQty, b.outQty])).toEqual([["2026-12-07", 5, 2], ["2026-11-30", 7, 1]]);
    const mo = aggregate(mv, "month", recentPeriods("2026-12-07", "month", 2));
    expect(mo.map((b) => [b.key, b.inQty, b.outQty, b.inAmount])).toEqual([["2026-12-01", 8, 3, 110], ["2026-11-01", 4, 0, 40]]);
  });
  it("期間內各產品明細", () => {
    const r = productBreakdown([M("2026-12-07", "in", 5), M("2026-12-07", "out", 2, 10, "x")], [P({})], "2026-12-01", "2026-12-07");
    expect(r.find((x) => x.id === "p1")).toMatchObject({ name: "高麗菜", inQty: 5, outQty: 0 });
    expect(r.find((x) => x.id === "x")?.name).toBe("（已刪除的產品）");
  });
  it("搜尋產品、廠商、位置", () => {
    const d = { suppliers: [{ id: "s", name: "大發蔬果", phone: "", taxId: "", deliveryTime: "", minOrder: null, note: "" }], locations: [{ id: "l", name: "冰箱區", sort: 1 }] };
    const p = P({ supplierId: "s", locationId: "l" });
    expect(matchProduct(p, "大發", d) && matchProduct(p, "冰箱", d) && matchProduct(p, "高麗", d)).toBe(true);
    expect(matchProduct(p, "庫房", d)).toBe(false);
  });
});

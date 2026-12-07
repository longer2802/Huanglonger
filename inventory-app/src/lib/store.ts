// 領域操作：每個動作都在一次交易內寫完，成功後更新記憶體中的資料並通知畫面。
import { useSyncExternalStore } from "react";
import { commit, loadAll, STORES, type Op } from "./db";
import { addDays, newId, today } from "./dates";
import { planImport, type ImportPlan } from "./csv";
import { round2 } from "./logic";
import { DEFAULT_SETTINGS, type Data, type ID, type Location, type Movement, type PriceChange, type Product, type Settings, type Supplier } from "./types";

let data: Data | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

export async function init(): Promise<Data> {
  data = await loadAll();
  emit();
  return data;
}

export function getData(): Data {
  if (!data) throw new Error("資料尚未載入");
  return data;
}

export function useData(): Data | null {
  return useSyncExternalStore(
    (f) => (listeners.add(f), () => void listeners.delete(f)),
    () => data,
  );
}

async function apply(ops: Op[]) {
  await commit(ops);
  data = await loadAll();
  emit();
}

const nowIso = () => new Date().toISOString();

// ---------------- 產品 ----------------

export function blankProduct(): Product {
  const t = nowIso();
  return { id: "", name: "", category: "食材", unit: "", stock: 0, price: 0, supplierId: "", locationId: "", note: "", minStock: null, parLevel: null, packSize: null, moq: null, createdAt: t, updatedAt: t };
}

/** 新增或修改產品；修改進貨單價會記錄價格變動，修改目前庫存會記錄一筆盤點調整 */
export async function saveProduct(input: Product): Promise<Product> {
  const d = getData();
  const name = input.name.trim();
  if (!name) throw new Error("請輸入產品名稱");
  if (input.stock < 0 || input.price < 0) throw new Error("庫存與單價不能是負數");
  const dup = d.products.find((p) => p.name === name && p.id !== input.id);
  if (dup) throw new Error(`已經有「${name}」了`);
  const prev = d.products.find((p) => p.id === input.id);
  const p: Product = { ...input, name, id: input.id || newId("p"), updatedAt: nowIso(), createdAt: prev?.createdAt ?? nowIso() };
  const ops: Op[] = [{ store: "products", put: p }];
  const date = today();
  if (prev && prev.price !== p.price) {
    ops.push({ store: "priceChanges", put: { id: newId("c"), productId: p.id, date, at: nowIso(), oldPrice: prev.price, newPrice: p.price, source: "修改產品" } satisfies PriceChange });
  }
  if (prev && prev.stock !== p.stock) {
    ops.push({ store: "movements", put: { id: newId("m"), batch: newId("b"), productId: p.id, type: "adjust", qty: round2(p.stock - prev.stock), unitPrice: p.price, locationId: p.locationId, date, at: nowIso(), note: "盤點調整" } satisfies Movement });
  }
  await apply(ops);
  return p;
}

export async function deleteProduct(id: ID) {
  await apply([{ store: "products", del: id }]);
}

// ---------------- 供應商、位置 ----------------

export function blankSupplier(): Supplier {
  return { id: "", name: "", phone: "", taxId: "", deliveryTime: "", minOrder: null, note: "" };
}

export async function saveSupplier(s: Supplier): Promise<Supplier> {
  const name = s.name.trim();
  if (!name) throw new Error("請輸入供應商名稱");
  if (s.taxId && !/^\d{8}$/.test(s.taxId.trim())) throw new Error("統編應為 8 位數字");
  if (getData().suppliers.some((x) => x.name === name && x.id !== s.id)) throw new Error(`已經有「${name}」了`);
  const v = { ...s, name, taxId: s.taxId.trim(), id: s.id || newId("s") };
  await apply([{ store: "suppliers", put: v }]);
  return v;
}

/** 刪除供應商：使用中的產品改為「未指定」，產品本身不刪 */
export async function deleteSupplier(id: ID) {
  const ops: Op[] = getData()
    .products.filter((p) => p.supplierId === id)
    .map((p) => ({ store: "products" as const, put: { ...p, supplierId: "" } }));
  await apply([...ops, { store: "suppliers", del: id }]);
}

export async function saveLocation(l: Partial<Location> & { name: string }): Promise<Location> {
  const name = l.name.trim();
  if (!name) throw new Error("請輸入位置名稱");
  const d = getData();
  if (d.locations.some((x) => x.name === name && x.id !== l.id)) throw new Error(`已經有「${name}」了`);
  const prev = d.locations.find((x) => x.id === l.id);
  const v: Location = { id: l.id || newId("l"), name, sort: prev?.sort ?? Math.max(0, ...d.locations.map((x) => x.sort)) + 1 };
  await apply([{ store: "locations", put: v }]);
  return v;
}

export async function moveLocation(id: ID, dir: -1 | 1) {
  const ls = [...getData().locations];
  const i = ls.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ls.length) return;
  [ls[i], ls[j]] = [ls[j], ls[i]];
  await apply(ls.map((l, k) => ({ store: "locations" as const, put: { ...l, sort: k + 1 } })));
}

/** 刪除位置：該位置的產品改為「未指定位置」 */
export async function deleteLocation(id: ID) {
  const ops: Op[] = getData()
    .products.filter((p) => p.locationId === id)
    .map((p) => ({ store: "products" as const, put: { ...p, locationId: "" } }));
  await apply([...ops, { store: "locations", del: id }]);
}

// ---------------- 進貨、銷貨 ----------------

export interface InLine {
  productId: ID;
  qty: number;
  /** 這次的進貨單價（和原本不同會記錄價格變動） */
  price: number;
}

/** 進貨：加庫存；單價有變就更新產品單價並記錄（調漲會出現在儀表板） */
export async function receive(lines: InLine[], date = today()): Promise<ID> {
  const d = getData();
  const batch = newId("b");
  const ops: Op[] = [];
  const at = nowIso();
  for (const l of lines) {
    if (!(l.qty > 0)) continue;
    if (l.price < 0) throw new Error("單價不能是負數");
    const p = d.products.find((x) => x.id === l.productId);
    if (!p) throw new Error("找不到產品");
    const next: Product = { ...p, stock: round2(p.stock + l.qty), price: l.price, updatedAt: at };
    ops.push({ store: "products", put: next });
    ops.push({ store: "movements", put: { id: newId("m"), batch, productId: p.id, type: "in", qty: round2(l.qty), unitPrice: l.price, locationId: p.locationId, date, at, note: "" } satisfies Movement });
    if (l.price !== p.price) ops.push({ store: "priceChanges", put: { id: newId("c"), productId: p.id, date, at, oldPrice: p.price, newPrice: l.price, source: "進貨", batch } satisfies PriceChange });
  }
  if (!ops.length) throw new Error("沒有要進貨的數量");
  await apply(ops);
  return batch;
}

/** 點貨扣庫存：不能扣超過目前庫存 */
export async function consume(lines: { productId: ID; qty: number }[], locationId: ID | "", date = today()): Promise<ID> {
  const d = getData();
  const batch = newId("b");
  const ops: Op[] = [];
  const at = nowIso();
  for (const l of lines) {
    if (!(l.qty > 0)) continue;
    const p = d.products.find((x) => x.id === l.productId);
    if (!p) throw new Error("找不到產品");
    if (l.qty > p.stock + 1e-9) throw new Error(`「${p.name}」庫存只有 ${p.stock}，不能扣 ${l.qty}`);
    ops.push({ store: "products", put: { ...p, stock: round2(p.stock - l.qty), updatedAt: at } });
    ops.push({ store: "movements", put: { id: newId("m"), batch, productId: p.id, type: "out", qty: round2(l.qty), unitPrice: p.price, locationId, date, at, note: "" } satisfies Movement });
  }
  if (!ops.length) throw new Error("沒有要扣的數量");
  await apply(ops);
  return batch;
}

/** 復原一整批異動（進貨、銷貨或盤點），庫存與單價一起還原 */
export async function undoBatch(batch: ID) {
  const d = getData();
  const mvs = d.movements.filter((m) => m.batch === batch);
  if (!mvs.length) throw new Error("找不到這筆紀錄，可能已經復原過了");
  const stock = new Map(d.products.map((p) => [p.id, p]));
  const ops: Op[] = [];
  for (const m of mvs) {
    const p = stock.get(m.productId);
    if (p) {
      const delta = m.type === "in" ? -m.qty : m.type === "out" ? m.qty : -m.qty;
      stock.set(p.id, { ...p, stock: round2(p.stock + delta) });
    }
    ops.push({ store: "movements", del: m.id });
  }
  for (const c of d.priceChanges.filter((x) => x.batch === batch)) {
    const p = stock.get(c.productId);
    if (p && p.price === c.newPrice) stock.set(p.id, { ...p, price: c.oldPrice });
    ops.push({ store: "priceChanges", del: c.id });
  }
  for (const id of new Set(mvs.map((m) => m.productId))) {
    const p = stock.get(id);
    if (p) ops.push({ store: "products", put: { ...p, updatedAt: nowIso() } });
  }
  await apply(ops);
}

export async function saveSettings(s: Partial<Settings>) {
  const v = { ...getData().settings, ...s, id: "settings" as const };
  if (!(v.volatilityDays >= 1) || !(v.volatilityCount >= 2)) throw new Error("天數至少 1 天、次數至少 2 次");
  await apply([{ store: "settings", put: v }]);
}

// ---------------- 備份 ----------------

export function exportJson(): string {
  const { locations, suppliers, products, movements, priceChanges, settings } = getData();
  return JSON.stringify({ app: "inventory-app", version: 1, exportedAt: nowIso(), locations, suppliers, products, movements, priceChanges, settings }, null, 1);
}

/** 匯入備份：取代這台裝置上的全部資料 */
export async function importJson(text: string) {
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error("檔案不是有效的備份檔");
  }
  if (j.app !== "inventory-app") throw new Error("這不是進銷存系統的備份檔");
  const ops: Op[] = STORES.map((s) => ({ store: s, clear: true as const }));
  for (const s of ["locations", "suppliers", "products", "movements", "priceChanges"] as const) {
    const rows = j[s];
    if (!Array.isArray(rows)) throw new Error(`備份檔缺少 ${s}`);
    for (const r of rows) ops.push({ store: s, put: r });
  }
  ops.push({ store: "settings", put: { ...DEFAULT_SETTINGS, ...((j.settings as object) ?? {}), id: "settings" } });
  await apply(ops);
}

/** 匯入 Excel 表格（產品或供應商）：同名更新、沒有就新增；回傳摘要 */
export async function importTable(text: string): Promise<ImportPlan> {
  const d = getData();
  const now = nowIso();
  const plan = planImport(text, d, now);
  const ops: Op[] = [];
  for (const l of plan.newLocations) ops.push({ store: "locations", put: l });
  for (const s of plan.newSuppliers) ops.push({ store: "suppliers", put: s });
  for (const s of plan.suppliers) ops.push({ store: "suppliers", put: s });
  const batch = newId("b");
  const date = today();
  for (const { next, prev } of plan.products) {
    ops.push({ store: "products", put: next });
    if (prev && prev.price !== next.price) {
      ops.push({ store: "priceChanges", put: { id: newId("c"), productId: next.id, date, at: now, oldPrice: prev.price, newPrice: next.price, source: "修改產品", batch } satisfies PriceChange });
    }
    if (prev && prev.stock !== next.stock) {
      ops.push({ store: "movements", put: { id: newId("m"), batch, productId: next.id, type: "adjust", qty: round2(next.stock - prev.stock), unitPrice: next.price, locationId: next.locationId, date, at: now, note: "匯入表格調整" } satisfies Movement });
    }
  }
  await apply(ops);
  return plan;
}

export async function clearAll() {
  await apply(STORES.map((s) => ({ store: s, clear: true as const })));
}

// ---------------- 範例資料（匿名） ----------------

export async function loadDemo() {
  if (getData().products.length) throw new Error("已經有產品資料，不能載入範例");
  const t = today();
  const loc = (name: string, sort: number): Location => ({ id: newId("l"), name, sort });
  const L = [loc("工作台", 1), loc("冰箱區", 2), loc("冷凍庫", 3), loc("庫房", 4)];
  const sup = (name: string, deliveryTime: string, minOrder: number): Supplier => ({ id: newId("s"), name, phone: "0900-000-" + String(100 + Math.floor(Math.random() * 900)), taxId: "", deliveryTime, minOrder, note: "" });
  const S = [sup("範例蔬果行", "每天 上午 9 點前", 1000), sup("範例肉品公司", "週一、三、五 上午", 2000), sup("範例包材行", "週二 下午", 1500)];
  const pr = (name: string, category: Product["category"], unit: string, stock: number, price: number, s: number, l: number, minStock: number, parLevel: number, packSize: number, moq: number): Product => ({
    ...blankProduct(), id: newId("p"), name, category, unit, stock, price, supplierId: S[s].id, locationId: L[l].id, minStock, parLevel, packSize, moq,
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
  const ops: Op[] = [...L.map((x) => ({ store: "locations" as const, put: x })), ...S.map((x) => ({ store: "suppliers" as const, put: x })), ...P.map((x) => ({ store: "products" as const, put: x }))];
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
      ops.push({ store: "priceChanges", put: { id: newId("c"), productId: P[i].id, date, at: date + "T02:00:00.000Z", oldPrice: prices[k - 1], newPrice: np, source: "進貨" } satisfies PriceChange });
    });
  }
  for (let k = 13; k >= 1; k--) {
    const date = addDays(t, -k);
    P.forEach((p, i) => {
      if ((k + i) % 3 === 0) ops.push({ store: "movements", put: { id: newId("m"), batch: newId("b"), productId: p.id, type: "in", qty: p.packSize ?? 1, unitPrice: p.price, locationId: p.locationId, date, at: date + "T01:00:00.000Z", note: "" } satisfies Movement });
      if ((k + i) % 2 === 0) ops.push({ store: "movements", put: { id: newId("m"), batch: newId("b"), productId: p.id, type: "out", qty: 1, unitPrice: p.price, locationId: p.locationId, date, at: date + "T09:00:00.000Z", note: "" } satisfies Movement });
    });
  }
  await apply(ops);
}

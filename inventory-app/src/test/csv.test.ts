import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { decodeBytes, movementsCsv, parseCsv, planImport, productsCsv, suppliersCsv, toCsv } from "../lib/csv";
import { blankProduct, clearAll, importJson, getData, importTable, init, saveProduct, undoBatch } from "../lib/store";
import { demoBackup } from "./demo";

beforeEach(async () => {
  await init();
  await clearAll();
});

describe("CSV 格式", () => {
  it("加 BOM、逗號／引號／換行會正確加引號，解析回來一樣", () => {
    const rows = [["名稱", "備註"], ["醬油, 大罐", '他說"好"\n第二行'], ["空白", ""]];
    const text = toCsv(rows);
    expect(text.startsWith("\uFEFF")).toBe(true);
    expect(parseCsv(text)).toEqual(rows);
  });
  it("Excel 另存的 Big5 也讀得懂", () => {
    // 「高麗菜」的 Big5 編碼
    const big5 = new Uint8Array([0xb0, 0xaa, 0xc4, 0x52, 0xb5, 0xe6]);
    expect(decodeBytes(big5.buffer)).toBe("高麗菜");
    expect(decodeBytes(new TextEncoder().encode("雞蛋").buffer as ArrayBuffer)).toBe("雞蛋");
  });
});

describe("匯出再匯入", () => {
  it("範例資料匯出產品／供應商表格再匯入：全部視為更新，資料不變", async () => {
    await importJson(demoBackup());
    const before = getData();
    const pCsv = productsCsv(before);
    const plan = planImport(pCsv, before, "2026-01-01T00:00:00Z");
    expect(plan).toMatchObject({ kind: "products", added: 0, updated: 9, newSuppliers: [], newLocations: [] });
    await importTable(pCsv);
    await importTable(suppliersCsv(getData()));
    const after = getData();
    const strip = (p: (typeof after.products)[number]) => ({ ...p, updatedAt: "" });
    expect(after.products.map(strip).sort((a, b) => a.id.localeCompare(b.id))).toEqual(before.products.map(strip).sort((a, b) => a.id.localeCompare(b.id)));
    expect(after.suppliers.length).toBe(before.suppliers.length);
    expect(after.movements.length).toBe(before.movements.length);
    expect(movementsCsv(after).split("\r\n")[0]).toContain("日期,類型,產品");
  });

  it("新增產品，自動建立不存在的供應商與庫存位置", async () => {
    await importTable(toCsv([
      ["產品名稱", "分類", "單位", "目前庫存", "進貨單價", "供應商", "庫存位置", "最低警告量", "建議補到量", "叫貨包裝量", "最低起訂量", "備註"],
      ["醬油", "食材", "瓶", "3", "1,200", "測試商行", "庫房", "2", "6", "", "", "大瓶"],
      ["餐巾紙", "耗材", "包", "", "", "", "", "", "", "", "", ""],
    ]));
    const d = getData();
    const soy = d.products.find((p) => p.name === "醬油")!;
    expect(soy).toMatchObject({ category: "食材", stock: 3, price: 1200, minStock: 2, parLevel: 6, packSize: null, note: "大瓶" });
    expect(d.suppliers.find((s) => s.id === soy.supplierId)?.name).toBe("測試商行");
    expect(d.locations.find((l) => l.id === soy.locationId)?.name).toBe("庫房");
    expect(d.products.find((p) => p.name === "餐巾紙")).toMatchObject({ category: "耗材", stock: 0, price: 0 });
    expect(d.movements).toHaveLength(0);
  });

  it("更新庫存與單價會記錄盤點調整與價格變動，可以從異動紀錄復原", async () => {
    await saveProduct({ ...blankProduct(), name: "雞蛋", stock: 4, price: 75, unit: "盒" });
    await importTable(toCsv([["產品名稱", "目前庫存", "進貨單價"], ["雞蛋", "10", "80"]]));
    let d = getData();
    expect(d.products[0]).toMatchObject({ stock: 10, price: 80, unit: "盒" });
    expect(d.movements[0]).toMatchObject({ type: "adjust", qty: 6, note: "匯入表格調整" });
    expect(d.priceChanges[0]).toMatchObject({ oldPrice: 75, newPrice: 80 });
    await undoBatch(d.movements[0].batch);
    d = getData();
    expect(d.products[0]).toMatchObject({ stock: 4, price: 75 });
  });

  it("錯誤會指出第幾列；整份不寫入", async () => {
    const d = getData();
    expect(() => planImport(toCsv([["產品名稱", "分類"], ["A", "飲料"]]), d, "")).toThrow("第 2 列分類只能填");
    expect(() => planImport(toCsv([["產品名稱", "目前庫存"], ["A", "1"], ["B", "abc"]]), d, "")).toThrow("第 3 列「目前庫存」不是有效的數字");
    expect(() => planImport(toCsv([["產品名稱"], ["A"], ["A"]]), d, "")).toThrow("重複");
    expect(() => planImport(toCsv([["品名"], ["A"]]), d, "")).toThrow("看不出是哪種表格");
    await expect(importTable(toCsv([["產品名稱", "目前庫存"], ["A", "1"], ["B", "-1"]]))).rejects.toThrow();
    expect(getData().products).toHaveLength(0);
  });

  it("供應商表格：Excel 吃掉開頭 0 的統編會補回 8 位", async () => {
    await importTable(toCsv([["供應商名稱", "電話", "統編", "最低配送金額"], ["測試商行", "0900-000-001", "1234567", "1500"]]));
    expect(getData().suppliers[0]).toMatchObject({ taxId: "01234567", minOrder: 1500, phone: "0900-000-001" });
  });
});

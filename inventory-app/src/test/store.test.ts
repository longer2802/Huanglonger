import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { closeDb } from "../lib/db";
import { blankProduct, clearAll, consume, deleteLocation, exportJson, getData, importJson, init, receive, saveLocation, saveProduct, saveSupplier, undoBatch } from "../lib/store";
import { demoBackup } from "./demo";

beforeEach(async () => {
  await init();
  await clearAll();
});

const mk = (name: string, stock = 10, price = 50) => saveProduct({ ...blankProduct(), name, stock, price, unit: "包" });

describe("進貨、銷貨、復原", () => {
  it("進貨加庫存；單價變動記錄調漲；復原後庫存與單價還原", async () => {
    const p = await mk("雞蛋", 4, 75);
    const b = await receive([{ productId: p.id, qty: 2, price: 80 }]);
    let d = getData();
    expect(d.products[0]).toMatchObject({ stock: 6, price: 80 });
    expect(d.priceChanges).toHaveLength(1);
    expect(d.priceChanges[0]).toMatchObject({ oldPrice: 75, newPrice: 80, source: "進貨" });
    await undoBatch(b);
    d = getData();
    expect(d.products[0]).toMatchObject({ stock: 4, price: 75 });
    expect(d.priceChanges).toHaveLength(0);
    expect(d.movements).toHaveLength(0);
  });
  it("點貨扣庫存，不能扣超過庫存，失敗整批不寫", async () => {
    const a = await mk("A", 3);
    const c = await mk("C", 1);
    await expect(consume([{ productId: a.id, qty: 1 }, { productId: c.id, qty: 2 }], "")).rejects.toThrow("庫存只有 1");
    expect(getData().products.find((x) => x.id === a.id)!.stock).toBe(3);
    await consume([{ productId: a.id, qty: 2 }], "");
    expect(getData().products.find((x) => x.id === a.id)!.stock).toBe(1);
    expect(getData().movements[0]).toMatchObject({ type: "out", qty: 2, unitPrice: 50 });
  });
  it("修改產品：單價變動記錄、庫存變動記為盤點調整", async () => {
    const p = await mk("油", 2, 500);
    await saveProduct({ ...getData().products[0], price: 520, stock: 3 });
    const d = getData();
    expect(d.priceChanges[0]).toMatchObject({ oldPrice: 500, newPrice: 520, source: "修改產品" });
    expect(d.movements[0]).toMatchObject({ productId: p.id, type: "adjust", qty: 1 });
  });
  it("檢查：名稱必填、不重複、統編 8 碼", async () => {
    await mk("X");
    await expect(mk("X")).rejects.toThrow("已經有");
    await expect(saveProduct({ ...blankProduct(), name: " " })).rejects.toThrow("名稱");
    await expect(saveSupplier({ id: "", name: "S", phone: "", taxId: "123", deliveryTime: "", minOrder: null, note: "" })).rejects.toThrow("統編");
  });
  it("刪除位置時產品改為未指定", async () => {
    const l = await saveLocation({ name: "冰箱區" });
    await saveProduct({ ...blankProduct(), name: "蛋", locationId: l.id });
    await deleteLocation(l.id);
    expect(getData().products[0].locationId).toBe("");
  });
});

describe("備份與範例", () => {
  it("匯出後清除再匯入，資料完整回來", async () => {
    await importJson(demoBackup());
    const before = getData();
    const json = exportJson();
    await clearAll();
    expect(getData().products).toHaveLength(0);
    await importJson(json);
    const after = getData();
    expect(after.products.length).toBe(before.products.length);
    expect(after.movements.length).toBe(before.movements.length);
    expect(after.priceChanges.length).toBe(before.priceChanges.length);
    await expect(importJson("{}")).rejects.toThrow("不是進銷存");
    await closeDb();
  });
});

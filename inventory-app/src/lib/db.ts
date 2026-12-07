// 極簡 IndexedDB 存取層（不依賴外部套件）。所有寫入都走 commit()，一次交易內完成，失敗就整批不寫。
import { DEFAULT_SETTINGS, type Data, type Location, type Movement, type PriceChange, type Product, type Settings, type Supplier } from "./types";

const DB_NAME = "inventory-app";
const DB_VERSION = 1;
export const STORES = ["locations", "suppliers", "products", "movements", "priceChanges", "settings"] as const;
export type StoreName = (typeof STORES)[number];

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = () => {
        for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: "id" });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  return dbp;
}

const req = <T>(r: IDBRequest<T>) => new Promise<T>((res, rej) => ((r.onsuccess = () => res(r.result)), (r.onerror = () => rej(r.error))));

export async function loadAll(): Promise<Data> {
  const db = await open();
  const tx = db.transaction([...STORES], "readonly");
  const [locations, suppliers, products, movements, priceChanges, settings] = await Promise.all(STORES.map((s) => req(tx.objectStore(s).getAll())));
  return {
    locations: (locations as Data["locations"]).sort((a, b) => a.sort - b.sort),
    suppliers: suppliers as Data["suppliers"],
    products: products as Data["products"],
    movements: movements as Data["movements"],
    priceChanges: priceChanges as Data["priceChanges"],
    settings: { ...DEFAULT_SETTINGS, ...((settings as Data["settings"][])[0] ?? {}) },
  };
}

export type Row = Location | Supplier | Product | Movement | PriceChange | Settings;
export type Op = { store: StoreName; put?: Row; del?: string; clear?: true };

/** 一次交易寫入多筆；任何一筆失敗整批取消 */
export async function commit(ops: Op[]): Promise<void> {
  if (!ops.length) return;
  const db = await open();
  const tx = db.transaction([...new Set(ops.map((o) => o.store))], "readwrite");
  for (const o of ops) {
    const st = tx.objectStore(o.store);
    if (o.clear) st.clear();
    if (o.put) st.put(o.put);
    if (o.del) st.delete(o.del);
  }
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error ?? new Error("寫入失敗"));
  });
}

/** 測試用：關閉連線 */
export async function closeDb() {
  if (dbp) (await dbp).close();
  dbp = null;
}

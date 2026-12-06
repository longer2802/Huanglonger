/**
 * 本機 IndexedDB：所有照片與身形資料只存在這台裝置的瀏覽器，不會上傳。
 * kv：profile、bodyPhoto、session；garments：商品／衣櫃／收藏。
 */
import type { BodyPhoto, BodyProfile, Garment, Look, Session } from "./types";

const DB = "fitme";
const VERSION = 1;
let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("這個瀏覽器不支援本機資料庫（IndexedDB）"));
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
      if (!db.objectStoreNames.contains("garments")) db.createObjectStore("garments", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  dbp.catch(() => (dbp = null));
  return dbp;
}

function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve((req ? req.result : undefined) as T);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error("儲存失敗（可能是空間不足）"));
      }),
  );
}

export const kvGet = <T>(key: string) => run<T | undefined>("kv", "readonly", (s) => s.get(key));
export const kvSet = (key: string, v: unknown) => run<void>("kv", "readwrite", (s) => void s.put(v, key));
export const kvDel = (key: string) => run<void>("kv", "readwrite", (s) => void s.delete(key));

export const getProfile = () => kvGet<BodyProfile>("profile");
export const saveProfile = (p: BodyProfile) => kvSet("profile", p);
export const getBodyPhoto = () => kvGet<BodyPhoto>("bodyPhoto");
export const saveBodyPhoto = (p: BodyPhoto) => kvSet("bodyPhoto", p);
export const deleteBodyPhoto = () => kvDel("bodyPhoto");
export const getSession = () => kvGet<Session>("session");
export const saveSession = (s: Session) => kvSet("session", s);

export const getLooks = () => kvGet<Look[]>("looks");
export const saveLooks = (l: Look[]) => kvSet("looks", l);

export const listGarments = () => run<Garment[]>("garments", "readonly", (s) => s.getAll());
export const putGarment = (g: Garment) => run<void>("garments", "readwrite", (s) => void s.put(g));
export const deleteGarment = (id: string) => run<void>("garments", "readwrite", (s) => void s.delete(id));

/** 清除所有資料：刪掉整個資料庫 */
export async function clearAll() {
  const db = await open().catch(() => null);
  db?.close();
  dbp = null;
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

/* ---------- 備份 ---------- */

const blobToDataURL = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
const dataURLToBlob = async (s: string) => (await fetch(s)).blob();

/** 遞迴把 Blob 換成 data URL（標記 __blob） */
async function pack(v: unknown): Promise<unknown> {
  if (v instanceof Blob) return { __blob: await blobToDataURL(v) };
  if (Array.isArray(v)) return Promise.all(v.map(pack));
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = await pack(x);
    return o;
  }
  return v;
}
async function unpack(v: unknown): Promise<unknown> {
  if (v && typeof v === "object" && "__blob" in (v as object)) {
    const s = (v as { __blob: string }).__blob;
    if (typeof s !== "string" || !s.startsWith("data:image/")) throw new Error("備份檔中的圖片格式不正確");
    return dataURLToBlob(s);
  }
  if (Array.isArray(v)) return Promise.all(v.map(unpack));
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = await unpack(x);
    return o;
  }
  return v;
}

export async function exportBackup(): Promise<Blob> {
  const [profile, bodyPhoto, session, garments, looks] = await Promise.all([getProfile(), getBodyPhoto(), getSession(), listGarments(), getLooks()]);
  const data = { app: "FitMe", version: 1, exportedAt: new Date().toISOString(), profile, bodyPhoto, session, garments, looks };
  return new Blob([JSON.stringify(await pack(data))], { type: "application/json" });
}

export async function importBackup(file: Blob) {
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new Error("不是 FitMe 備份檔（無法讀取 JSON）");
  }
  const d = raw as { app?: string; profile?: unknown; bodyPhoto?: unknown; session?: unknown; garments?: unknown[] };
  if (d.app !== "FitMe") throw new Error("不是 FitMe 備份檔");
  const u = (await unpack(d)) as { profile?: BodyProfile; bodyPhoto?: BodyPhoto; session?: Session; garments?: Garment[]; looks?: Look[] };
  await clearAll();
  if (u.profile) await saveProfile(u.profile);
  if (u.bodyPhoto) await saveBodyPhoto(u.bodyPhoto);
  if (u.session) await saveSession(u.session);
  for (const g of u.garments ?? []) await putGarment(g);
  if (u.looks?.length) await saveLooks(u.looks);
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

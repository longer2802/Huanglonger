/**
 * 本機儲存：專案與圖片放 IndexedDB，輕量設定放 LocalStorage。
 * 資料不會上傳到任何外部服務。
 */
import type { ImageRec, MyEquip, Project } from "./types";

const DB = "store-designer";
const VER = 1;
let dbp: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains("projects")) d.createObjectStore("projects", { keyPath: "id" });
      if (!d.objectStoreNames.contains("images")) d.createObjectStore("images", { keyPath: "id" });
      if (!d.objectStoreNames.contains("equip")) d.createObjectStore("equip", { keyPath: "id" });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((res, rej) => {
        const t = d.transaction(store, mode);
        const s = t.objectStore(store);
        const r = fn(s);
        t.oncomplete = () => res(r ? (r.result as T) : (undefined as T));
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error ?? new Error("儲存被中止"));
      }),
  );
}

export const putProject = (p: Project) => tx("projects", "readwrite", (s) => s.put(p));
export const getProject = (id: string) => tx<Project | undefined>("projects", "readonly", (s) => s.get(id));
export const allProjects = () => tx<Project[]>("projects", "readonly", (s) => s.getAll());
export const deleteProject = (id: string) => tx("projects", "readwrite", (s) => s.delete(id));
export const putImage = (r: ImageRec) => tx("images", "readwrite", (s) => s.put(r));
export const getImage = (id: string) => tx<ImageRec | undefined>("images", "readonly", (s) => s.get(id));
export const allImages = () => tx<ImageRec[]>("images", "readonly", (s) => s.getAll());
export const deleteImage = (id: string) => tx("images", "readwrite", (s) => s.delete(id));
export const putEquip = (e: MyEquip) => tx("equip", "readwrite", (s) => s.put(e));
export const allEquip = () => tx<MyEquip[]>("equip", "readonly", (s) => s.getAll());
export const deleteEquip = (id: string) => tx("equip", "readwrite", (s) => s.delete(id));

/** 輕量設定 */
const SKEY = "store-designer:settings";
export interface Settings {
  lastProject?: string;
  quality: "auto" | "low" | "mid" | "high";
  tutorialDone?: boolean;
  grid: number;
  unit: "cm" | "m";
  lastBackup?: string;
  view?: "2d" | "3d" | "split";
  /** 擺放後出現問題時跳出提醒（預設開啟） */
  placeAlert?: boolean;
  /** 上次選的經營方式 */
  track?: "shop" | "stall";
}
export function loadSettings(): Settings {
  try {
    return { quality: "auto", grid: 0.1, unit: "cm", ...(JSON.parse(localStorage.getItem(SKEY) || "{}") as Partial<Settings>) };
  } catch {
    return { quality: "auto", grid: 0.1, unit: "cm" };
  }
}
export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(SKEY, JSON.stringify(s));
  } catch {
    /* 設定存不了不影響使用 */
  }
}

export const blobToDataURL = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

export async function dataURLToBlob(u: string) {
  const r = await fetch(u);
  return r.blob();
}

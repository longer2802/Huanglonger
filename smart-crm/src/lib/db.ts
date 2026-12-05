// 資料存取層：UI 與 store.ts 只透過這裡的 list/get/save/softDelete/putFile 讀寫資料。
// 目前實作為瀏覽器 IndexedDB（本機）。之後接 Firebase Firestore 時，只需替換這個檔案的實作
// （保持相同函式簽章），UI 不用改。Firestore 版本尚未實作，見 docs/DEPLOYMENT.md。
import { openDB, type IDBPDatabase } from "idb";
import { nowIso } from "./dates";
import type { AuditLog, Collection, CollectionMap, FileRecord, ID, Meta, Workspace } from "./types";
import { COLLECTIONS } from "./types";

const DB_NAME = "smart-crm";
const DB_VERSION = 2;

export const MAIN_WS = "ws_main";
export const DEMO_WS = "ws_demo";
export const LOCAL_USER = "u_local";

let dbp: Promise<IDBPDatabase> | null = null;

export function db(): Promise<IDBPDatabase> {
  if (!dbp) {
    dbp = openDB(DB_NAME, DB_VERSION, {
      upgrade(d, oldVersion) {
        // 版本遷移：之後新增欄位或資料表在這裡依 oldVersion 逐步升級
        if (oldVersion < 1) {
          for (const c of COLLECTIONS) {
            const s = d.createObjectStore(c, { keyPath: "id" });
            s.createIndex("workspaceId", "workspaceId");
          }
          const f = d.createObjectStore("files", { keyPath: "id" });
          f.createIndex("workspaceId", "workspaceId");
          f.createIndex("ownerId", "ownerId");
          const a = d.createObjectStore("auditLogs", { keyPath: "id" });
          a.createIndex("workspaceId", "workspaceId");
          d.createObjectStore("workspaces", { keyPath: "id" });
        }
        // v2（CRM 2.0）：新增語音操作紀錄表；既有資料不動
        if (oldVersion < 2 && !d.objectStoreNames.contains("voiceOps")) {
          const s = d.createObjectStore("voiceOps", { keyPath: "id" });
          s.createIndex("workspaceId", "workspaceId");
        }
      },
      blocked() {
        console.warn("另一個分頁使用舊版資料庫，請關閉其他分頁");
      },
    });
  }
  return dbp;
}

/** 測試用：關閉並重設連線 */
export async function resetDbForTest() {
  if (dbp) (await dbp).close();
  dbp = null;
}

// ---------------- 目前的使用者與工作空間 ----------------

export interface Session {
  userId: ID;
  workspaceId: ID;
}

const WS_KEY = "smart-crm-workspace";
function readWs(): ID {
  try {
    return localStorage.getItem(WS_KEY) === DEMO_WS ? DEMO_WS : MAIN_WS;
  } catch {
    return MAIN_WS;
  }
}
const session: Session = { userId: LOCAL_USER, workspaceId: typeof localStorage === "undefined" ? MAIN_WS : readWs() };

export function getSession(): Session {
  return { ...session };
}

export function setWorkspace(ws: ID) {
  session.workspaceId = ws;
  try {
    localStorage.setItem(WS_KEY, ws);
  } catch {
    /* 私密模式：只在本次有效 */
  }
  emitAll();
}

export function setUserForTest(userId: ID) {
  session.userId = userId;
}

export async function ensureWorkspaces() {
  const d = await db();
  const tx = d.transaction("workspaces", "readwrite");
  for (const w of [
    { id: MAIN_WS, name: "我的客戶（正式資料）", kind: "main" },
    { id: DEMO_WS, name: "示範資料（匿名）", kind: "demo" },
  ] as Workspace[]) {
    if (!(await tx.store.get(w.id))) await tx.store.put({ ...w, createdAt: nowIso() });
  }
  await tx.done;
}

// ---------------- 變更通知（給 React hook 重新讀取） ----------------

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();

export function subscribe(key: string, fn: Listener) {
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key)!.add(fn);
  return () => {
    listeners.get(key)!.delete(fn);
  };
}
function emit(key: string) {
  listeners.get(key)?.forEach((f) => f());
  listeners.get("*")?.forEach((f) => f());
}
export function emitAll() {
  for (const k of listeners.keys()) listeners.get(k)?.forEach((f) => f());
}

// ---------------- 通用存取 ----------------

let seq = 0;
export function newId(prefix: string) {
  seq = (seq + 1) % 1e6;
  const rand = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36)}${rand}`;
}

/** 權限：個人版只看得到自己擁有或被指派的資料；跨工作空間一律看不到 */
export function canRead(rec: Meta & { assignedUserId?: ID }, s: Session = session) {
  return rec.workspaceId === s.workspaceId && (rec.ownerId === s.userId || rec.assignedUserId === s.userId);
}

export async function list<C extends Collection>(c: C, opts: { includeDeleted?: boolean } = {}): Promise<CollectionMap[C][]> {
  const d = await db();
  const rows = (await d.getAllFromIndex(c, "workspaceId", session.workspaceId)) as CollectionMap[C][];
  return rows.filter((r) => canRead(r) && (opts.includeDeleted || !r.deletedAt));
}

export async function get<C extends Collection>(c: C, id: ID): Promise<CollectionMap[C] | undefined> {
  const d = await db();
  const r = (await d.get(c, id)) as CollectionMap[C] | undefined;
  return r && canRead(r) ? r : undefined;
}

type NewOrUpdate<T> = Omit<T, keyof Meta> & Partial<Meta>;

/** 新增或更新：補上 Meta、版本加一、寫入操作紀錄 */
export async function save<C extends Collection>(c: C, rec: NewOrUpdate<CollectionMap[C]>, action?: string): Promise<CollectionMap[C]> {
  const d = await db();
  const now = nowIso();
  const existing = rec.id ? ((await d.get(c, rec.id)) as CollectionMap[C] | undefined) : undefined;
  if (existing && !canRead(existing)) throw new Error("沒有權限修改這筆資料");
  const full = {
    ...existing,
    ...rec,
    id: rec.id ?? newId(c.slice(0, 3)),
    workspaceId: existing?.workspaceId ?? session.workspaceId,
    ownerId: existing?.ownerId ?? rec.ownerId ?? session.userId,
    createdAt: existing?.createdAt ?? rec.createdAt ?? now,
    createdBy: existing?.createdBy ?? session.userId,
    updatedAt: now,
    updatedBy: session.userId,
    version: (existing?.version ?? 0) + 1,
    syncStatus: "local",
  } as CollectionMap[C];
  await d.put(c, full);
  if (action !== "silent") await audit(existing ? "update" : "create", c, full.id, action);
  emit(c);
  return full;
}

/** 軟刪除：保留資料與關聯，列表中不再顯示 */
export async function softDelete(c: Collection, id: ID, detail?: string) {
  const d = await db();
  const r = (await d.get(c, id)) as Meta | undefined;
  if (!r || !canRead(r)) throw new Error("找不到資料或沒有權限");
  await d.put(c, { ...r, deletedAt: nowIso(), updatedAt: nowIso(), updatedBy: session.userId, version: r.version + 1 });
  await audit("delete", c, id, detail);
  emit(c);
}

export async function restore(c: Collection, id: ID) {
  const d = await db();
  const r = (await d.get(c, id)) as Meta | undefined;
  if (!r || !canRead(r)) throw new Error("找不到資料或沒有權限");
  await d.put(c, { ...r, deletedAt: null, updatedAt: nowIso(), version: r.version + 1 });
  await audit("restore", c, id);
  emit(c);
}

export async function audit(action: string, entity: string, entityId?: ID, detail?: string) {
  const d = await db();
  const a: AuditLog = { id: newId("log"), workspaceId: session.workspaceId, at: nowIso(), userId: session.userId, action, entity, entityId, detail };
  await d.put("auditLogs", a);
}

export async function listAudit(limit = 200): Promise<AuditLog[]> {
  const d = await db();
  const rows = (await d.getAllFromIndex("auditLogs", "workspaceId", session.workspaceId)) as AuditLog[];
  return rows.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, limit);
}

// ---------------- 檔案（照片、附件）：只存在本機，不會自動跨裝置同步 ----------------

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const ATTACH_TYPES = [...IMAGE_TYPES, "application/pdf", "text/plain"];

export async function putFile(rec: Omit<FileRecord, "id" | "workspaceId" | "createdAt"> & { id?: ID }): Promise<FileRecord> {
  if (rec.size > MAX_FILE_BYTES) throw new Error("檔案超過 10 MB");
  if (!ATTACH_TYPES.includes(rec.type)) throw new Error("只接受 JPG、PNG、WebP、GIF、PDF 或純文字檔");
  const d = await db();
  const full: FileRecord = { ...rec, id: rec.id ?? newId("file"), workspaceId: session.workspaceId, createdAt: nowIso() };
  await d.put("files", full);
  emit("files");
  return full;
}

export async function getFile(id: ID): Promise<FileRecord | undefined> {
  const d = await db();
  const f = (await d.get("files", id)) as FileRecord | undefined;
  return f && f.workspaceId === session.workspaceId ? f : undefined;
}

export async function deleteFile(id: ID) {
  const d = await db();
  const f = (await d.get("files", id)) as FileRecord | undefined;
  if (f && f.workspaceId === session.workspaceId) await d.delete("files", id);
  emit("files");
}

export async function listFiles(): Promise<FileRecord[]> {
  const d = await db();
  return (await d.getAllFromIndex("files", "workspaceId", session.workspaceId)) as FileRecord[];
}

/** 清空某個工作空間（只用在示範資料） */
export async function clearWorkspace(ws: ID) {
  if (ws === MAIN_WS) throw new Error("不能用這個功能清除正式資料");
  const d = await db();
  for (const c of [...COLLECTIONS, "files", "auditLogs"] as const) {
    const tx = d.transaction(c, "readwrite");
    let cur = await tx.store.index("workspaceId").openCursor(ws);
    while (cur) {
      await cur.delete();
      cur = await cur.continue();
    }
    await tx.done;
  }
  emitAll();
}

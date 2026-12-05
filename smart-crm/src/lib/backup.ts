// 備份與還原：把目前工作空間的所有資料（含照片）匯出成一個 JSON 檔。
// 還原採「合併」：同一筆資料以較新的修改時間為準，不會刪除你目前的資料。
import { db, emitAll, getSession, audit } from "./db";
import { nowIso } from "./dates";
import type { FileRecord } from "./types";
import { COLLECTIONS } from "./types";

export const BACKUP_FORMAT = "smart-crm-backup";
export const BACKUP_VERSION = 1;

interface BackupFile extends Omit<FileRecord, "blob"> {
  dataUrl: string;
}

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  workspaceId: string;
  data: Record<string, unknown[]>;
  files: BackupFile[];
}

function blobToDataUrl(b: Blob): Promise<string> {
  if (typeof FileReader === "undefined") {
    return b.arrayBuffer().then((buf) => {
      const u8 = new Uint8Array(buf);
      let bin = "";
      for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      return `data:${b.type};base64,${btoa(bin)}`;
    });
  }
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}

function dataUrlToBlob(u: string): Blob {
  const m = u.match(/^data:([^;,]*)(;base64)?,(.*)$/s);
  if (!m) throw new Error("檔案格式錯誤");
  const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: m[1] });
}

export async function exportBackup(): Promise<Backup> {
  const d = await db();
  const ws = getSession().workspaceId;
  const data: Record<string, unknown[]> = {};
  for (const c of [...COLLECTIONS, "auditLogs"] as const) data[c] = await d.getAllFromIndex(c, "workspaceId", ws);
  const files: BackupFile[] = [];
  for (const f of (await d.getAllFromIndex("files", "workspaceId", ws)) as FileRecord[]) {
    const { blob, ...rest } = f;
    files.push({ ...rest, dataUrl: await blobToDataUrl(blob) });
  }
  await audit("export", "backup", undefined, "匯出完整備份");
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: nowIso(), workspaceId: ws, data, files };
}

export function parseBackup(text: string): Backup {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error("不是有效的備份檔（JSON 格式錯誤）");
  }
  const b = j as Backup;
  if (!b || b.format !== BACKUP_FORMAT) throw new Error("不是智能客戶管理系統CRM的備份檔");
  if (typeof b.version !== "number" || b.version > BACKUP_VERSION) throw new Error("備份檔版本較新，請先更新 App");
  if (!b.data || typeof b.data !== "object") throw new Error("備份檔缺少資料");
  return b;
}

export interface RestoreSummary {
  added: number;
  updated: number;
  skipped: number;
  files: number;
}

/** 合併還原：資料一律寫入「目前」工作空間與使用者 */
export async function restoreBackup(b: Backup): Promise<RestoreSummary> {
  const d = await db();
  const s = getSession();
  const sum: RestoreSummary = { added: 0, updated: 0, skipped: 0, files: 0 };
  for (const c of [...COLLECTIONS, "auditLogs"] as const) {
    const rows = (b.data[c] ?? []) as Record<string, unknown>[];
    if (!Array.isArray(rows)) continue;
    const tx = d.transaction(c, "readwrite");
    for (const r of rows) {
      if (!r || typeof r !== "object" || typeof r.id !== "string") {
        sum.skipped++;
        continue;
      }
      const rec = { ...r, workspaceId: s.workspaceId } as Record<string, unknown>;
      if (c !== "auditLogs") rec.ownerId = s.userId;
      const cur = (await tx.store.get(r.id)) as Record<string, unknown> | undefined;
      if (cur && cur.workspaceId !== s.workspaceId) {
        sum.skipped++;
        continue;
      }
      if (!cur) {
        await tx.store.put(rec);
        sum.added++;
      } else if (String(rec.updatedAt ?? "") > String(cur.updatedAt ?? "")) {
        await tx.store.put(rec);
        sum.updated++;
      } else sum.skipped++;
    }
    await tx.done;
  }
  for (const f of b.files ?? []) {
    if (!f?.id || !f.dataUrl) continue;
    const exist = await d.get("files", f.id);
    if (exist) continue;
    const { dataUrl, ...rest } = f;
    await d.put("files", { ...rest, workspaceId: s.workspaceId, blob: dataUrlToBlob(dataUrl) });
    sum.files++;
  }
  await audit("restore", "backup", undefined, `還原備份：新增 ${sum.added}、更新 ${sum.updated}、照片 ${sum.files}`);
  emitAll();
  return sum;
}

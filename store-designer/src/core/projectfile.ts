/** JSON 完整備份（含圖片）與匯入檢查 */
import { clone, uid } from "./model";
import type { ImageRec, Project, Scheme } from "./types";

export interface BackupFile {
  app: "store-designer";
  kind: "project-backup";
  version: 2;
  savedAt: string;
  project: Project;
  images: { id: string; name: string; kind: ImageRec["kind"]; w: number; h: number; type: string; data: string }[];
}

const isNum = (v: unknown) => typeof v === "number" && Number.isFinite(v);

export function validateScheme(s: Scheme, path: string): string[] {
  const err: string[] = [];
  if (!s || typeof s !== "object") return [`${path} 不是方案資料`];
  if (!s.space || !isNum(s.space.w) || !isNum(s.space.d) || !isNum(s.space.h)) err.push(`${path} 缺少空間尺寸`);
  if (!Array.isArray(s.objects)) err.push(`${path} 缺少物件清單`);
  else
    s.objects.forEach((o, i) => {
      if (typeof o.id !== "string" || typeof o.type !== "string") err.push(`${path} 第 ${i + 1} 個物件缺少編號或類型`);
      for (const k of ["x", "y", "z", "w", "d", "h", "rot"] as const) if (!isNum(o[k])) err.push(`${path} 物件「${o.name ?? i + 1}」的 ${k} 不是數字`);
    });
  if (!Array.isArray(s.decals)) err.push(`${path} 缺少貼圖清單`);
  return err;
}

/** 檢查格式、版本與資料完整性，回傳可以給使用者看的錯誤 */
export function validateBackup(data: unknown): { ok: true; file: BackupFile } | { ok: false; errors: string[] } {
  const f = data as BackupFile;
  if (!f || f.app !== "store-designer") return { ok: false, errors: ["這不是「我的店面設計師」的專案備份檔。"] };
  if (f.version !== 2) return { ok: false, errors: [`不支援的版本：${String(f.version)}（目前支援 2）。`] };
  if (!f.project || !Array.isArray(f.project.schemes) || !f.project.schemes.length) return { ok: false, errors: ["備份檔裡沒有方案資料。"] };
  const errors = f.project.schemes.flatMap((s, i) => validateScheme(s, `方案${i + 1}`));
  const ids = new Set((f.images ?? []).map((i) => i.id));
  const used = new Set<string>();
  for (const s of f.project.schemes) {
    for (const d of s.decals ?? []) used.add(d.imageId);
    for (const o of s.objects ?? []) if (o.texture) used.add(o.texture);
  }
  for (const k of ["logoId", "menuId", "mascotId", "posterId"] as const) if (f.project.brand?.[k]) used.add(f.project.brand[k] as string);
  const missing = [...used].filter((u) => !ids.has(u));
  if (missing.length) errors.push(`有 ${missing.length} 張圖片不在備份檔裡，匯入後會顯示空白。`);
  return errors.length && errors.some((e) => !e.includes("圖片")) ? { ok: false, errors } : { ok: true, file: f };
}

/** 匯入時換成新的專案 id，避免覆蓋現有專案 */
export function asNewProject(p: Project): Project {
  const c = clone(p);
  c.id = uid("p");
  c.updatedAt = new Date().toISOString();
  return c;
}

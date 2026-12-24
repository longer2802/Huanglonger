export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
export const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll(sel)] as T[];
export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function download(name: string, data: string | Blob, type = "application/octet-stream") {
  const blob = typeof data === "string" && data.startsWith("data:") ? null : data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement("a");
  a.download = name;
  a.href = blob ? URL.createObjectURL(blob) : (data as string);
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (blob) setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export const fmtTime = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, "_").slice(0, 60);

/** 下載檔名只用英文、數字（部分瀏覽器會把中文檔名換成「download」） */
export function fileBase(brandEn: string | undefined, kind: string) {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
  const en = (brandEn ?? "").replace(/[^A-Za-z0-9]+/g, "").slice(0, 30) || "StoreDesign";
  return `${en}_${kind}_${stamp}`;
}

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((res) => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = accept;
    i.onchange = () => res(i.files?.[0] ?? null);
    i.click();
  });
}

/**
 * 在手機上先把照片壓縮成 JPEG 再上傳：
 * 寬度最多 1440 px（手機看很清楚），很長的海報／制度圖最高 9000 px，檔案壓到 950 KB 以內。
 */
export type Prepared = { data: string; w: number; h: number; preview: string; bytes: number };

const MAX_W = 1440, MAX_H = 9000, MAX_AREA = 12_000_000, MAX_BYTES = 950 * 1024;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`讀不到「${file.name}」，請改用 JPG 或 PNG 圖片`)); };
    img.src = url;
  });
}

const toBlob = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("圖片壓縮失敗"))), "image/jpeg", q));

const toDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

export async function prepareImage(file: File): Promise<Prepared> {
  if (!file.type.startsWith("image/")) throw new Error(`「${file.name}」不是圖片檔`);
  const img = await loadImage(file);
  let scale = Math.min(1, MAX_W / img.naturalWidth, MAX_H / img.naturalHeight, Math.sqrt(MAX_AREA / (img.naturalWidth * img.naturalHeight)));
  for (let attempt = 0; attempt < 6; attempt++) {
    const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; // 透明背景（PNG）改成白底
    g.fillRect(0, 0, w, h);
    g.drawImage(img, 0, 0, w, h);
    for (const q of [0.86, 0.78, 0.7, 0.62]) {
      const blob = await toBlob(c, q);
      if (blob.size <= MAX_BYTES) {
        const preview = await toDataUrl(blob);
        return { data: preview.slice(preview.indexOf(",") + 1), w, h, preview, bytes: blob.size };
      }
    }
    scale *= 0.8;
  }
  throw new Error(`「${file.name}」太大，壓縮後仍超過 1 MB`);
}

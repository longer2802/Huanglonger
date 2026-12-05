/** 瀏覽器端圖片工具：讀檔（含方向校正）、壓縮、Canvas 互轉。 */
import type { Img } from "./mask";

export const ACCEPT = "image/jpeg,image/png,image/webp";
const OK_TYPES = ["image/jpeg", "image/png", "image/webp"];

export class ImageError extends Error {}

/** 讀圖片並縮到最長邊 maxSide；createImageBitmap 預設會依 EXIF 校正方向 */
export async function loadImage(file: Blob, maxSide = 1600): Promise<HTMLCanvasElement> {
  const type = file.type || "";
  let bmp: ImageBitmap | HTMLImageElement;
  try {
    bmp = "createImageBitmap" in window ? await createImageBitmap(file, { imageOrientation: "from-image" }) : await viaImg(file);
  } catch {
    try {
      bmp = await viaImg(file);
    } catch {
      const hint = /heic|heif/i.test(type) || /\.hei[cf]$/i.test((file as File).name ?? "") ? "iPhone 的 HEIC 格式在這個瀏覽器無法解析，請到「設定 › 相機 › 格式」改選「最相容」，或改用截圖。" : "";
      throw new ImageError(`無法讀取這張圖片。請使用 JPG、PNG 或 WebP。${hint}`);
    }
  }
  if (type && !OK_TYPES.includes(type) && !type.startsWith("image/")) throw new ImageError("請選擇圖片檔（JPG、PNG、WebP）。");
  const w0 = bmp.width, h0 = bmp.height;
  if (!w0 || !h0) throw new ImageError("圖片沒有內容。");
  const k = Math.min(1, maxSide / Math.max(w0, h0));
  const c = makeCanvas(Math.round(w0 * k), Math.round(h0 * k));
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  if ("close" in bmp) bmp.close();
  return c;
}

function viaImg(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => (URL.revokeObjectURL(url), resolve(img));
    img.onerror = () => (URL.revokeObjectURL(url), reject(new Error("decode")));
    img.src = url;
  });
}

export function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}

export const toBlob = (c: HTMLCanvasElement, type = "image/png", q = 0.92) =>
  new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("無法輸出圖片"))), type, q));

export const imgData = (c: HTMLCanvasElement): ImageData & Img => c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height);

export async function blobToCanvas(b: Blob): Promise<HTMLCanvasElement> {
  return loadImage(b, 4096);
}

/** 縮小到運算用的尺寸 */
export function downscale(c: HTMLCanvasElement, maxSide: number) {
  const k = Math.min(1, maxSide / Math.max(c.width, c.height));
  if (k === 1) return c;
  const d = makeCanvas(Math.round(c.width * k), Math.round(c.height * k));
  d.getContext("2d")!.drawImage(c, 0, 0, d.width, d.height);
  return d;
}

/** 讀剪貼簿事件中的圖片 */
export function imageFromClipboard(e: ClipboardEvent): File | null {
  for (const it of Array.from(e.clipboardData?.items ?? [])) if (it.kind === "file" && it.type.startsWith("image/")) return it.getAsFile();
  return null;
}

/** 下載檔案；在 claude.ai 預覽頁中改用平台提供的下載確認（其他環境用一般連結下載） */
export async function download(blob: Blob, name: string) {
  const host = (window as unknown as { claude?: { use?: (n: string) => Promise<{ save: (f: { filename: string; data: Blob }) => Promise<unknown> } | null> } }).claude;
  if (host?.use) {
    const d = await host.use("downloads").catch(() => null);
    if (d) return void (await d.save({ filename: name, data: blob }));
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** 讓瀏覽器有機會更新畫面（顯示真實處理階段） */
export const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

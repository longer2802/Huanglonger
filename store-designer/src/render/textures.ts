import { bold, readableOn } from "../core/color";
/**
 * 圖片貼圖：使用者上傳的 Logo、菜單、照片（從 IndexedDB 讀取），
 * 以及用 Canvas 畫出來的招牌、菜單、占位 Logo。繁體中文用系統字型繪製。
 */
import * as THREE from "three";
import { getImage, putImage } from "../core/store";
import { uid } from "../core/model";
import type { Brand, ImageRec } from "../core/types";

export const FONT_STACK: Record<Brand["font"], string> = {
  sans: `"PingFang TC","Noto Sans TC","Microsoft JhengHei","Heiti TC","WenQuanYi Zen Hei",sans-serif`,
  serif: `"Songti TC","Noto Serif TC","PMingLiU","MingLiU",serif`,
  round: `"Yuanti TC","jf open 粉圓","Noto Sans TC","PingFang TC","Microsoft JhengHei","WenQuanYi Zen Hei",sans-serif`,
};

const imgCache = new Map<string, Promise<HTMLImageElement | null>>();
const texCache = new Map<string, THREE.Texture>();
const recCache = new Map<string, ImageRec>();

export function loadImageEl(id: string): Promise<HTMLImageElement | null> {
  const hit = imgCache.get(id);
  if (hit) return hit;
  const p = getImage(id).then(
    (rec) =>
      new Promise<HTMLImageElement | null>((res) => {
        if (!rec) return res(null);
        recCache.set(id, rec);
        const url = URL.createObjectURL(rec.blob);
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => res(null);
        im.src = url;
      }),
  );
  imgCache.set(id, p);
  return p;
}

export const imageRec = (id: string) => recCache.get(id);

/** 同步取得貼圖（還沒載入時先回傳空白貼圖，載入後觸發 onReady） */
export function imageTexture(id: string, onReady: () => void): THREE.Texture | null {
  const hit = texCache.get(id);
  if (hit) return hit;
  const t = new THREE.Texture();
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  texCache.set(id, t);
  loadImageEl(id).then((im) => {
    if (!im) return;
    t.image = im;
    t.needsUpdate = true;
    t.userData.aspect = im.naturalWidth / im.naturalHeight;
    onReady();
  });
  return t;
}

export function forgetImage(id: string) {
  imgCache.delete(id);
  const t = texCache.get(id);
  t?.dispose();
  texCache.delete(id);
  recCache.delete(id);
}

/** 上傳圖片：自動壓縮到合理尺寸；PNG／WEBP 保留透明背景 */
export async function importImage(file: Blob, name: string, kind: ImageRec["kind"], max = 1600): Promise<ImageRec> {
  const okType = /image\/(png|jpe?g|webp)/.test(file.type);
  if (!okType) throw new Error("只支援 PNG、JPG、JPEG、WEBP 圖片。");
  const url = URL.createObjectURL(file);
  const im = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("圖片讀取失敗，檔案可能損毀。"));
    i.src = url;
  });
  const scale = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const w = Math.max(1, Math.round(im.naturalWidth * scale));
  const h = Math.max(1, Math.round(im.naturalHeight * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d")!.drawImage(im, 0, 0, w, h);
  URL.revokeObjectURL(url);
  const keepAlpha = file.type !== "image/jpeg" && file.type !== "image/jpg";
  const type = keepAlpha ? "image/png" : "image/jpeg";
  const blob: Blob = scale < 1 || keepAlpha ? await new Promise((res) => c.toBlob((b) => res(b!), type, 0.88)) : file;
  const rec: ImageRec = { id: uid("img"), name, kind, w, h, type, blob, createdAt: new Date().toISOString() };
  await putImage(rec);
  return rec;
}

export async function canvasToImage(c: HTMLCanvasElement, name: string, kind: ImageRec["kind"], id?: string): Promise<ImageRec> {
  const blob: Blob = await new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
  const rec: ImageRec = { id: id ?? uid("img"), name, kind, w: c.width, h: c.height, type: "image/png", blob, createdAt: new Date().toISOString() };
  if (id) forgetImage(id);
  await putImage(rec);
  return rec;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** 占位 Logo（文字），清楚標示不是原始品牌 Logo */
export function placeholderLogo(b: Pick<Brand, "nameZh" | "nameEn" | "primary" | "secondary" | "accent" | "font">) {
  const c = document.createElement("canvas");
  c.width = c.height = 640;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 640, 640);
  g.fillStyle = b.primary;
  g.beginPath();
  g.arc(320, 320, 300, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = b.accent;
  g.lineWidth = 10;
  g.beginPath();
  g.arc(320, 320, 270, 0, Math.PI * 2);
  g.stroke();
  // 蛋形與葉子
  g.fillStyle = b.accent;
  g.beginPath();
  g.ellipse(320, 230, 70, 92, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = b.secondary;
  g.beginPath();
  g.arc(320, 248, 38, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#7fb069";
  g.beginPath();
  g.ellipse(390, 160, 22, 46, 0.7, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = b.accent;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `900 96px ${FONT_STACK[b.font]}`;
  g.fillText(b.nameZh.slice(0, 5), 320, 400);
  g.font = `700 44px ${FONT_STACK.sans}`;
  g.fillText(b.nameEn.toUpperCase().slice(0, 16), 320, 478);
  g.font = `600 22px ${FONT_STACK.sans}`;
  g.globalAlpha = 0.75;
  g.fillText("Logo 占位", 320, 530);
  return c;
}

/** 吉祥物占位：簡單的熊臉圖示與名字 */
export function placeholderMascot(b: Brand) {
  const c = document.createElement("canvas");
  c.width = 960;
  c.height = 720;
  const g = c.getContext("2d")!;
  g.fillStyle = b.accent;
  g.fillRect(0, 0, 960, 720);
  g.fillStyle = b.primary;
  g.fillRect(0, 600, 960, 120);
  // 樹
  for (const [x, s] of [[120, 1], [840, 0.85], [760, 0.6]] as [number, number][]) {
    g.fillStyle = "#7a5a3a";
    g.fillRect(x - 10 * s, 420 - 40 * s, 20 * s, 200 * s);
    g.fillStyle = "#5f8f6e";
    g.beginPath(); g.arc(x, 380 - 60 * s, 110 * s, 0, Math.PI * 2); g.fill();
  }
  // 熊
  const cx = 480;
  const cy = 330;
  g.fillStyle = "#a9794f";
  for (const dx of [-120, 120]) { g.beginPath(); g.arc(cx + dx, cy - 120, 55, 0, Math.PI * 2); g.fill(); }
  g.beginPath(); g.arc(cx, cy, 170, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#f0d9b5";
  g.beginPath(); g.ellipse(cx, cy + 55, 80, 62, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#2b2420";
  for (const dx of [-62, 62]) { g.beginPath(); g.arc(cx + dx, cy - 20, 16, 0, Math.PI * 2); g.fill(); }
  g.beginPath(); g.ellipse(cx, cy + 32, 24, 17, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = b.secondary;
  g.beginPath(); g.ellipse(cx + 150, cy - 150, 34, 44, 0.3, 0, Math.PI * 2); g.fill();
  g.fillStyle = b.accent;
  g.textAlign = "center";
  g.font = `900 64px ${FONT_STACK[b.font]}`;
  g.fillText(b.mascotName || "吉祥物", cx, 680);
  g.fillStyle = b.primary;
  g.font = `700 40px ${FONT_STACK[b.font]}`;
  g.fillText(b.slogan.slice(0, 18), cx, 570);
  g.globalAlpha = 0.6;
  g.font = `600 22px ${FONT_STACK.sans}`;
  g.fillText("吉祥物占位圖", 880, 40);
  return c;
}

export interface MenuItem { name: string; price: string; star?: boolean; photo?: string }
export interface MenuData { title: string; cats: { name: string; items: MenuItem[] }[]; bg: string; fg: string; accent: string; showLogo: boolean; note: string }

export const DEMO_MENU: MenuData = {
  title: "早安菜單",
  bg: "#fbf6ea",
  fg: "#2f5d46",
  accent: "#f2c14e",
  showLogo: true,
  note: "示範菜單，品項與價格請自行修改",
  cats: [
    { name: "手作粉漿蛋餅", items: [{ name: "原味蛋餅", price: "35", star: true }, { name: "玉米蛋餅", price: "45" }, { name: "起司蛋餅", price: "50" }, { name: "培根蛋餅", price: "55" }] },
    { name: "吐司・漢堡", items: [{ name: "火腿蛋吐司", price: "45" }, { name: "豬排蛋堡", price: "65", star: true }, { name: "鮪魚吐司", price: "45" }] },
    { name: "飲品", items: [{ name: "古早味紅茶", price: "25" }, { name: "無糖豆漿", price: "25" }, { name: "奶茶", price: "35" }] },
  ],
};

/** 簡易菜單產生器：畫成直式圖片 */
export async function drawMenu(m: MenuData, b: Brand): Promise<HTMLCanvasElement> {
  const W = 1080;
  const H = 1440;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const font = FONT_STACK[b.font];
  g.fillStyle = m.bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = m.fg;
  g.fillRect(0, 0, W, 210);
  let x0 = 60;
  if (m.showLogo && b.logoId) {
    const im = await loadImageEl(b.logoId);
    if (im) {
      const s = 160 / Math.max(im.naturalWidth, im.naturalHeight);
      g.drawImage(im, 60, 25, im.naturalWidth * s, im.naturalHeight * s);
      x0 = 60 + im.naturalWidth * s + 30;
    }
  }
  g.fillStyle = m.bg;
  g.textBaseline = "alphabetic";
  g.font = `900 84px ${font}`;
  g.fillText(m.title, x0, 120);
  g.font = `600 36px ${font}`;
  g.globalAlpha = 0.85;
  g.fillText(b.nameZh + (b.nameEn ? `  ${b.nameEn}` : ""), x0, 175);
  g.globalAlpha = 1;
  let y = 290;
  const colW = W - 120;
  for (const cat of m.cats) {
    if (y > H - 120) break;
    g.fillStyle = m.accent;
    roundRect(g, 50, y - 56, 16, 64, 8);
    g.fill();
    g.fillStyle = m.fg;
    g.font = `900 52px ${font}`;
    g.fillText(cat.name, 86, y);
    y += 80;
    for (const it of cat.items) {
      if (y > H - 90) break;
      g.font = `700 44px ${font}`;
      g.fillStyle = m.fg;
      const label = it.name;
      g.fillText(label, 86, y);
      const lw = g.measureText(label).width;
      if (it.star) {
        g.fillStyle = m.accent;
        roundRect(g, 86 + lw + 16, y - 38, 92, 46, 23);
        g.fill();
        g.fillStyle = m.fg;
        g.font = `800 28px ${font}`;
        g.fillText("推薦", 86 + lw + 34, y - 6);
      }
      g.font = `800 46px ${FONT_STACK.sans}`;
      g.fillStyle = m.fg;
      g.textAlign = "right";
      g.fillText(it.price ? `$${it.price}` : "", 60 + colW, y);
      g.textAlign = "left";
      g.strokeStyle = m.fg;
      g.globalAlpha = 0.15;
      g.setLineDash([6, 10]);
      g.beginPath();
      g.moveTo(86, y + 22);
      g.lineTo(60 + colW, y + 22);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
      y += 74;
    }
    y += 40;
  }
  if (m.note) {
    g.font = `500 28px ${font}`;
    g.fillStyle = m.fg;
    g.globalAlpha = 0.6;
    g.fillText(m.note, 60, H - 40);
    g.globalAlpha = 1;
  }
  return c;
}

export interface SignProps {
  style?: "flat" | "lightbox" | "wood" | "round" | "letters" | "neon" | "banner";
  text?: string;
  sub?: string;
  bg?: string;
  fg?: string;
  size?: number;
  logo?: "left" | "top" | "none";
  border?: boolean;
  lit?: boolean;
}

/** 招牌貼圖 */
export function drawSign(p: SignProps, b: Brand, wM: number, hM: number, logo: HTMLImageElement | null, transparent = false) {
  const scale = 360;
  const W = Math.max(64, Math.min(2048, Math.round(wM * scale)));
  const H = Math.max(64, Math.min(1024, Math.round(hM * scale)));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const bg = p.bg ?? bold(b.primary);
  // 文字和底色太接近（例如淡黃底配白字）時，自動換成看得清楚的顏色
  const fg = readableOn(bg, p.fg ?? b.accent);
  const font = FONT_STACK[b.font];
  if (!transparent) {
    if (p.style === "wood") {
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 0.12;
      for (let y = 0; y < H; y += 6) {
        g.fillStyle = y % 12 ? "#000" : "#fff";
        g.fillRect(0, y, W, 2);
      }
      g.globalAlpha = 1;
    } else {
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
    }
    if (p.border !== false) {
      g.strokeStyle = fg;
      g.globalAlpha = 0.85;
      g.lineWidth = Math.max(4, H * 0.04);
      roundRect(g, g.lineWidth, g.lineWidth, W - g.lineWidth * 2, H - g.lineWidth * 2, H * 0.08);
      g.stroke();
      g.globalAlpha = 1;
    }
  }
  const text = p.text || b.nameZh;
  const sub = p.sub ?? (b.nameEn || b.slogan);
  const logoMode = p.logo ?? (logo ? "left" : "none");
  let tx = W / 2;
  let maxW = W * 0.86;
  const round = p.style === "round";
  if (logo && logoMode !== "none") {
    const ls = round ? H * 0.46 : logoMode === "top" ? H * 0.42 : H * 0.78;
    const ar = logo.naturalWidth / logo.naturalHeight;
    const lw = ls * ar;
    if (logoMode === "left" && !round) {
      const total = lw + H * 0.15;
      g.drawImage(logo, W * 0.06, (H - ls) / 2, lw, ls);
      tx = W * 0.06 + total + (W * 0.94 - (W * 0.06 + total)) / 2;
      maxW = W * 0.94 - (W * 0.06 + total);
    } else {
      g.drawImage(logo, (W - lw) / 2, H * 0.08, lw, ls);
    }
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = fg;
  const fit = (t: string, size: number, weight: number) => {
    let s = size;
    g.font = `${weight} ${s}px ${font}`;
    while (g.measureText(t).width > maxW && s > 10) {
      s -= 2;
      g.font = `${weight} ${s}px ${font}`;
    }
    return s;
  };
  if (p.style === "neon") {
    g.shadowColor = fg;
    g.shadowBlur = H * 0.12;
  }
  const big = (p.size ?? 1) * (round ? H * 0.2 : logoMode === "top" && logo ? H * 0.26 : H * 0.42);
  const top = logoMode === "top" && logo && !round;
  const ty = round ? H * 0.72 : top ? H * 0.68 : sub ? H * 0.42 : H * 0.5;
  fit(text, big, 900);
  g.fillText(text, tx, ty);
  if (sub && !round) {
    fit(sub, big * 0.38, 700);
    g.globalAlpha = 0.85;
    g.fillText(sub, tx, top ? H * 0.88 : H * 0.76);
    g.globalAlpha = 1;
  }
  g.shadowBlur = 0;
  return c;
}

export function canvasTexture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

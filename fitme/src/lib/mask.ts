/**
 * 純運算的圖片遮罩工具（不依賴 DOM，可在 Node 測試）：
 * 背景去除（從四邊往內填色）、邊緣柔化、內容範圍、輪廓寬度、人體輪廓估算定位點。
 */
import type { GarmentAnchors, Landmarks } from "./types";

export interface Img {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** 取四邊像素，分成最多 3 群代表色（簡易 k-means） */
export function borderColors(img: Img, k = 3): number[][] {
  const { data, width: w, height: h } = img;
  const pts: number[][] = [];
  const step = Math.max(1, Math.floor((w + h) / 400));
  const push = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    if (data[i + 3] > 10) pts.push([data[i], data[i + 1], data[i + 2]]);
  };
  for (let x = 0; x < w; x += step) (push(x, 0), push(x, h - 1));
  for (let y = 0; y < h; y += step) (push(0, y), push(w - 1, y));
  if (!pts.length) return [];
  let cs = [pts[0], pts[Math.floor(pts.length / 3)], pts[Math.floor((2 * pts.length) / 3)]].slice(0, k).map((c) => [...c]);
  for (let it = 0; it < 8; it++) {
    const sum = cs.map(() => [0, 0, 0, 0]);
    for (const p of pts) {
      let bi = 0, bd = Infinity;
      cs.forEach((c, i) => {
        const d = dist2(p, c);
        if (d < bd) (bd = d, bi = i);
      });
      sum[bi][0] += p[0]; sum[bi][1] += p[1]; sum[bi][2] += p[2]; sum[bi][3]++;
    }
    cs = sum.map((s, i) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : cs[i]));
  }
  // 只保留至少占 8% 邊緣的顏色，避免把衣服碰到邊緣的顏色當成背景
  const counts = cs.map(() => 0);
  for (const p of pts) {
    let bi = 0, bd = Infinity;
    cs.forEach((c, i) => {
      const d = dist2(p, c);
      if (d < bd) (bd = d, bi = i);
    });
    counts[bi]++;
  }
  return cs.filter((_, i) => counts[i] >= pts.length * 0.08);
}

const dist2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/**
 * 背景遮罩：從四邊開始，把顏色接近邊緣代表色、且彼此相連的像素標成背景。
 * 回傳 alpha（0＝背景，255＝主體），已做 1 像素邊緣柔化。
 */
export function backgroundMask(img: Img, tolerance = 40): Uint8ClampedArray {
  const { data, width: w, height: h } = img;
  const refs = borderColors(img);
  const t2 = tolerance * tolerance;
  const isBgColor = (i: number) => {
    if (data[i * 4 + 3] < 10) return true;
    const p = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    return refs.some((c) => dist2(p, c) <= t2);
  };
  const bg = new Uint8Array(w * h);
  const stack: number[] = [];
  const seed = (x: number, y: number) => {
    const i = y * w + x;
    if (!bg[i] && isBgColor(i)) (bg[i] = 1, stack.push(i));
  };
  for (let x = 0; x < w; x++) (seed(x, 0), seed(x, h - 1));
  for (let y = 0; y < h; y++) (seed(0, y), seed(w - 1, y));
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w, y = (i - x) / w;
    if (x > 0) seed(x - 1, y);
    if (x < w - 1) seed(x + 1, y);
    if (y > 0) seed(x, y - 1);
    if (y < h - 1) seed(x, y + 1);
  }
  return feather(bg, w, h);
}

/** 主體＝255、背景＝0，邊界像素依周圍 3×3 背景比例給半透明 */
export function feather(bg: Uint8Array, w: number, h: number): Uint8ClampedArray {
  const a = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (bg[i]) continue;
      let n = 0, b = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          n++;
          b += bg[yy * w + xx];
        }
      a[i] = b ? Math.round(255 * (1 - (b / n) * 0.6)) : 255;
    }
  return a;
}

/** alpha 大於門檻的範圍 */
export function alphaBox(alpha: ArrayLike<number>, w: number, h: number, th = 128) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (alpha[y * w + x] > th) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** 某一列主體最左與最右 */
export function rowExtent(alpha: ArrayLike<number>, w: number, y: number, th = 128): [number, number] | null {
  let a = -1, b = -1;
  for (let x = 0; x < w; x++)
    if (alpha[y * w + x] > th) {
      if (a < 0) a = x;
      b = x;
    }
  return a < 0 ? null : [a, b];
}

/** 取一段高度範圍內各列寬度的中位數與中心 */
function bandExtent(alpha: ArrayLike<number>, w: number, y0: number, y1: number) {
  const ws: [number, number][] = [];
  for (let y = Math.round(y0); y <= Math.round(y1); y++) {
    const e = rowExtent(alpha, w, y);
    if (e) ws.push(e);
  }
  if (!ws.length) return null;
  ws.sort((p, q) => p[1] - p[0] - (q[1] - q[0]));
  const m = ws[Math.floor(ws.length / 2)];
  return { width: m[1] - m[0] + 1, cx: (m[0] + m[1]) / 2 };
}

/**
 * 商品定位參考：
 * 上衣：衣身寬取 65%～80% 高度（袖子以下）；定位點＝肩線中心（頂端往下 8%）。
 * 褲子：腰頭寬取最上方 0～4%；定位點＝腰頭中心。
 */
export function garmentAnchors(alpha: ArrayLike<number>, w: number, h: number, kind: "top" | "bottom"): GarmentAnchors {
  const box = alphaBox(alpha, w, h) ?? { x0: 0, y0: 0, x1: w - 1, y1: h - 1, w, h };
  if (kind === "top") {
    const band = bandExtent(alpha, w, box.y0 + box.h * 0.65, box.y0 + box.h * 0.8);
    const cx = band?.cx ?? box.x0 + box.w / 2;
    return { ax: cx, ay: box.y0 + box.h * 0.08, refWidth: band?.width ?? box.w, refHeight: box.h };
  }
  const band = bandExtent(alpha, w, box.y0, box.y0 + Math.max(2, box.h * 0.04));
  return { ax: band?.cx ?? box.x0 + box.w / 2, ay: box.y0, refWidth: band?.width ?? box.w, refHeight: box.h };
}

/** 依一般人體比例的預設定位點（0～1），以身體範圍（頭頂到腳底）縮放 */
export function templateLandmarks(box?: { x0: number; y0: number; w: number; h: number }, iw = 1, ih = 1): Landmarks {
  const b = box ?? { x0: iw * 0.25, y0: ih * 0.04, w: iw * 0.5, h: ih * 0.92 };
  const cx = b.x0 + b.w / 2;
  const sw = Math.min(b.w * 0.5, b.h * 0.13); // 肩寬約為身高 0.24～0.26，取半邊
  const at = (dx: number, fy: number) => ({ x: (cx + dx) / iw, y: (b.y0 + b.h * fy) / ih });
  return {
    shoulderL: at(-sw, 0.19), shoulderR: at(sw, 0.19),
    hipL: at(-sw * 0.78, 0.5), hipR: at(sw * 0.78, 0.5),
    kneeL: at(-sw * 0.42, 0.72), kneeR: at(sw * 0.42, 0.72),
    ankleL: at(-sw * 0.36, 0.95), ankleR: at(sw * 0.36, 0.95),
  };
}

/**
 * 從人體輪廓估算定位點：頭頂到腳底＝身體範圍；肩寬取肩膀高度附近、扣掉手臂後的寬度。
 * 這是幾何估算，不是骨架辨識，結果一定要讓使用者確認。
 */
export function silhouetteLandmarks(alpha: ArrayLike<number>, w: number, h: number): Landmarks | null {
  const box = alphaBox(alpha, w, h);
  if (!box || box.h < h * 0.4) return null;
  const lm = templateLandmarks(box, w, h);
  // 肩膀高度：輪廓寬度從脖子往下第一次明顯變寬的位置
  const neck = bandExtent(alpha, w, box.y0 + box.h * 0.13, box.y0 + box.h * 0.15);
  const sh = bandExtent(alpha, w, box.y0 + box.h * 0.185, box.y0 + box.h * 0.2);
  if (neck && sh && sh.width > neck.width * 1.6) {
    const half = Math.min(sh.width / 2, box.h * 0.15) * 0.92; // 稍微內縮，扣掉手臂外側
    lm.shoulderL = { x: (sh.cx - half) / w, y: lm.shoulderL.y };
    lm.shoulderR = { x: (sh.cx + half) / w, y: lm.shoulderR.y };
    const hipHalf = half * 0.8;
    lm.hipL = { x: (sh.cx - hipHalf) / w, y: lm.hipL.y };
    lm.hipR = { x: (sh.cx + hipHalf) / w, y: lm.hipR.y };
  }
  return lm;
}

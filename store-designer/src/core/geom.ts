/** 幾何與單位換算（內部一律公尺）。 */
import type { SObj, Space } from "./types";

export const PING = 3.305785;
export const m2ToPing = (m2: number) => m2 / PING;
export const pingToM2 = (p: number) => p * PING;
export const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const DEG = Math.PI / 180;

export type Unit = "cm" | "m";
export const toUnit = (m: number, u: Unit) => (u === "cm" ? Math.round(m * 1000) / 10 : round(m, 3));
export const fromUnit = (v: number, u: Unit) => (u === "cm" ? v / 100 : v);

/** 只輸入坪數時，依長寬比例（寬:深）算出寬與深 */
export function sizeFromPing(ping: number, ratio: number) {
  const area = pingToM2(ping);
  const w = Math.sqrt(area * ratio);
  return { w: round(w, 2), d: round(area / w, 2) };
}

export type P2 = [number, number];

export function polyArea(poly: P2[]) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

export function pointInPoly(x: number, z: number, poly: P2[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function rectPoly(w: number, d: number): P2[] {
  return [[0, 0], [w, 0], [w, d], [0, d]];
}

/** L 型：從右前角切掉 cut.w × cut.d */
export function lPoly(w: number, d: number, cw: number, cd: number): P2[] {
  return [[0, 0], [w, 0], [w, d - cd], [w - cw, d - cd], [w - cw, d], [0, d]];
}

export function spacePoly(s: Pick<Space, "shape" | "w" | "d" | "cut" | "poly">): P2[] {
  if (s.shape === "rect") return rectPoly(s.w, s.d);
  if (s.shape === "L") return lPoly(s.w, s.d, s.cut?.w ?? s.w / 2, s.cut?.d ?? s.d / 3);
  return s.poly;
}

export function bbox(poly: P2[]) {
  const xs = poly.map((p) => p[0]);
  const zs = poly.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

/** 物件旋轉後實際佔用的寬深方向單位向量：ax = 物件寬度方向，az = 物件深度方向（正面 +） */
export function axes(rotDeg: number) {
  const r = rotDeg * DEG;
  // 平面圖順時針旋轉（x 右、z 下）
  const ax: P2 = [Math.cos(r), Math.sin(r)];
  const az: P2 = [-Math.sin(r), Math.cos(r)];
  return { ax, az };
}

/** 物件在平面上的四個角（含旋轉） */
export function corners(o: Pick<SObj, "x" | "z" | "w" | "d" | "rot">, pad = 0): P2[] {
  const { ax, az } = axes(o.rot);
  const hw = o.w / 2 + pad;
  const hd = o.d / 2 + pad;
  return [
    [o.x - ax[0] * hw - az[0] * hd, o.z - ax[1] * hw - az[1] * hd],
    [o.x + ax[0] * hw - az[0] * hd, o.z + ax[1] * hw - az[1] * hd],
    [o.x + ax[0] * hw + az[0] * hd, o.z + ax[1] * hw + az[1] * hd],
    [o.x - ax[0] * hw + az[0] * hd, o.z - ax[1] * hw + az[1] * hd],
  ];
}

/** 旋轉後的外接長方形（佔地範圍） */
export function footprintBox(o: Pick<SObj, "x" | "z" | "w" | "d" | "rot">) {
  return bbox(corners(o));
}

function project(poly: P2[], axis: P2) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of poly) {
    const v = p[0] * axis[0] + p[1] * axis[1];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [min, max];
}

/** 兩個凸多邊形是否重疊（分離軸）。eps 讓剛好貼齊不算重疊 */
export function polysOverlap(a: P2[], b: P2[], eps = 0.002) {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const n: P2 = [p2[1] - p1[1], p1[0] - p2[0]];
      const len = Math.hypot(n[0], n[1]) || 1;
      const axis: P2 = [n[0] / len, n[1] / len];
      const [amin, amax] = project(a, axis);
      const [bmin, bmax] = project(b, axis);
      if (amax <= bmin + eps || bmax <= amin + eps) return false;
    }
  }
  return true;
}

export function segDist(p: P2, a: P2, b: P2) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz || 1e-9;
  const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2, 0, 1);
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz));
}

/** 兩個多邊形之間最短距離（重疊時為 0） */
export function polyDistance(a: P2[], b: P2[]) {
  if (polysOverlap(a, b, 0)) return 0;
  let best = Infinity;
  for (const [P, Q] of [[a, b], [b, a]] as [P2[], P2[]][]) {
    for (const p of P) for (let i = 0; i < Q.length; i++) best = Math.min(best, segDist(p, Q[i], Q[(i + 1) % Q.length]));
  }
  return best;
}

export function segIntersect(a: P2, b: P2, c: P2, d: P2): P2 | null {
  const r: P2 = [b[0] - a[0], b[1] - a[1]];
  const s: P2 = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  if (t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999) return [a[0] + t * r[0], a[1] + t * r[1]];
  return null;
}

export interface Edge {
  i: number;
  a: P2;
  b: P2;
  len: number;
  /** 沿牆方向單位向量 */
  dir: P2;
  /** 朝室內的法向量 */
  inN: P2;
  /** 物件貼這面牆（正面朝室內）時的 rot */
  rotIn: number;
  /** 掛外牆（正面朝外）時的 rot */
  rotOut: number;
  /** 是否是店面正面（朝 +z 街道） */
  front: boolean;
}

/** rot 角度讓物件正面（local +z）朝向 n */
export function rotFacing(n: P2) {
  // 正面 az = (-sin r, cos r) = n  →  r = atan2(-n.x, n.z)
  const r = Math.atan2(-n[0], n[1]) / DEG;
  return Math.round(((r % 360) + 360) % 360);
}

export function edges(poly: P2[]): Edge[] {
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dir: P2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let inN: P2 = [-dir[1], dir[0]];
    const mx = (a[0] + b[0]) / 2 + inN[0] * 0.01;
    const mz = (a[1] + b[1]) / 2 + inN[1] * 0.01;
    if (!pointInPoly(mx, mz, poly)) inN = [dir[1], -dir[0]];
    const outN: P2 = [-inN[0], -inN[1]];
    return { i, a, b, len, dir, inN, rotIn: rotFacing(inN), rotOut: rotFacing(outN), front: outN[1] > 0.7 };
  });
}

/** 點投影到牆上：回傳沿牆位置 t（公尺）與到牆的距離 */
export function projectToEdge(x: number, z: number, e: Edge) {
  const t = (x - e.a[0]) * e.dir[0] + (z - e.a[1]) * e.dir[1];
  const px = e.a[0] + e.dir[0] * t;
  const pz = e.a[1] + e.dir[1] * t;
  return { t, dist: Math.hypot(x - px, z - pz), px, pz };
}

export function nearestEdge(x: number, z: number, es: Edge[], onlyFront = false) {
  let best: { e: Edge; t: number; dist: number } | null = null;
  for (const e of es) {
    if (onlyFront && !e.front) continue;
    const p = projectToEdge(x, z, e);
    const t = clamp(p.t, 0, e.len);
    const dist = Math.hypot(x - (e.a[0] + e.dir[0] * t), z - (e.a[1] + e.dir[1] * t));
    if (!best || dist < best.dist) best = { e, t, dist };
  }
  return best;
}

export const snapTo = (v: number, step: number) => (step > 0 ? Math.round(v / step) * step : v);
export const normRot = (r: number) => Math.round((((r % 360) + 360) % 360) * 10) / 10;

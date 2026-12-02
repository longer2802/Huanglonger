/**
 * 人員走路：把工作區切成小格子，機具與牆壁（加上半個身體的寬度）是障礙物，
 * 用 A* 找最短路徑再拉直，得到繞過機具的實際走路路線與距離。
 */
import { blocksWalking, rectOf, type FloorLayout, type LayoutItem } from "./layout";
import type { BodySpec, Pt } from "./types";

export interface FloorGrid {
  cell: number;
  cols: number;
  rows: number;
  blocked: Uint8Array;
  /** 有人站著作業的位置附近：可以走，但路線會盡量繞開 */
  soft: Uint8Array;
  softR: number;
  W: number;
  H: number;
}

export function buildGrid(layout: FloorLayout, body: BodySpec): FloorGrid {
  const W = layout.widthCm;
  const H = layout.depthCm;
  const cell = Math.max(10, Math.ceil(Math.max(W, H) / 160));
  const cols = Math.max(1, Math.ceil(W / cell));
  const rows = Math.max(1, Math.ceil(H / cell));
  const blocked = new Uint8Array(cols * rows);
  // 身體中心離機具或牆至少要半個肩寬（略收一點，讓 90 公分走道剛好能走）
  const r = body.shoulderCm * 0.4;
  // 機具、桌位，以及會擋路的隔間牆、柱子
  const rects = [...layout.items, ...(layout.fixtures ?? []).filter(blocksWalking)].map(rectOf);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const x = cx * cell + cell / 2;
      const y = cy * cell + cell / 2;
      let b = x < r || y < r || x > W - r || y > H - r;
      if (!b) for (const q of rects) if (x > q.x1 - r && x < q.x2 + r && y > q.y1 - r && y < q.y2 + r) {
        b = true;
        break;
      }
      blocked[cy * cols + cx] = b ? 1 : 0;
    }
  }
  return { cell, cols, rows, blocked, soft: new Uint8Array(cols * rows), softR: body.shoulderCm + 10, W, H };
}

/** 標記作業站位附近為「有人」：走路會盡量繞開，真的沒路才擠過去（就可能碰撞）。 */
export function markOccupied(g: FloorGrid, points: Pt[]) {
  const R = g.softR;
  for (const p of points) {
    const c0 = Math.max(0, Math.floor((p.x - R) / g.cell));
    const c1 = Math.min(g.cols - 1, Math.floor((p.x + R) / g.cell));
    const r0 = Math.max(0, Math.floor((p.y - R) / g.cell));
    const r1 = Math.min(g.rows - 1, Math.floor((p.y + R) / g.cell));
    for (let cy = r0; cy <= r1; cy++)
      for (let cx = c0; cx <= c1; cx++) {
        const c = centerOf(g, cx, cy);
        if (Math.hypot(c.x - p.x, c.y - p.y) <= R) g.soft[cy * g.cols + cx] = 1;
      }
  }
}

const cellOf = (g: FloorGrid, p: Pt) => ({ cx: Math.min(g.cols - 1, Math.max(0, Math.floor(p.x / g.cell))), cy: Math.min(g.rows - 1, Math.max(0, Math.floor(p.y / g.cell))) });
const centerOf = (g: FloorGrid, cx: number, cy: number): Pt => ({ x: cx * g.cell + g.cell / 2, y: cy * g.cell + g.cell / 2 });
export const isFree = (g: FloorGrid, p: Pt) => {
  if (p.x < 0 || p.y < 0 || p.x >= g.W || p.y >= g.H) return false;
  const { cx, cy } = cellOf(g, p);
  return g.blocked[cy * g.cols + cx] === 0;
};

/** 離 p 最近的可走位置（廣度優先找格子）。 */
export function nearestFree(g: FloorGrid, p: Pt): Pt | null {
  const s = cellOf(g, p);
  if (!g.blocked[s.cy * g.cols + s.cx]) return p;
  const seen = new Uint8Array(g.cols * g.rows);
  const q = [s.cy * g.cols + s.cx];
  seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    const cx = i % g.cols;
    const cy = (i - cx) / g.cols;
    if (!g.blocked[i]) return centerOf(g, cx, cy);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) continue;
      const k = ny * g.cols + nx;
      if (!seen[k]) {
        seen[k] = 1;
        q.push(k);
      }
    }
  }
  return null;
}

/**
 * 機具的作業站位：站在機具的長邊外側、離邊緣約半個身體厚度。
 * 兩個長邊選可以站、而且比較靠近 target（各工作站機具的中心）的那一側；長邊都被擋住才考慮短邊。
 */
export function workSpot(item: LayoutItem, g: FloorGrid, body: BodySpec, target: Pt): Pt | null {
  const r = rectOf(item);
  const off = body.depthCm / 2 + 15;
  const mx = (r.x1 + r.x2) / 2;
  const my = (r.y1 + r.y2) / 2;
  const horiz: Pt[] = [{ x: mx, y: r.y2 + off }, { x: mx, y: r.y1 - off }];
  const vert: Pt[] = [{ x: r.x2 + off, y: my }, { x: r.x1 - off, y: my }];
  const wide = r.x2 - r.x1 >= r.y2 - r.y1;
  const byTarget = (a: Pt, b: Pt) => Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y);
  for (const group of wide ? [horiz, vert] : [vert, horiz]) {
    const ok = group.filter((p) => isFree(g, p)).sort(byTarget);
    if (ok.length) return ok[0];
  }
  return nearestFree(g, { x: mx, y: r.y2 + off });
}

/** a 到 b 直線可以走：不碰機具，也不穿過別人的站位（整條路的起點、終點附近除外）。 */
function lineFree(g: FloorGrid, a: Pt, b: Pt, ends: [Pt, Pt] = [a, b]) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.ceil(len / (g.cell / 2)));
  for (let i = 0; i <= n; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n };
    if (!isFree(g, p)) return false;
    const { cx, cy } = cellOf(g, p);
    if (g.soft[cy * g.cols + cx] && Math.hypot(p.x - ends[0].x, p.y - ends[0].y) > g.softR && Math.hypot(p.x - ends[1].x, p.y - ends[1].y) > g.softR) return false;
  }
  return true;
}

export interface WalkPath {
  points: Pt[];
  lengthCm: number;
  /** 找不到可走的路（被機具完全擋住）時，退回直線並標示 */
  blocked: boolean;
}

export function pathLength(points: Pt[]) {
  let s = 0;
  for (let i = 1; i < points.length; i++) s += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return s;
}

/** A*（8 方向、不切角）找路，再把路線拉直。 */
export function findPath(g: FloorGrid, from: Pt, to: Pt): WalkPath {
  if (Math.hypot(to.x - from.x, to.y - from.y) < 1) return { points: [from], lengthCm: 0, blocked: false };
  if (lineFree(g, from, to)) return { points: [from, to], lengthCm: Math.hypot(to.x - from.x, to.y - from.y), blocked: false };
  const s = cellOf(g, nearestFree(g, from) ?? from);
  const e = cellOf(g, nearestFree(g, to) ?? to);
  const N = g.cols * g.rows;
  const start = s.cy * g.cols + s.cx;
  const goal = e.cy * g.cols + e.cx;
  const gScore = new Float64Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const h = (i: number) => {
    const dx = Math.abs((i % g.cols) - e.cx);
    const dy = Math.abs(Math.floor(i / g.cols) - e.cy);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  // 簡單的二元堆積
  const heap: [number, number][] = [];
  const push = (f: number, i: number) => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  gScore[start] = 0;
  push(h(start), start);
  const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  let found = false;
  while (heap.length) {
    const [, i] = pop();
    if (closed[i]) continue;
    if (i === goal) {
      found = true;
      break;
    }
    closed[i] = 1;
    const cx = i % g.cols;
    const cy = (i - cx) / g.cols;
    for (const [dx, dy, cost] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) continue;
      const k = ny * g.cols + nx;
      if (g.blocked[k] || closed[k]) continue;
      if (dx && dy && (g.blocked[cy * g.cols + nx] || g.blocked[ny * g.cols + cx])) continue;
      const ng = gScore[i] + cost * (g.soft[k] ? 6 : 1);
      if (ng < gScore[k]) {
        gScore[k] = ng;
        came[k] = i;
        push(ng + h(k), k);
      }
    }
  }
  if (!found) return { points: [from, to], lengthCm: Math.hypot(to.x - from.x, to.y - from.y), blocked: true };
  const cells: Pt[] = [];
  for (let i = goal; i !== -1; i = came[i]) cells.push(centerOf(g, i % g.cols, Math.floor(i / g.cols)));
  cells.reverse();
  const raw = [from, ...cells, to];
  // 拉直：從目前點盡量直接連到最遠看得到的點
  const pts: Pt[] = [raw[0]];
  let k = 0;
  while (k < raw.length - 1) {
    let far = k + 1;
    for (let m = raw.length - 1; m > k + 1; m--) if (lineFree(g, raw[k], raw[m], [from, to])) {
      far = m;
      break;
    }
    pts.push(raw[far]);
    k = far;
  }
  return { points: pts, lengthCm: pathLength(pts), blocked: false };
}

/** 路徑快取：同一對位置只算一次。 */
export class PathFinder {
  private cache = new Map<string, WalkPath>();
  constructor(readonly grid: FloorGrid) {}
  get(a: Pt, b: Pt): WalkPath {
    const key = `${Math.round(a.x)},${Math.round(a.y)}>${Math.round(b.x)},${Math.round(b.y)}`;
    let p = this.cache.get(key);
    if (!p) {
      p = findPath(this.grid, a, b);
      this.cache.set(key, p);
    }
    return p;
  }
}

/** 沿路徑走到 frac（0～1）時的位置。 */
export function pointAlong(points: Pt[], frac: number): Pt {
  if (points.length === 1) return points[0];
  const total = pathLength(points);
  let target = Math.max(0, Math.min(1, frac)) * total;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (target <= seg || i === points.length - 1) {
      const f = seg ? Math.min(1, target / seg) : 1;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    target -= seg;
  }
  return points[points.length - 1];
}

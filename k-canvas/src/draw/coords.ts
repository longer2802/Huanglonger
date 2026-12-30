// 圖表座標 ↔ 螢幕座標
import type { Bar } from "../data/types";
import type { Anchor } from "./types";

export interface View {
  x0: number; // 邏輯索引 0 的 x
  bs: number; // 每根K棒寬度（px）
  p2y: (p: number) => number | null;
  y2p: (y: number) => number | null;
  w: number;
  h: number;
}

export class Mapper {
  dates: string[];
  private idx = new Map<string, number>();
  constructor(public bars: Bar[], public view: View) {
    this.dates = bars.map((b) => b.time);
    this.dates.forEach((d, i) => this.idx.set(d, i));
  }
  get last() {
    return this.dates.length - 1;
  }
  /** 日期 → 索引（不存在時找前一根；早於第一根時回傳 -1 再加上差距估算） */
  dateIdx(d: string): number {
    const hit = this.idx.get(d);
    if (hit != null) return hit;
    const ds = this.dates;
    if (!ds.length) return 0;
    if (d < ds[0]) return 0;
    let lo = 0, hi = ds.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (ds[m] <= d) lo = m;
      else hi = m - 1;
    }
    return lo;
  }
  anchorIdx(a: Anchor) {
    return this.dateIdx(a.d) + a.o;
  }
  /** 索引 → 錨點：資料範圍內以該K棒為基準；超出最後一根時以最後已知交易日＋未來序號 */
  idxAnchor(i: number, p: number): Anchor {
    const L = this.last;
    if (L < 0) return { d: "1970-01-01", o: i, p };
    if (i >= L) return { d: this.dates[L], o: i - L, p };
    if (i < 0) return { d: this.dates[0], o: i, p };
    const b = Math.floor(i);
    return { d: this.dates[b], o: i - b, p };
  }
  x(i: number) {
    return this.view.x0 + i * this.view.bs;
  }
  i(x: number) {
    return (x - this.view.x0) / this.view.bs;
  }
  toPx(a: Anchor): { x: number; y: number } | null {
    const y = this.view.p2y(a.p);
    if (y == null) return null;
    return { x: this.x(this.anchorIdx(a)), y };
  }
  fromPx(x: number, y: number): Anchor | null {
    const p = this.view.y2p(y);
    if (p == null) return null;
    return this.idxAnchor(this.i(x), p);
  }
  barAt(i: number): Bar | undefined {
    return this.bars[Math.round(i)];
  }
  /** 第 i 根（可在未來）的日期顯示文字 */
  dateLabel(i: number): string {
    const r = Math.round(i);
    if (r >= 0 && r <= this.last) return this.dates[r];
    if (r > this.last) return `${this.dates[this.last] ?? ""} +${r - this.last} 根`;
    return "";
  }
}

export type MagnetMode = "off" | "weak" | "strong";

/** 磁吸：吸附到最近一根K棒的開高低收 */
export function snap(m: Mapper, x: number, y: number, mode: MagnetMode): { x: number; y: number; snapped: boolean } {
  if (mode === "off") return { x, y, snapped: false };
  const i = Math.round(m.i(x));
  const b = m.bars[i];
  if (!b) return { x, y, snapped: false };
  let best = y, bd = Infinity;
  for (const p of [b.open, b.high, b.low, b.close]) {
    const py = m.view.p2y(p);
    if (py == null) continue;
    const d = Math.abs(py - y);
    if (d < bd) { bd = d; best = py; }
  }
  if (mode === "weak" && bd > 14) return { x, y, snapped: false };
  return { x: m.x(i), y: best, snapped: true };
}

/**
 * 影像座標（0～1）↔ 畫面像素座標。
 * 影片以 object-fit: cover 顯示時會裁掉一部分，所以不能直接乘上容器寬高。
 */
export interface Fit {
  scale: number
  ox: number
  oy: number
  vw: number
  vh: number
}

export function coverFit(vw: number, vh: number, cw: number, ch: number, mode: 'cover' | 'contain' = 'cover'): Fit {
  const s = mode === 'cover' ? Math.max(cw / vw, ch / vh) : Math.min(cw / vw, ch / vh)
  return { scale: s, ox: (cw - vw * s) / 2, oy: (ch - vh * s) / 2, vw, vh }
}

/** 影像比例座標 → 容器像素 */
export function toScreen(p: { x: number; y: number }, f: Fit) {
  return { x: f.ox + p.x * f.vw * f.scale, y: f.oy + p.y * f.vh * f.scale }
}

/** 容器像素 → 影像比例座標 */
export function toVideo(p: { x: number; y: number }, f: Fit) {
  return { x: (p.x - f.ox) / (f.vw * f.scale), y: (p.y - f.oy) / (f.vh * f.scale) }
}

/** 容器中實際看得到的影像範圍（比例座標），cover 時小於 0～1 */
export function visibleRect(f: Fit, cw: number, ch: number) {
  const a = toVideo({ x: 0, y: 0 }, f)
  const b = toVideo({ x: cw, y: ch }, f)
  return { x0: Math.max(0, a.x), y0: Math.max(0, a.y), x1: Math.min(1, b.x), y1: Math.min(1, b.y) }
}

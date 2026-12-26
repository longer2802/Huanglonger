import type { Easing } from './types'

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

const c1 = 1.70158
const c3 = c1 + 1

function bounceOut(x: number) {
  const n1 = 7.5625
  const d1 = 2.75
  if (x < 1 / d1) return n1 * x * x
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375
  return n1 * (x -= 2.625 / d1) * x + 0.984375
}

export const EASINGS: Record<Easing, (t: number) => number> = {
  linear: (t) => t,
  easeIn: (t) => t * t * t,
  easeOut: (t) => 1 - Math.pow(1 - t, 3),
  easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  backOut: (t) => 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2),
  backIn: (t) => c3 * t * t * t - c1 * t * t,
  elasticOut: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
  bounceOut,
  expoOut: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  circOut: (t) => Math.sqrt(1 - Math.pow(t - 1, 2)),
}

export const ease = (name: Easing | undefined, t: number) => (EASINGS[name ?? 'easeOut'] ?? EASINGS.easeOut)(clamp(t))

export const EASING_LABELS: Record<Easing, string> = {
  linear: '等速',
  easeIn: '漸快',
  easeOut: '漸慢',
  easeInOut: '慢快慢',
  backOut: '回彈',
  backIn: '蓄力',
  elasticOut: '彈性',
  bounceOut: '落地彈跳',
  expoOut: '急停',
  circOut: '圓滑',
}

/** 固定種子的亂數：同一個 seed 每次得到同樣結果，預覽與匯出一致 */
export function rand(seed: number, i = 0): number {
  let t = (seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0
  t = (t + 0x6d2b79f5) >>> 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const deg = (d: number) => (d * Math.PI) / 180

/** 解析 #rgb / #rrggbb / rgba() 成 [r,g,b,a] */
export function parseColor(c: string): [number, number, number, number] {
  if (c.startsWith('#')) {
    let h = c.slice(1)
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join('')
    const n = parseInt(h.slice(0, 6), 16)
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a]
  }
  const m = c.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
    return [p[0] || 0, p[1] || 0, p[2] || 0, p[3] ?? 1]
  }
  return [0, 0, 0, 1]
}

export function rgba(c: string, alpha: number): string {
  const [r, g, b, a] = parseColor(c)
  return `rgba(${r},${g},${b},${+(a * alpha).toFixed(3)})`
}

/** 變暗／變亮（立體厚度的側面陰影用） */
export function shade(c: string, amt: number): string {
  const [r, g, b, a] = parseColor(c)
  const f = (v: number) => Math.round(clamp(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt, 0, 255))
  return `rgba(${f(r)},${f(g)},${f(b)},${a})`
}

export const hsl = (h: number, s: number, l: number) => `hsl(${((h % 360) + 360) % 360} ${s}% ${l}%)`

export const uid = () => Math.random().toString(36).slice(2, 10)

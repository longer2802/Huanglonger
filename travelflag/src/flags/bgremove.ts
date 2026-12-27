/**
 * 圖片去背（完全在裝置上執行，不上傳、不需網路、不花費）。
 *
 * 做法：從「背景點」開始做區域填滿（flood fill），把和背景顏色相近、而且和背景連在一起的像素變透明。
 * - 自動：以圖片四邊最常見的顏色當背景（適合純色或接近純色背景的插圖、貼圖、Logo、商品照）。
 * - 點選：使用者在圖片上點要去掉的顏色；可以點很多次（例如背景有兩種顏色）。
 * 不是 AI 摳圖：背景很雜的照片（例如風景前的人）效果有限。
 */
export interface Pixels {
  data: Uint8ClampedArray
  width: number
  height: number
}

export type Seed = [x: number, y: number]

export interface CutOptions {
  /** 'edges' = 自動找四邊背景色；或使用者點的座標 */
  seeds: 'edges' | Seed[]
  /** 容許度 0–100（越大去掉越多相近顏色） */
  tolerance: number
  /** 邊緣柔化：交界處半透明，避免鋸齒與殘留色邊 */
  feather?: boolean
}

/** 容許度 0–100 → RGB 距離門檻 */
export const toThreshold = (t: number) => 8 + Math.max(0, Math.min(100, t)) * 1.6

const dist = (d: Uint8ClampedArray, i: number, c: readonly number[]) => {
  const r = d[i] - c[0], g = d[i + 1] - c[1], b = d[i + 2] - c[2]
  return Math.sqrt(r * r + g * g + b * b)
}

/** 四邊最常見的顏色（量化後取佔邊緣 ≥ 12% 的前 3 名；本來就透明的邊不算） */
export function borderColors(p: Pixels): number[][] {
  const { data, width: w, height: h } = p
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>()
  let total = 0
  const add = (x: number, y: number) => {
    const i = (y * w + x) * 4
    if (data[i + 3] < 128) return
    const k = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4)
    const e = counts.get(k) ?? { n: 0, r: 0, g: 0, b: 0 }
    e.n++
    e.r += data[i]
    e.g += data[i + 1]
    e.b += data[i + 2]
    counts.set(k, e)
    total++
  }
  for (let x = 0; x < w; x++) {
    add(x, 0)
    add(x, h - 1)
  }
  for (let y = 1; y < h - 1; y++) {
    add(0, y)
    add(w - 1, y)
  }
  if (!total) return []
  return [...counts.values()]
    .sort((a, b) => b.n - a.n)
    .filter((e, i) => i === 0 || e.n / total >= 0.12)
    .slice(0, 3)
    .map((e) => [e.r / e.n, e.g / e.n, e.b / e.n])
}

/**
 * 去背：直接修改 p.data 的透明度，回傳去掉的像素數。
 * 只會把「和起點連在一起」的相近顏色變透明，主體裡面同色的部分（例如白色的熊）不會被挖掉。
 */
export function cutBackground(p: Pixels, o: CutOptions): number {
  const { data, width: w, height: h } = p
  const thr = toThreshold(o.tolerance)
  const n = w * h
  const removed = new Uint8Array(n)
  const queue = new Int32Array(n)
  let qh = 0, qt = 0
  let refs: number[][]
  const starts: number[] = []
  if (o.seeds === 'edges') {
    refs = borderColors(p)
    if (!refs.length) return 0
    for (let x = 0; x < w; x++) starts.push(x, (h - 1) * w + x)
    for (let y = 1; y < h - 1; y++) starts.push(y * w, y * w + w - 1)
  } else {
    refs = []
    for (const [sx, sy] of o.seeds) {
      const x = Math.round(sx), y = Math.round(sy)
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      const i = (y * w + x) * 4
      refs.push([data[i], data[i + 1], data[i + 2]])
      starts.push(y * w + x)
    }
    if (!refs.length) return 0
  }
  const near = (pi: number) => {
    const i = pi * 4
    if (data[i + 3] === 0) return true // 本來就透明
    for (const c of refs) if (dist(data, i, c) <= thr) return true
    return false
  }
  const push = (q: number) => {
    removed[q] = 1
    queue[qt++] = q
  }
  for (const s of starts) if (!removed[s] && near(s)) push(s)
  while (qh < qt) {
    const pi = queue[qh++]
    const x = pi % w
    const nb = [x > 0 ? pi - 1 : -1, x < w - 1 ? pi + 1 : -1, pi - w, pi + w]
    for (const q of nb) if (q >= 0 && q < n && !removed[q] && near(q)) push(q)
  }
  let count = 0
  for (let pi = 0; pi < n; pi++)
    if (removed[pi]) {
      data[pi * 4 + 3] = 0
      count++
    }
  if (o.feather) {
    // 和透明區相鄰、顏色介於門檻與 1.8 倍門檻之間的像素 → 依距離半透明
    for (let pi = 0; pi < n; pi++) {
      if (removed[pi]) continue
      const x = pi % w
      const touch = (x > 0 && removed[pi - 1]) || (x < w - 1 && removed[pi + 1]) || (pi >= w && removed[pi - w]) || (pi + w < n && removed[pi + w])
      if (!touch) continue
      const i = pi * 4
      let d = Infinity
      for (const c of refs) d = Math.min(d, dist(data, i, c))
      const a = Math.max(0, Math.min(1, (d - thr) / (thr * 0.8)))
      data[i + 3] = Math.round(data[i + 3] * (0.35 + 0.65 * a))
    }
  }
  return count
}

/** 透明邊界：回傳有內容的最小矩形（全部透明時回 null），裁掉多餘空白讓圖層大小貼合主體 */
export function opaqueBounds(p: Pixels, minAlpha = 8): { x: number; y: number; w: number; h: number } | null {
  const { data, width: w, height: h } = p
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] >= minAlpha) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

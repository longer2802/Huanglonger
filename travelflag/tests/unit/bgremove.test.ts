import { describe, expect, it } from 'vitest'
import { borderColors, cutBackground, opaqueBounds, type Pixels } from '../../src/flags/bgremove'

/** 測試圖：w×h，背景色 bg，中間方塊 fg；可在方塊內再放一個和背景同色的小點 */
function img(w: number, h: number, bg: number[], fg: number[], box: [number, number, number, number], hole?: [number, number]): Pixels {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inBox = x >= box[0] && x < box[2] && y >= box[1] && y < box[3]
      const c = hole && x === hole[0] && y === hole[1] ? bg : inBox ? fg : bg
      data.set([c[0], c[1], c[2], 255], (y * w + x) * 4)
    }
  return { data, width: w, height: h }
}
const alpha = (p: Pixels, x: number, y: number) => p.data[(y * p.width + x) * 4 + 3]

describe('圖片去背（在裝置上處理）', () => {
  it('自動：四邊的背景色變透明，主體保留', () => {
    const p = img(20, 20, [60, 160, 90], [240, 140, 40], [5, 5, 15, 15])
    expect(borderColors(p)[0].map(Math.round)).toEqual([60, 160, 90])
    const n = cutBackground(p, { seeds: 'edges', tolerance: 30 })
    expect(n).toBe(400 - 100)
    expect(alpha(p, 0, 0)).toBe(0)
    expect(alpha(p, 10, 10)).toBe(255)
    expect(opaqueBounds(p)).toEqual({ x: 5, y: 5, w: 10, h: 10 })
  })
  it('主體裡面和背景同色、但沒有相連的部分不會被挖掉', () => {
    const p = img(20, 20, [255, 255, 255], [200, 30, 30], [5, 5, 15, 15], [10, 10])
    cutBackground(p, { seeds: 'edges', tolerance: 30 })
    expect(alpha(p, 10, 10)).toBe(255)
  })
  it('容許度：接近的背景色（輕微雜訊）也能去掉，差很多的主體不會', () => {
    const p = img(20, 20, [250, 250, 250], [30, 30, 30], [5, 5, 15, 15])
    p.data.set([238, 244, 236, 255], (2 * 20 + 2) * 4) // 背景雜點
    cutBackground(p, { seeds: 'edges', tolerance: 10 })
    expect(alpha(p, 2, 2)).toBe(0)
    expect(alpha(p, 7, 7)).toBe(255)
  })
  it('點選：只去掉點到的顏色區域', () => {
    const p = img(20, 20, [60, 160, 90], [240, 140, 40], [5, 5, 15, 15])
    cutBackground(p, { seeds: [[10, 10]], tolerance: 20 })
    expect(alpha(p, 10, 10)).toBe(0)
    expect(alpha(p, 0, 0)).toBe(255)
    expect(cutBackground(p, { seeds: [[99, 99]], tolerance: 20 })).toBe(0)
  })
  it('邊緣柔化：交界處的過渡色變半透明', () => {
    const p = img(20, 20, [255, 255, 255], [0, 0, 0], [5, 5, 15, 15])
    for (let y = 5; y < 15; y++) p.data.set([225, 225, 225, 255], (y * 20 + 5) * 4) // 主體左邊一排淺灰（過渡色）
    cutBackground(p, { seeds: 'edges', tolerance: 20, feather: true })
    const a = alpha(p, 5, 10)
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(255)
    expect(alpha(p, 10, 10)).toBe(255)
  })
  it('全部透明時 opaqueBounds 回 null', () => {
    const p = img(4, 4, [1, 2, 3], [1, 2, 3], [0, 0, 0, 0])
    cutBackground(p, { seeds: 'edges', tolerance: 10 })
    expect(opaqueBounds(p)).toBeNull()
  })
})

describe('手繪：裁成正方形並算出在旗面的位置', () => {
  it('位置與大小對應畫的地方', async () => {
    const { placeDrawing } = await import('../../src/components/DrawSheet')
    const w = 300, h = 200
    const data = new Uint8ClampedArray(w * h * 4)
    for (let y = 40; y < 60; y++) for (let x = 100; x < 200; x++) data[(y * w + x) * 4 + 3] = 255 // 橫線 100×20
    const p = placeDrawing({ data, width: w, height: h })!
    expect(p.x).toBeCloseTo(0.5, 2)
    expect(p.y).toBeCloseTo(0.25, 2)
    expect(p.side).toBe(104)
    expect(p.size).toBeCloseTo(104 / 200, 3)
    expect(placeDrawing({ data: new Uint8ClampedArray(16), width: 2, height: 2 })).toBeNull()
  })
})

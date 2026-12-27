import { describe, expect, it } from 'vitest'
import { effectiveRadius, emptyArrival, step } from '../../src/services/arrival'
import type { Attraction } from '../../src/lib/types'

const spot = (id: string, lat: number, lon: number, score = 10, radius?: number): Attraction => ({
  id, title: id, titles: {}, lat, lon, kinds: ['landmark'], score, sitelinkCount: 1, radius, source: { lang: 'zh', pageid: 1, url: '' },
})
const A = spot('A', 25.0, 121.0, 50)
const B = spot('B', 25.0005, 121.0005, 80) // 約 70 公尺外
const o = { radius: 200, cooldownMs: 30 * 60000 }
const at = (lat: number, lon: number, t: number, accuracy = 15) => ({ lat, lon, accuracy, at: t })
// 緯度 0.001 度約 111 公尺
const north = (m: number) => 25.0 + m / 111195

describe('抵達偵測', () => {
  it('進入範圍才跳出，候選依分數排序', () => {
    const r = step(emptyArrival(), at(25.0, 121.0, 0), [A, B], o)
    expect(r.arrived.map((x) => x.id)).toEqual(['B', 'A'])
  })
  it('範圍外不觸發', () => {
    const r = step(emptyArrival(), at(north(400), 121.0, 0), [A], o)
    expect(r.arrived).toHaveLength(0)
  })
  it('遲滯：在邊界來回移動不會重複觸發', () => {
    let s = emptyArrival()
    s = step(s, at(north(190), 121, 0), [A], o).state // 進入
    const out1 = step(s, at(north(230), 121, 60000), [A], o) // 230m < 280m（1.4 倍）仍視為在範圍內
    expect(out1.state.inside.A).toBe(true)
    const back = step(out1.state, at(north(190), 121, 120000), [A], o)
    expect(back.arrived).toHaveLength(0)
  })
  it('冷卻 30 分鐘：離開再回來，30 分鐘內不再跳出；之後才會', () => {
    let s = step(emptyArrival(), at(25, 121, 0), [A], o).state
    s = step(s, at(north(1000), 121, 60000), [A], o).state // 離開
    expect(s.inside.A).toBeUndefined()
    expect(step(s, at(25, 121, 10 * 60000), [A], o).arrived).toHaveLength(0)
    s = step(s, at(north(1000), 121, 20 * 60000), [A], o).state
    expect(step(s, at(25, 121, 31 * 60000), [A], o).arrived.map((x) => x.id)).toEqual(['A'])
  })
  it('定位精準度不足時不判定', () => {
    const r = step(emptyArrival(), at(25, 121, 0, 500), [A], o)
    expect(r.lowAccuracy).toBe(true)
    expect(r.arrived).toHaveLength(0)
  })
  it('大型景點的有效範圍較大，但有上限', () => {
    expect(effectiveRadius(spot('park', 0, 0, 1, 500), 200)).toBe(500)
    expect(effectiveRadius(spot('mt', 0, 0, 1, 1500), 200)).toBe(500) // 上限 2.5 倍
    expect(effectiveRadius(spot('small', 0, 0, 1, 150), 1000)).toBe(1000)
  })
})

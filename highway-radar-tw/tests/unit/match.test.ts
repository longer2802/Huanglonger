import { describe, expect, it } from 'vitest'
import type { Graph } from '@/lib/graph/router'
import { matchSections } from '@/server/tdx'

/** 一條大彎道（半徑約 1.1 公里的半圓），兩端點連線的中點離道路約 1 公里 */
const arc = Array.from({ length: 21 }, (_, i) => {
  const t = (Math.PI * i) / 20
  return [121.7 + 0.01 * Math.cos(t), 24.85 + 0.01 * Math.sin(t)] as [number, number]
})
const fake = (pts: [number, number][]) =>
  ({
    m: 1,
    g: { edges: { cls: [0], g0: [0], g1: [pts.length], ref: [0], len: [3000] }, coords: pts.flat(), refs: ['國道5號'] },
  }) as unknown as Graph
const wkt = (pts: [number, number][]) => `LINESTRING(${pts.map((p) => p.join(' ')).join(',')})`

describe('TDX 路段對應', () => {
  it('彎道：沿實際形狀取樣，能對應到同方向路段', () => {
    const m = matchSections(fake(arc), [{ SectionID: 'S1', Geometry: wkt(arc) }])
    expect(m.get(0)).toBe('S1')
  })
  it('反方向的路段不會被對應', () => {
    const m = matchSections(fake(arc), [{ SectionID: 'N1', Geometry: wkt([...arc].reverse()) }])
    expect(m.has(0)).toBe(false)
  })
  it('同方向但相距超過 80 公尺的平行道路不會被對應', () => {
    // 同一個圓心、半徑大 0.002 度（約 200 公尺外）的平行彎道
    const far = arc.map(([x, y]) => [121.7 + (x - 121.7) * 1.2, 24.85 + (y - 24.85) * 1.2] as [number, number])
    const m = matchSections(fake(arc), [{ SectionID: 'X', Geometry: wkt(far) }])
    expect(m.has(0)).toBe(false)
  })
})

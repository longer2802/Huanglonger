import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildGraph, candidates, edgeSeconds, evaluate, limitSpeed, nearby, search, type SpeedProvider } from '@/lib/graph/router'
import type { GraphFile } from '@/lib/graph/format'
import { roughSeconds } from '@/server/access'

// 真實 OSM 路網（GitHub Actions 由 Geofabrik 台灣圖資預處理）
const G = buildGraph(JSON.parse(readFileSync('data/graph.json', 'utf8')) as GraphFile)
const P = {
  jiuru: [120.4877, 22.7397],
  cityHall: [121.5637, 25.0375],
  zuoying: [120.3075, 22.6871],
  xitun: [120.6429, 24.1647],
  taipei: [121.517, 25.0478],
  taichung: [120.6864, 24.1372],
  kaohsiung: [120.3025, 22.6394],
  hsinchu: [120.9714, 24.8016],
  tainan: [120.2133, 22.9908],
  yilan: [121.7536, 24.757],
} as Record<string, [number, number]>
const depart = Date.parse('2026-12-30T08:00:00+08:00')
const base = (o: [number, number], d: [number, number], speed: SpeedProvider = limitSpeed(G)) => ({
  sources: nearby(G, G.entries, o).map((x) => ({ node: x.node, accessS: roughSeconds(x.m) })),
  targets: nearby(G, G.exits, d).map((x) => ({ node: x.node, egressS: roughSeconds(x.m) })),
  departAt: depart,
  speed,
})
/** 路線必須是連續的有向邊：每一段的終點就是下一段的起點（不跳過聯絡道路、不憑空連線） */
const contiguous = (edges: number[]) => edges.every((ed, i) => i === 0 || G.g.edges.from[ed] === G.g.edges.to[edges[i - 1]])

describe('有向路網', () => {
  it('路網涵蓋國1、國3、國2、國3甲、國4、國5、國6、國8、國10 與東西向快速公路', () => {
    for (const r of ['國道1號', '國道3號', '國道2號', '國道3甲號', '國道4號', '國道5號', '國道6號', '國道8號', '國道10號', '台61線', '台66線', '台68線', '台74線', '台76線', '台78線', '台82線', '台84線', '台86線', '台88線']) expect(G.g.refs).toContain(r)
    expect(G.entries.length).toBeGreaterThan(500)
    expect(G.exits.length).toBeGreaterThan(500)
  })
})

describe('驗收案例：屏東九如 → 台北市政府', () => {
  const cs = candidates(G, base(P.jiuru, P.cityHall))
  it('比較國1為主、國3為主與跨國道轉換方案', () => {
    const labels = cs.map((c) => c.ev.roads.join('>'))
    expect(cs.length).toBeGreaterThanOrEqual(3)
    expect(labels.some((l) => l.includes('國道3號') && !l.includes('國道1號'))).toBe(true) // 國3 為主
    expect(labels.some((l) => l.includes('國道1號') && l.includes('國道3號'))).toBe(true) // 跨國道轉換
    expect(cs.some((c) => c.ev.transfers.some((t) => /系統交流道/.test(t.at)))).toBe(true) // 轉換點是系統交流道
  })
  it('每條路線都是連續的有向邊，距離合理（330～420 公里）', () => {
    for (const c of cs) {
      expect(contiguous(c.path.edges)).toBe(true)
      expect(c.ev.lengthM / 1000).toBeGreaterThan(330)
      expect(c.ev.lengthM / 1000).toBeLessThan(420)
    }
  })
  it('依序推進每一段的進入時間（下一段進入 = 上一段離開）', () => {
    const s = cs[0].ev.segments
    for (let i = 1; i < s.length; i++) expect(s[i].enterAt).toBeCloseTo(s[i - 1].exitAt, 5)
    expect(s[0].enterAt).toBe(depart + cs[0].path.accessS * 1000)
  })
})

describe('其他實測案例都能找到路線', () => {
  for (const [name, o, d, min, max] of [
    ['高雄左營 → 台中西屯', 'zuoying', 'xitun', 160, 260],
    ['台北 → 屏東九如', 'taipei', 'jiuru', 330, 430],
    ['台中 → 高雄', 'taichung', 'kaohsiung', 160, 260],
    ['新竹 → 台南', 'hsinchu', 'tainan', 200, 300],
    ['台北 → 宜蘭', 'taipei', 'yilan', 35, 80],
  ] as const)
    it(name, () => {
      const cs = candidates(G, base(P[o], P[d]))
      expect(cs.length).toBeGreaterThanOrEqual(1)
      for (const c of cs) expect(contiguous(c.path.edges)).toBe(true)
      expect(cs[0].ev.lengthM / 1000).toBeGreaterThan(min)
      expect(cs[0].ev.lengthM / 1000).toBeLessThan(max)
    })
  it('台北 → 宜蘭走國5（雪山隧道）', () => {
    const cs = candidates(G, base(P.taipei, P.yilan))
    expect(cs[0].ev.roads).toContain('國道5號')
  })
})

describe('封閉路段、時間相依與異常車速', () => {
  it('車速 null／0／負值／NaN 視為無法通行；極低車速以 3 km/h 計', () => {
    expect(edgeSeconds(1000, null)).toBe(Infinity)
    expect(edgeSeconds(1000, 0)).toBe(Infinity)
    expect(edgeSeconds(1000, -99)).toBe(Infinity)
    expect(edgeSeconds(1000, Number.NaN)).toBe(Infinity)
    expect(edgeSeconds(1000, 0.5)).toBeCloseTo(1200)
    expect(edgeSeconds(1000, 100)).toBeCloseTo(36)
  })
  it('國道3號全線封閉時，不會推薦國3', () => {
    const r3 = G.g.refs.indexOf('國道3號')
    const closed: SpeedProvider = (ed) => (G.g.edges.ref[ed] === r3 ? { kmh: null, source: 'closed' } : { kmh: G.g.edges.kmh[ed], source: 'limit' })
    const cs = candidates(G, base(P.jiuru, P.cityHall, closed))
    expect(cs.length).toBeGreaterThan(0)
    for (const c of cs) expect(c.path.edges.every((ed) => G.g.edges.ref[ed] !== r3)).toBe(true)
  })
  it('時間相依：抵達時間越晚車速越慢的模型，後段旅行時間跟著變長', () => {
    const slowLater: SpeedProvider = (ed, t) => ({ kmh: t > depart + 3600_000 ? 40 : G.g.edges.kmh[ed], source: 'live' })
    const p = search(G, base(P.jiuru, P.cityHall))!
    const fast = evaluate(G, p, depart, limitSpeed(G))
    const slow = evaluate(G, p, depart, slowLater)
    expect(slow.arriveAt).toBeGreaterThan(fast.arriveAt + 60 * 60_000)
    // 前 1 小時內進入的路段不受影響
    expect(slow.segments[0].seconds).toBeCloseTo(fast.segments[0].seconds, 3)
  })
  it('國道轉換方向不合法：反向的邊不會出現在路線中（只走有向邊）', () => {
    const p = search(G, base(P.taipei, P.kaohsiung))!
    const edgeSet = new Set(p.edges)
    // 路線上每一條邊的起訖，必須和路網中該邊的方向一致（逐邊檢查連續性已涵蓋，這裡再確認沒有「同一段路來回」）
    const pairs = new Set(p.edges.map((ed) => `${G.g.edges.from[ed]}>${G.g.edges.to[ed]}`))
    for (const ed of edgeSet) expect(pairs.has(`${G.g.edges.to[ed]}>${G.g.edges.from[ed]}`)).toBe(false)
  })
})

describe('出入口只在真正的匝道或道路盡頭', () => {
  it('主線中間的點（一進一出、前後是不同鄰點）不算入口或出口，不會憑空上下國道', () => {
    const e = G.g.edges
    const interior = (v: number) => {
      if (G.indeg[v] !== 1 || G.outStart[v + 1] - G.outStart[v] !== 1) return false
      let from = -1
      for (let ed = 0; ed < G.m && from < 0; ed++) if (e.to[ed] === v) from = e.from[ed]
      return from !== e.to[G.outEdges[G.outStart[v]]]
    }
    const sample = (list: number[]) => list.filter((_, i) => i % 7 === 0)
    expect(sample(G.entries).filter(interior)).toEqual([])
    expect(sample(G.exits).filter(interior)).toEqual([])
    expect(G.entries.length).toBeLessThan(G.n / 4)
  })
})

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { activeAt, blocks, dailyWindows, fromClosureRss, fromPressRelease, junctionName, roadName, type Control } from '@/lib/controls'
import type { RssItem } from '@/lib/news'
import { buildGraph, candidates, limitSpeed, nearby } from '@/lib/graph/router'
import type { GraphFile } from '@/lib/graph/format'
import { roughSeconds } from '@/server/access'
import { controlEdges, controlsOnPath, edgeControls, withControls } from '@/server/controls'
import { snapOnRoad } from '@/server/plan'

const G = buildGraph(JSON.parse(readFileSync('data/graph.json', 'utf8')) as GraphFile)
const T = (s: string) => Date.parse(s + '+08:00')

// 高公局 RSS 原文格式（節錄自 2026-12-30 的實際資料）
const closure = (title: string, desc: string, rid = '1'): RssItem => ({ title, description: desc, link: `https://www.freeway.gov.tw/Road.aspx?RID=${rid}`, pubDate: 'Mon, 28 Dec 2026 16:00:00 GMT' })
const RSS3 = [
  closure('國道一號北向交流道：台北交流道。車道封閉數：匝道封閉-封閉時間[2027/01/04(一)～2027/01/08(五)每日22:00~06:00]', '說明：國1臺北交流道士林往台北市區方向北入匝道 工程名稱及施工內容：護欄', '2712'),
  closure('國道三號南向主線：從中和交流道到土城交流道。車道封閉數：全線封閉-封閉時間[2026/12/07(一)～2026/12/31(四)每日23:00~06:00]', '說明：國3中和至土城間南向主線', '2700'),
  closure('國道一號北向交流道：高科交流道。車道封閉數：匝道封閉-封閉時間[2026/12/30(三)～2026/12/31(四)連續22:00~06:00]', '說明：封閉國道1號高科交流道北出匝道及高科聯絡道北入匝道。', '2710'),
  closure('國道一號南向主線：林口交流道。車道封閉數：1車道封閉-封閉時間[2026/11/01(日)～2027/10/30(六)連續00:00~23:30]', '說明：國1林口B南出匝道至林口A南入匝道間外側爬坡道', '2600'),
]
const PRESS: RssItem = {
  title: '115年行憲紀念日連續假期高速公路交通疏導新聞稿115年12月27日8時',
  description: '目前全國道路況皆大致正常，今日相關疏導措施包括：12-21時封閉國1虎尾、埔鹽系統北向入口；13-18時國5蘇澳、羅東、宜蘭及頭城之北向入口高乘載管制；單一費率、開放路肩、匝道儀控…等(如附圖1)。',
  link: 'https://www.freeway.gov.tw/Publish.aspx?cnid=1&p=1',
  pubDate: 'Sat, 26 Dec 2026 23:00:00 GMT',
}

describe('交通管制解析', () => {
  it('道路與交流道名稱', () => {
    expect(roadName('國道一號')).toBe('國道1號')
    expect(roadName('國道三甲')).toBe('國道3甲號')
    expect(roadName('國5')).toBe('國道5號')
    expect(roadName('國道十號')).toBe('國道10號')
    expect(junctionName('埔鹽系統')).toBe('埔鹽系統交流道')
    expect(junctionName('臺北交流道')).toBe('台北交流道')
  })
  it('每日夜間時段跨午夜；連續時段是一整段', () => {
    const w = dailyWindows(2027, 1, 4, 2027, 1, 8, [22, 0], [6, 0], false, T('2027-01-01T00:00:00'))
    expect(w).toHaveLength(5)
    expect(w[0]).toEqual([T('2027-01-04T22:00:00'), T('2027-01-05T06:00:00')])
    const c = dailyWindows(2026, 12, 30, 2026, 12, 31, [22, 0], [6, 0], true, T('2026-12-30T12:00:00'))
    expect(c).toEqual([[T('2026-12-30T22:00:00'), T('2026-12-31T06:00:00')]])
  })
  it('施工封閉 RSS：匝道、主線全線、車道封閉分開；說明欄決定入口或出口', () => {
    const cs = fromClosureRss(RSS3, T('2026-12-30T12:00:00'))
    const [taipei, zhonghe, gaoke, linkou] = cs
    expect(taipei).toMatchObject({ kind: 'ramp', road: '國道1號', dir: 'N', junctions: ['台北交流道'], io: ['entry'] })
    expect(zhonghe).toMatchObject({ kind: 'mainline', road: '國道3號', dir: 'S', junctions: ['中和交流道', '土城交流道'] })
    expect(gaoke.io).toEqual(['entry', 'exit'])
    expect(linkou.kind).toBe('lanes')
    expect(blocks(linkou, false)).toBe(false)
    expect(activeAt(zhonghe, T('2026-12-30T23:30:00'))).toBe(true)
    expect(activeAt(zhonghe, T('2026-12-30T12:00:00'))).toBe(false)
  })
  it('結束的管制不列出', () => {
    expect(fromClosureRss(RSS3, T('2027-02-01T00:00:00')).map((c) => c.junctions[0])).toEqual(['林口交流道'])
  })
  it('疏導新聞稿：封閉入口與高乘載管制、時段為當天', () => {
    const cs = fromPressRelease(PRESS, T('2026-12-27T09:00:00'))
    expect(cs).toHaveLength(2)
    expect(cs[0]).toMatchObject({ kind: 'ramp', road: '國道1號', dir: 'N', junctions: ['虎尾交流道', '埔鹽系統交流道'], io: ['entry'], windows: [[T('2026-12-27T12:00:00'), T('2026-12-27T21:00:00')]] })
    expect(cs[1]).toMatchObject({ kind: 'hov', road: '國道5號', junctions: ['蘇澳交流道', '羅東交流道', '宜蘭交流道', '頭城交流道'] })
    expect(blocks(cs[1], false)).toBe(true)
    expect(blocks(cs[1], true)).toBe(false)
    // 三天以前的新聞稿不採用
    expect(fromPressRelease(PRESS, T('2027-01-02T09:00:00'))).toEqual([])
  })
})

const plan = (o: [number, number], d: [number, number], at: number, list: Control[]) => {
  const banned = edgeControls(G, list)
  const speed = withControls(limitSpeed(G), banned)
  const cs = candidates(G, {
    sources: nearby(G, G.entries, o).map((x) => ({ node: x.node, accessS: roughSeconds(x.m) })),
    targets: nearby(G, G.exits, d).map((x) => ({ node: x.node, egressS: roughSeconds(x.m) })),
    departAt: at,
    speed,
  })
  return { cs, banned }
}

describe('交通管制對應到路網並避開', () => {
  it('匝道封閉只擋該交流道、該方向的匝道（國1 台北北向入口，不誤擋三重、圓山）', () => {
    const [taipei] = fromClosureRss(RSS3, T('2027-01-01T00:00:00'))
    const eds = controlEdges(G, taipei)
    expect(eds.length).toBeGreaterThan(0)
    for (const ed of eds) {
      const [lon, lat] = G.g.nodes[G.g.edges.to[ed]]
      expect(lon).toBeGreaterThan(121.505)
      expect(lon).toBeLessThan(121.525)
      expect(lat).toBeGreaterThan(25.06)
    }
  })
  it('國3 中和→土城南向夜間全線封閉：23:30 出發的路線不經過封閉段，白天照常可走', () => {
    const zhonghe = fromClosureRss(RSS3, T('2026-12-30T12:00:00'))[1]
    const o: [number, number] = [121.5, 25.0] // 新北中和一帶往南
    const d: [number, number] = [121.30, 24.95] // 桃園
    const night = plan(o, d, T('2026-12-30T23:30:00'), [zhonghe])
    expect(night.cs.length).toBeGreaterThan(0)
    for (const c of night.cs) expect(controlsOnPath(G, c.path, T('2026-12-30T23:30:00'), limitSpeed(G), night.banned)).toEqual([])
    const eds = new Set(controlEdges(G, zhonghe))
    expect(night.cs.every((c) => !c.path.edges.some((e) => eds.has(e)))).toBe(true)
  })
  it('國5 北向入口高乘載：未滿 3 人時從宜蘭出發不能用這些入口；3 人以上可以', () => {
    const [, hov] = fromPressRelease(PRESS, T('2026-12-27T09:00:00'))
    const yilan: [number, number] = [121.7536, 24.757]
    const taipei: [number, number] = [121.517, 25.0478]
    const at = T('2026-12-27T14:00:00')
    const eds = new Set(controlEdges(G, hov))
    expect(eds.size).toBe(4)
    const solo = plan(yilan, taipei, at, [hov])
    expect(solo.cs.length).toBeGreaterThan(0)
    expect(solo.cs.every((c) => !c.path.edges.some((e) => eds.has(e)))).toBe(true)
    const group = plan(yilan, taipei, at, [])
    expect(group.cs[0].path.edges.some((e) => eds.has(e))).toBe(true)
    // 管制時段以外（19 時）不影響
    const late = plan(yilan, taipei, T('2026-12-27T19:00:00'), [hov])
    expect(late.cs[0].path.edges.some((e) => eds.has(e))).toBe(true)
  })
})

describe('開車中從主線接續規劃', () => {
  it('在國1 主線上、往北行駛：接到同方向的國1，不會要你先下交流道', () => {
    // 國1 台中段（約 251K 附近）北向
    const e = G.g.edges
    const r1 = G.g.refs.indexOf('國道1號')
    let ed = -1
    for (let i = 0; i < G.m; i++) {
      const f = G.g.nodes[e.from[i]]
      if (e.ref[i] === r1 && e.cls[i] === 0 && e.len[i] > 500 && Math.abs(f[1] - 24.2) < 0.01) {
        const t = G.g.nodes[e.to[i]]
        if (t[1] > f[1]) {
          ed = i
          break
        }
      }
    }
    expect(ed).toBeGreaterThan(-1)
    // 取這條邊幾何的中間一點與該處的實際行進方向
    const c = G.g.coords
    const i = e.g0[ed] // 這條邊的第一小段（g1 不含）
    const p: [number, number] = [c[i * 2], c[i * 2 + 1]]
    const q: [number, number] = [c[i * 2 + 2], c[i * 2 + 3]]
    const r = Math.PI / 180
    const hd = (Math.atan2(Math.sin((q[0] - p[0]) * r) * Math.cos(q[1] * r), Math.cos(p[1] * r) * Math.sin(q[1] * r) - Math.sin(p[1] * r) * Math.cos(q[1] * r) * Math.cos((q[0] - p[0]) * r)) / r + 360) % 360
    const s = snapOnRoad(G, p, hd)
    expect(s?.road).toBe('國道1號')
    expect(s!.accessS).toBeLessThan(600)
    // 接續點在前方（北向車道），不是對向
    expect(G.g.nodes[s!.node][1]).toBeGreaterThanOrEqual(p[1] - 0.0005)
    // 方向完全相反時不會接到這條北向車道
    const back = snapOnRoad(G, p, (hd + 180) % 360)
    if (back) expect(back.node).not.toBe(s!.node)
  })
})

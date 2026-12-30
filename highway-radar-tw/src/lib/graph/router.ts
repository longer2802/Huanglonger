/**
 * 國道先知路線引擎：時間相依 Dijkstra（A* 下界）＋多走廊候選路線
 *
 * - 只沿「有向邊」行駛：不會逆向、不會跨越分隔島、不會不存在的迴轉
 * - 依序計算每一段的「進入時間」，用抵達該路段當時的預估車速計算旅行時間
 * - 起終點接駁（一般道路）時間由外部提供，並標示是否為估算
 */
import { type GraphFile, haversine, isLink, shortRef } from './format'

export type SpeedSource = 'live' | 'recent' | 'limit' | 'closed'
export interface SpeedSample {
  /** 預估車速 km/h；0 或 null 代表封閉／無法通行 */
  kmh: number | null
  source: SpeedSource
  /** 資料時間（毫秒），沒有即時資料則為 undefined */
  at?: number
  /** 官方壅塞等級 1–5（若有） */
  level?: number
}
/** 依路段與「預計進入時間」回傳車速 */
export type SpeedProvider = (edge: number, enterAt: number) => SpeedSample

export interface Graph {
  g: GraphFile
  n: number
  m: number
  outStart: Int32Array
  outEdges: Int32Array
  indeg: Int32Array
  /** 可以從一般道路駛入的節點（匝道起點等） */
  entries: number[]
  /** 可以駛離到一般道路的節點 */
  exits: number[]
}

export function buildGraph(g: GraphFile): Graph {
  const n = g.nodes.length
  const m = g.edges.from.length
  const deg = new Int32Array(n + 1)
  const indeg = new Int32Array(n)
  for (let e = 0; e < m; e++) {
    deg[g.edges.from[e] + 1]++
    indeg[g.edges.to[e]]++
  }
  for (let i = 0; i < n; i++) deg[i + 1] += deg[i]
  const outStart = deg.slice()
  const fill = deg.slice()
  const outEdges = new Int32Array(m)
  for (let e = 0; e < m; e++) outEdges[fill[g.edges.from[e]]++] = e
  const outdeg = (v: number) => outStart[v + 1] - outStart[v]
  // 雙向道路的盡頭（只連到一個鄰點）也算出入口
  const neighbors = (v: number) => {
    const s = new Set<number>()
    for (let k = outStart[v]; k < outStart[v + 1]; k++) s.add(g.edges.to[outEdges[k]])
    return s
  }
  // 主路網：國道1號主線上一點的強連通分量；只保留「開得進主路網」的入口、「從主路網開得到」的出口，
  // 排除與國道不相連的零星高架橋或快速道路片段
  const r1 = g.refs.indexOf('國道1號')
  let seed = 0
  for (let ed = 0; ed < m; ed++) if (g.edges.ref[ed] === r1 && g.edges.cls[ed] === 0) { seed = g.edges.from[ed]; break }
  const inStart = new Int32Array(n + 1)
  for (let ed = 0; ed < m; ed++) inStart[g.edges.to[ed] + 1]++
  for (let i = 0; i < n; i++) inStart[i + 1] += inStart[i]
  const inFill = inStart.slice()
  const inEdges = new Int32Array(m)
  for (let ed = 0; ed < m; ed++) inEdges[inFill[g.edges.to[ed]]++] = ed
  const reach = (forward: boolean, starts: number[]) => {
    const seen = new Uint8Array(n)
    const st = [...starts]
    for (const x of st) seen[x] = 1
    while (st.length) {
      const v = st.pop()!
      const [S, E, arr, end] = forward ? [outStart[v], outStart[v + 1], outEdges, g.edges.to] : [inStart[v], inStart[v + 1], inEdges, g.edges.from]
      for (let k = S; k < E; k++) {
        const w = end[arr[k]]
        if (!seen[w]) {
          seen[w] = 1
          st.push(w)
        }
      }
    }
    return seen
  }
  const f0 = reach(true, [seed])
  const b0 = reach(false, [seed])
  const core: number[] = []
  for (let v = 0; v < n; v++) if (f0[v] && b0[v]) core.push(v)
  const toCore = reach(false, core)
  const fromCore = reach(true, core)
  const entries: number[] = []
  const exits: number[] = []
  for (let v = 0; v < n; v++) {
    const dead = indeg[v] === 1 && outdeg(v) === 1 && neighbors(v).size === 1
    if (((indeg[v] === 0 && outdeg(v) > 0) || dead) && toCore[v]) entries.push(v)
    if (((outdeg(v) === 0 && indeg[v] > 0) || dead) && fromCore[v]) exits.push(v)
  }
  return { g, n, m, outStart, outEdges, indeg, entries, exits }
}

/** 最小堆（依時間排序） */
class Heap {
  private k: number[] = []
  private v: number[] = []
  get size() {
    return this.k.length
  }
  push(key: number, val: number) {
    const k = this.k
    const v = this.v
    let i = k.length
    k.push(key)
    v.push(val)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (k[p] <= key) break
      k[i] = k[p]
      v[i] = v[p]
      i = p
    }
    k[i] = key
    v[i] = val
  }
  pop(): [number, number] {
    const k = this.k
    const v = this.v
    const top: [number, number] = [k[0], v[0]]
    const lk = k.pop()!
    const lv = v.pop()!
    if (k.length) {
      let i = 0
      for (;;) {
        let c = 2 * i + 1
        if (c >= k.length) break
        if (c + 1 < k.length && k[c + 1] < k[c]) c++
        if (k[c] >= lk) break
        k[i] = k[c]
        v[i] = v[c]
        i = c
      }
      k[i] = lk
      v[i] = lv
    }
    return top
  }
}

/** 匝道與系統交流道轉換的額外時間（秒）：減速、匯入 */
export const RAMP_PENALTY_S = 20

/**
 * 單段旅行時間（秒）。處理零速、負值、無效值與封閉：
 * - kmh 為 null／0／負值 → 視為不可通行（Infinity）
 * - 低於 3 km/h 的極端值以 3 km/h 計（長時間停滯），避免除以接近零的數字
 */
export function edgeSeconds(lenM: number, kmh: number | null): number {
  if (kmh === null || !Number.isFinite(kmh) || kmh <= 0) return Infinity
  const v = Math.max(3, Math.min(kmh, 130))
  return lenM / (v / 3.6)
}

export interface SearchInput {
  /** 起點可用的入口：節點與到達入口所需秒數（一般道路接駁） */
  sources: { node: number; accessS: number }[]
  /** 終點可用的出口：節點與離開後到目的地所需秒數 */
  targets: { node: number; egressS: number }[]
  departAt: number
  speed: SpeedProvider
  /** 走廊偏好：對邊的成本乘數（僅影響搜尋，實際時間另外重算） */
  bias?: (edge: number) => number
}

export interface PathResult {
  edges: number[]
  source: number
  target: number
  accessS: number
  egressS: number
}

/** 時間相依 Dijkstra（FIFO 假設下正確），A* 啟發用直線距離 ÷ 130 km/h */
export function search(G: Graph, inp: SearchInput): PathResult | null {
  const { g } = G
  const e = g.edges
  const best = new Float64Array(G.n).fill(Infinity)
  const via = new Int32Array(G.n).fill(-1)
  const src = new Int32Array(G.n).fill(-1)
  const tgt = new Map(inp.targets.map((t) => [t.node, t.egressS]))
  const tgtPts = inp.targets.map((t) => g.nodes[t.node])
  const minEgress = Math.min(...inp.targets.map((t) => t.egressS))
  const h = (v: number) => {
    let d = Infinity
    for (const p of tgtPts) d = Math.min(d, haversine(g.nodes[v], p))
    return d / (130 / 3.6) + minEgress
  }
  const heap = new Heap()
  for (const s of inp.sources) {
    const t = inp.departAt + s.accessS * 1000
    if (t < best[s.node]) {
      best[s.node] = t
      src[s.node] = s.node
      heap.push(t + h(s.node) * 1000, s.node)
    }
  }
  let bestEnd = Infinity
  let bestNode = -1
  const done = new Uint8Array(G.n)
  while (heap.size) {
    const [f, v] = heap.pop()
    if (done[v]) continue
    done[v] = 1
    if (f >= bestEnd) break
    const eg = tgt.get(v)
    if (eg !== undefined) {
      const end = best[v] + eg * 1000
      if (end < bestEnd) {
        bestEnd = end
        bestNode = v
      }
    }
    for (let k = G.outStart[v]; k < G.outStart[v + 1]; k++) {
      const ed = G.outEdges[k]
      const w = e.to[ed]
      if (done[w]) continue
      const s = inp.speed(ed, best[v])
      let sec = edgeSeconds(e.len[ed], s.kmh)
      if (!Number.isFinite(sec)) continue
      if (isLink(e.cls[ed])) sec += RAMP_PENALTY_S * (e.len[ed] / Math.max(e.len[ed], 300))
      sec *= inp.bias?.(ed) ?? 1
      const t = best[v] + sec * 1000
      if (t < best[w]) {
        best[w] = t
        via[w] = ed
        src[w] = src[v]
        heap.push(t + h(w) * 1000, w)
      }
    }
  }
  if (bestNode < 0) return null
  const path: number[] = []
  for (let v = bestNode; via[v] >= 0; v = e.from[via[v]]) path.push(via[v])
  path.reverse()
  const source = src[bestNode]
  return {
    edges: path,
    source,
    target: bestNode,
    accessS: inp.sources.find((s) => s.node === source)!.accessS,
    egressS: tgt.get(bestNode)!,
  }
}

export interface Segment {
  road: string
  isRamp: boolean
  edges: number[]
  lengthM: number
  enterAt: number
  exitAt: number
  seconds: number
  /** 自由車流（速限）情況下的秒數，用來算「比正常多花多久」 */
  freeSeconds: number
  avgKmh: number
  from?: string
  to?: string
  sources: Record<SpeedSource, number>
  /** 最慢的一小段（壅塞提示） */
  slowestKmh: number
}

export interface Evaluated {
  segments: Segment[]
  departAt: number
  freewayEnterAt: number
  freewayExitAt: number
  arriveAt: number
  lengthM: number
  /** 各資料來源占行駛距離的比例 */
  coverage: Record<SpeedSource, number>
  congestedM: number
  roads: string[]
  transfers: { at: string; from: string; to: string; lat: number; lon: number }[]
}

/** 找最近的交流道名稱（給「從哪裡上、在哪裡轉」用） */
export function nearestJunction(G: Graph, node: number, maxM = 2500): string | undefined {
  const p = G.g.nodes[node]
  let best: string | undefined
  let bd = maxM
  for (const [k, name] of Object.entries(G.g.junctions)) {
    const d = haversine(p, G.g.nodes[Number(k)])
    if (d < bd) {
      bd = d
      best = name
    }
  }
  return best
}

/**
 * 依序推進每一段：第一段進入時間 = 出發 + 接駁；下一段進入時間 = 上一段離開時間。
 * 每段用「預計進入當下」的車速，而不是把現在的全台車速加總。
 */
export function evaluate(G: Graph, p: PathResult, departAt: number, speed: SpeedProvider): Evaluated {
  const e = G.g.edges
  let t = departAt + p.accessS * 1000
  const freewayEnterAt = t
  const segs: Segment[] = []
  const coverage: Record<SpeedSource, number> = { live: 0, recent: 0, limit: 0, closed: 0 }
  let congestedM = 0
  for (const ed of p.edges) {
    const road = G.g.refs[e.ref[ed]]
    const ramp = isLink(e.cls[ed])
    const s = speed(ed, t)
    let sec = edgeSeconds(e.len[ed], s.kmh)
    if (!Number.isFinite(sec)) sec = edgeSeconds(e.len[ed], 5) // 搜尋已避開封閉路段；保險起見以極慢速計
    if (ramp) sec += RAMP_PENALTY_S * (e.len[ed] / Math.max(e.len[ed], 300))
    const free = edgeSeconds(e.len[ed], e.kmh[ed]) + (ramp ? RAMP_PENALTY_S * (e.len[ed] / Math.max(e.len[ed], 300)) : 0)
    coverage[s.source] += e.len[ed]
    const kmh = s.kmh ?? 0
    if (!ramp && kmh > 0 && kmh < 0.6 * e.kmh[ed]) congestedM += e.len[ed]
    let cur = segs.at(-1)
    // 連續相同道路合併；匝道併入成一段「轉換」
    if (!cur || cur.road !== road || cur.isRamp !== ramp) {
      cur = { road, isRamp: ramp, edges: [], lengthM: 0, enterAt: t, exitAt: t, seconds: 0, freeSeconds: 0, avgKmh: 0, sources: { live: 0, recent: 0, limit: 0, closed: 0 }, slowestKmh: Infinity }
      segs.push(cur)
    }
    cur.edges.push(ed)
    cur.lengthM += e.len[ed]
    cur.seconds += sec
    cur.freeSeconds += free
    cur.sources[s.source] += e.len[ed]
    if (e.len[ed] > 200) cur.slowestKmh = Math.min(cur.slowestKmh, kmh)
    t += sec * 1000
    cur.exitAt = t
  }
  // 名稱過短的匝道段併入相鄰主線，避免路線說明太瑣碎
  for (const s of segs) {
    s.avgKmh = s.seconds > 0 ? s.lengthM / 1000 / (s.seconds / 3600) : 0
    if (!Number.isFinite(s.slowestKmh)) s.slowestKmh = s.avgKmh
    s.from = nearestJunction(G, e.from[s.edges[0]])
    s.to = nearestJunction(G, e.to[s.edges.at(-1)!])
  }
  const main = segs.filter((s) => !s.isRamp && s.lengthM > 1500)
  const roads: string[] = []
  for (const s of main) if (roads.at(-1) !== s.road) roads.push(s.road)
  const transfers: Evaluated['transfers'] = []
  for (let i = 1; i < main.length; i++) {
    if (main[i].road !== main[i - 1].road) {
      const node = e.from[main[i].edges[0]]
      const [lon, lat] = G.g.nodes[node]
      transfers.push({ at: nearestJunction(G, node, 6000) ?? main[i].from ?? '轉換點', from: main[i - 1].road, to: main[i].road, lat, lon })
    }
  }
  const lengthM = segs.reduce((a, s) => a + s.lengthM, 0)
  const total = Object.values(coverage).reduce((a, b) => a + b, 0) || 1
  for (const k of Object.keys(coverage) as SpeedSource[]) coverage[k] /= total
  return { segments: segs, departAt, freewayEnterAt, freewayExitAt: t, arriveAt: t + p.egressS * 1000, lengthM, coverage, congestedM, roads, transfers }
}

export interface Candidate {
  key: string
  label: string
  strategy: string
  path: PathResult
  ev: Evaluated
}

const MAIN = (G: Graph, ed: number) => !isLink(G.g.edges.cls[ed])

/** 可連接國1與國3的東西向道路（實際能否轉換由有向路網決定，不假設每條都能接） */
export const CONNECTORS = ['國道2號', '台66線', '台68線', '國道4號', '台74線', '台76線', '台78線', '台82線', '台84線', '國道8號', '台86線', '國道10號', '台88線']
const latCache = new WeakMap<Graph, Map<number, [number, number] | null>>()
function connectorLat(G: Graph, ri: number): [number, number] | null {
  let m = latCache.get(G)
  if (!m) latCache.set(G, (m = new Map()))
  if (!m.has(ri)) {
    let lo = Infinity
    let hi = -Infinity
    for (let ed = 0; ed < G.m; ed++)
      if (G.g.edges.ref[ed] === ri) {
        const y = G.g.nodes[G.g.edges.from[ed]][1]
        lo = Math.min(lo, y)
        hi = Math.max(hi, y)
      }
    m.set(ri, Number.isFinite(lo) ? [lo, hi] : null)
  }
  return m.get(ri)!
}

/**
 * 多走廊候選路線：
 *  1. 最快（不限制）
 *  2. 國道1號為主、國道3號為主（其他主線加權，但仍可走必要的聯絡道路）
 *  3. 懲罰法分歧路線：把前一條路線的路段加權，找真正不同的替代路線
 * 每條路線都用無加權的時間相依模型重新計算，相同道路序列只保留最快的一條。
 */
export function candidates(G: Graph, base: Omit<SearchInput, 'bias'>, maxRoutes = 6, maxTransfersDefault = 2): Candidate[] {
  const refIdx = (label: string) => G.g.refs.indexOf(label)
  const r1 = refIdx('國道1號')
  const r3 = refIdx('國道3號')
  const prefer = (want: number[]) => (ed: number) => (MAIN(G, ed) && !want.includes(G.g.edges.ref[ed]) ? 2.2 : 1)
  const plans: { strategy: string; bias?: (ed: number) => number }[] = [
    { strategy: '最快路線' },
    { strategy: '國道1號為主', bias: prefer([r1]) },
    { strategy: '國道3號為主', bias: prefer([r3]) },
  ]
  const found: Candidate[] = []
  const add = (strategy: string, p: PathResult | null) => {
    if (!p || !p.edges.length) return
    const ev = evaluate(G, p, base.departAt, base.speed)
    const key = ev.roads.join('>') + '|' + (ev.transfers.map((t) => t.at).join(',') || '-')
    const label = ev.roads.map(shortRef).join(' → ') || '一般道路'
    // 標籤要和實際路線相符：沒有真的經過該聯絡道路就改稱替代路線
    const via = strategy.match(/^經(.+)轉換$/)?.[1]
    if (via && !ev.roads.some((r) => shortRef(r) === via)) strategy = '替代路線'
    const old = found.find((c) => c.key === key)
    if (old) {
      if (ev.arriveAt < old.ev.arriveAt) Object.assign(old, { path: p, ev })
      return
    }
    found.push({ key, label, strategy, path: p, ev })
  }
  for (const pl of plans) add(pl.strategy, search(G, { ...base, bias: pl.bias }))
  // 國1／國3 之間的東西向聯絡道路：起終點緯度範圍內的每一條都試一次「經由這條轉換」
  const lat = (n: number) => G.g.nodes[n][1]
  const lo = Math.min(...base.sources.map((x) => lat(x.node)), ...base.targets.map((x) => lat(x.node)))
  const hi = Math.max(...base.sources.map((x) => lat(x.node)), ...base.targets.map((x) => lat(x.node)))
  for (const name of CONNECTORS) {
    const ri = refIdx(name)
    if (ri < 0 || found.length >= maxRoutes * 2) continue
    const lats = connectorLat(G, ri)
    if (!lats || lats[1] < lo + 0.05 || lats[0] > hi - 0.05) continue
    const keep = [r1, r3, ri]
    add(`經${shortRef(name)}轉換`, search(G, { ...base, bias: (ed) => (G.g.edges.ref[ed] === ri ? 0.6 : MAIN(G, ed) && !keep.includes(G.g.edges.ref[ed]) ? 2.5 : 1) }))
  }
  // 懲罰法替代路線
  const penal = new Map<number, number>()
  for (let i = 0; i < 4 && found.length < maxRoutes + 2; i++) {
    for (const c of found) for (const ed of c.path.edges) if (MAIN(G, ed)) penal.set(ed, (penal.get(ed) ?? 1) * 1.35)
    add('替代路線', search(G, { ...base, bias: (ed) => penal.get(ed) ?? 1 }))
  }
  const fastestC = found.reduce((a, c) => (c.ev.arriveAt < a.ev.arriveAt ? c : a), found[0])
  if (!fastestC) return []
  const fastest = fastestC.ev.arriveAt - fastestC.ev.departAt
  const maxTransfers = Math.max(maxTransfersDefault, fastestC.ev.transfers.length + 2)
  return found
    // 不合理的繞路：比最快多 30% 以上時間、或轉換次數過多的替代路線不列出
    .filter((c) => c === fastestC || (c.ev.arriveAt - c.ev.departAt <= fastest * 1.3 && c.ev.transfers.length <= Math.min(maxTransfers, 4)))
    .sort((a, b) => a.ev.arriveAt - b.ev.arriveAt)
    .reduce<Candidate[]>((out, c, _i, all) => {
      // 一定保留：最快、國1為主、國3為主；其餘依時間補滿
      if (!out.length) for (const x of all) if (x === all[0] || x.strategy === '國道1號為主' || x.strategy === '國道3號為主') out.push(x)
      if (out.length < maxRoutes && !out.includes(c)) out.push(c)
      return out
    }, [])
    .sort((a, b) => a.ev.arriveAt - b.ev.arriveAt)
    .slice(0, Math.max(maxRoutes, 3))
}

/** 速限估算（沒有即時資料時的備援，來源明確標示 limit） */
export const limitSpeed =
  (G: Graph): SpeedProvider =>
  (ed) => ({ kmh: G.g.edges.kmh[ed], source: 'limit' })

/**
 * 起終點附近的入口／出口候選（直線距離）：最近的幾個，再加上每條附近道路各自最近的一個，
 * 避免候選全部落在同一條路上
 */
export function nearby(G: Graph, list: number[], p: [number, number], k = 8, maxM = 40000): { node: number; m: number }[] {
  const all = list
    .map((node) => ({ node, m: haversine(G.g.nodes[node], p) }))
    .filter((x) => x.m <= maxM)
    .sort((a, b) => a.m - b.m)
  const out = all.slice(0, k)
  const roadOf = (node: number) => {
    const ed = G.outStart[node] < G.outStart[node + 1] ? G.outEdges[G.outStart[node]] : -1
    return ed >= 0 ? G.g.edges.ref[ed] : -1
  }
  const have = new Set(out.map((x) => roadOf(x.node)))
  for (const x of all) {
    if (out.length >= k * 2) break
    const r = roadOf(x.node)
    if (!have.has(r)) {
      have.add(r)
      out.push(x)
    }
  }
  return out
}

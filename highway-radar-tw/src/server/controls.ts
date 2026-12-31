import 'server-only'
import { haversine, isLink } from '@/lib/graph/format'
import { edgeSeconds, nearestJunction, RAMP_PENALTY_S, type Graph, type PathResult, type SpeedProvider } from '@/lib/graph/router'
import { activeAt, fromClosureRss, fromPressRelease, mergeControls, type Control, type Dir } from '@/lib/controls'
import { memo } from './fetchx'
import { rss } from './news'

/** 目前與未來 15 天內的交通管制（官方 RSS；10 分鐘更新一次） */
const cache = memo<Control[]>(10 * 60_000)
export function trafficControls(): Promise<Control[]> {
  return cache('controls', async () => {
    const now = Date.now()
    const [cl, nw] = await Promise.allSettled([rss('closures'), rss('news')])
    if (cl.status === 'rejected' && nw.status === 'rejected') throw new Error('高公局 RSS 連線失敗')
    return mergeControls([
      cl.status === 'fulfilled' ? fromClosureRss(cl.value, now) : [],
      // 疏導新聞稿都在最新消息最前面
      ...(nw.status === 'fulfilled' ? nw.value.slice(0, 80).filter((i) => /疏導/.test(i.title)).map((i) => fromPressRelease(i, now)) : []),
    ])
  })
}

interface Aux {
  inStart: Int32Array
  inEdges: Int32Array
  byName: Map<string, number[]>
}
const auxCache = new WeakMap<Graph, Aux>()
function aux(G: Graph): Aux {
  let a = auxCache.get(G)
  if (a) return a
  const e = G.g.edges
  const inStart = new Int32Array(G.n + 1)
  for (let ed = 0; ed < G.m; ed++) inStart[e.to[ed] + 1]++
  for (let i = 0; i < G.n; i++) inStart[i + 1] += inStart[i]
  const fill = inStart.slice()
  const inEdges = new Int32Array(G.m)
  for (let ed = 0; ed < G.m; ed++) inEdges[fill[e.to[ed]]++] = ed
  const byName = new Map<string, number[]>()
  for (const [k, name] of Object.entries(G.g.junctions)) byName.set(name, [...(byName.get(name) ?? []), Number(k)])
  auxCache.set(G, (a = { inStart, inEdges, byName }))
  return a
}

/** 從某節點沿同一條道路主線往前（或往後）走約 2 公里，回傳到達的節點 */
function drift(G: Graph, node: number, ref: number, forward: boolean): number | null {
  const e = G.g.edges
  const A = aux(G)
  let v = node
  let dist = 0
  for (let i = 0; i < 80 && dist < 2000; i++) {
    let next = -1
    const [S, E] = forward ? [G.outStart[v], G.outStart[v + 1]] : [A.inStart[v], A.inStart[v + 1]]
    for (let k = S; k < E; k++) {
      const ed = forward ? G.outEdges[k] : A.inEdges[k]
      if (e.ref[ed] === ref && !isLink(e.cls[ed])) {
        next = ed
        break
      }
    }
    if (next < 0) break
    dist += e.len[next]
    v = forward ? e.to[next] : e.from[next]
  }
  return dist < 200 ? null : v
}

const endCache = new WeakMap<Graph, Map<string, [number, number]>>()
/** 道路的北端（或東端）：官方「北向／東向」指往這一端行駛，不一定是地理上的正北（例如國1台北段實際往東） */
function terminus(G: Graph, ref: number, axis: 'NS' | 'EW'): [number, number] {
  let m = endCache.get(G)
  if (!m) endCache.set(G, (m = new Map()))
  const k = `${ref}|${axis}`
  if (!m.has(k)) {
    const e = G.g.edges
    let best: [number, number] = [0, 0]
    let bv = -Infinity
    for (let ed = 0; ed < G.m; ed++) {
      if (e.ref[ed] !== ref || isLink(e.cls[ed])) continue
      const p = G.g.nodes[e.from[ed]]
      const v = axis === 'NS' ? p[1] : p[0]
      if (v > bv) [bv, best] = [v, p]
    }
    m.set(k, best)
  }
  return m.get(k)!
}
/** 從 a 到 b 是否符合官方行車方向 */
function dirOk(G: Graph, ref: number, d: Dir, a: number, b: number | null): boolean {
  if (b === null) return false
  const end = terminus(G, ref, d === 'N' || d === 'S' ? 'NS' : 'EW')
  const closer = haversine(G.g.nodes[b], end) < haversine(G.g.nodes[a], end)
  return d === 'N' || d === 'E' ? closer : !closer
}

/** 這個點屬於該交流道：2.5 公里內，而且最近的具名交流道就是它（避免誤擋隔壁交流道） */
const belongs = (G: Graph, node: number, name: string, jn: number[]) => nearestOf(G, G.g.nodes[node], jn) <= 2500 && nearestJunction(G, node, 3000) === name

function nearestOf(G: Graph, p: [number, number], nodes: number[]) {
  let best = Infinity
  for (const n of nodes) best = Math.min(best, haversine(p, G.g.nodes[n]))
  return best
}

const edgeCache = new WeakMap<Graph, Map<string, number[]>>()
/** 管制對應到路網上的有向邊：匝道封閉＝最後一段併入主線（或第一段離開主線）的匝道；主線封閉＝兩交流道之間該方向的主線 */
export function controlEdges(G: Graph, c: Control): number[] {
  let m = edgeCache.get(G)
  if (!m) edgeCache.set(G, (m = new Map()))
  const key = `${c.kind}|${c.road}|${c.dir}|${c.junctions.join(',')}|${c.io.join(',')}`
  const hit = m.get(key)
  if (hit) return hit
  const e = G.g.edges
  const ref = G.g.refs.indexOf(c.road)
  const A = aux(G)
  const out: number[] = []
  if (ref >= 0) {
    if (c.kind === 'ramp' || c.kind === 'hov') {
      for (const j of c.junctions) {
        const jn = A.byName.get(j)
        if (!jn) continue
        // 圖資有時把入口或出口匝道標成主線（同一條道路），這類「直接接主線」的出入口也一併擋住
        if (c.io.includes('entry'))
          for (const s0 of G.entries) {
            if (!belongs(G, s0, j, jn)) continue
            for (let k = G.outStart[s0]; k < G.outStart[s0 + 1]; k++) {
              const ed = G.outEdges[k]
              if (e.ref[ed] === ref && !isLink(e.cls[ed]) && dirOk(G, ref, c.dir, s0, drift(G, s0, ref, true))) out.push(ed)
            }
          }
        if (c.io.includes('exit'))
          for (const x of G.exits) {
            if (!belongs(G, x, j, jn)) continue
            for (let k = A.inStart[x]; k < A.inStart[x + 1]; k++) {
              const ed = A.inEdges[k]
              const up = drift(G, x, ref, false)
              if (e.ref[ed] === ref && !isLink(e.cls[ed]) && up !== null && dirOk(G, ref, c.dir, up, x)) out.push(ed)
            }
          }
        for (let ed = 0; ed < G.m; ed++) {
          if (!isLink(e.cls[ed])) continue
          if (c.io.includes('entry')) {
            const v = e.to[ed]
            // 這段匝道接到該道路主線（不是從同一條主線出來的匝道），而且主線往指定方向
            let joins = false
            for (let k = G.outStart[v]; k < G.outStart[v + 1]; k++) if (e.ref[G.outEdges[k]] === ref && !isLink(e.cls[G.outEdges[k]])) joins = true
            let fromSame = false
            for (let k = A.inStart[e.from[ed]]; k < A.inStart[e.from[ed] + 1]; k++) if (e.ref[A.inEdges[k]] === ref && !isLink(e.cls[A.inEdges[k]])) fromSame = true
            if (joins && !fromSame && belongs(G, v, j, jn) && dirOk(G, ref, c.dir, v, drift(G, v, ref, true))) out.push(ed)
          }
          if (c.io.includes('exit')) {
            const u = e.from[ed]
            let leaves = false
            for (let k = A.inStart[u]; k < A.inStart[u + 1]; k++) if (e.ref[A.inEdges[k]] === ref && !isLink(e.cls[A.inEdges[k]])) leaves = true
            if (leaves && belongs(G, u, j, jn)) {
              const up = drift(G, u, ref, false)
              if (up !== null && dirOk(G, ref, c.dir, up, u)) out.push(ed)
            }
          }
        }
      }
    } else {
      // 主線：兩個交流道之間（橢圓範圍），或單一交流道附近 1.2 公里
      const a = A.byName.get(c.junctions[0]) ?? []
      const b = c.junctions[1] ? (A.byName.get(c.junctions[1]) ?? []) : []
      let pair: [number, number] | null = null
      let pd = Infinity
      for (const x of a) for (const y of b) {
        const d = haversine(G.g.nodes[x], G.g.nodes[y])
        if (d < pd) [pd, pair] = [d, [x, y]]
      }
      for (let ed = 0; ed < G.m; ed++) {
        if (e.ref[ed] !== ref || isLink(e.cls[ed])) continue
        const p0 = G.g.nodes[e.from[ed]]
        const p1 = G.g.nodes[e.to[ed]]
        if (!dirOk(G, ref, c.dir, e.from[ed], e.to[ed])) continue
        const mid: [number, number] = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2]
        const inside = pair
          ? haversine(mid, G.g.nodes[pair[0]]) + haversine(mid, G.g.nodes[pair[1]]) <= pd + 600
          : a.length > 0 && nearestOf(G, mid, a) <= 1200
        if (inside) out.push(ed)
      }
    }
  }
  m.set(key, out)
  return out
}

/** 每條邊上的管制 */
export function edgeControls(G: Graph, list: Control[]): Map<number, Control[]> {
  const m = new Map<number, Control[]>()
  for (const c of list) for (const ed of controlEdges(G, c)) m.set(ed, [...(m.get(ed) ?? []), c])
  return m
}

/** 依「抵達該路段當時」是否在管制時段內，把被擋住的路段視為封閉 */
export function withControls(speed: SpeedProvider, banned: Map<number, Control[]>): SpeedProvider {
  if (!banned.size) return speed
  return (ed, t) => (banned.get(ed)?.some((c) => activeAt(c, t)) ? { kmh: null, source: 'closed' } : speed(ed, t))
}

/** 沿路徑推進時間，回傳經過時正在管制中的項目（不重複） */
export function controlsOnPath(G: Graph, p: PathResult, departAt: number, speed: SpeedProvider, on: Map<number, Control[]>): Control[] {
  const e = G.g.edges
  const hit = new Map<string, Control>()
  let t = departAt + p.accessS * 1000
  for (const ed of p.edges) {
    for (const c of on.get(ed) ?? []) if (activeAt(c, t)) hit.set(c.id, c)
    let sec = edgeSeconds(e.len[ed], speed(ed, t).kmh)
    if (!Number.isFinite(sec)) sec = edgeSeconds(e.len[ed], 5)
    if (isLink(e.cls[ed])) sec += RAMP_PENALTY_S * (e.len[ed] / Math.max(e.len[ed], 300))
    t += sec * 1000
  }
  return [...hit.values()]
}

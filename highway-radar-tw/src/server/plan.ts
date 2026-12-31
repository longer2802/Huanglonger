import 'server-only'
import { haversine, isLink, simplify } from '@/lib/graph/format'
import { candidates, limitSpeed, nearby, search, type Candidate, type Graph, type SpeedProvider, type SpeedSource } from '@/lib/graph/router'
import { blocks, overlaps, type Control } from '@/lib/controls'
import { googleMapsUrl, appleMapsUrl, MAX_WAYPOINTS, type LatLon } from '@/lib/navlinks'
import type { Confidence, LiveStatus, PlanResult, RouteOut } from '@/lib/types'
import { accessTimes } from './access'
import { controlsOnPath, edgeControls, trafficControls, withControls } from './controls'
import { graph } from './graph'
import { liveProvider, tdxConfigured, tdxLive, tdxStatic } from './tdx'

/** 改道門檻：比最少轉換的路線快不到這麼多分鐘，就建議維持較單純的路線 */
export const REROUTE_MIN_SAVING = 10

export class PlanError extends Error {
  constructor(
    msg: string,
    public code: 'same-place' | 'no-entry' | 'no-exit' | 'no-route',
  ) {
    super(msg)
  }
}

/** 取得即時車速來源；沒有金鑰或失敗時改用速限估算，並回報原因 */
export async function speedSource(G: Graph): Promise<{ speed: SpeedProvider; live: LiveStatus }> {
  if (!tdxConfigured()) return { speed: limitSpeed(G), live: { state: 'not-configured', message: '尚未設定 TDX 金鑰：車程以速限估算，不含即時路況' } }
  try {
    const [st, lv] = await Promise.all([tdxStatic(G), tdxLive()])
    const dataAt = lv?.updateTime ? Date.parse(lv.updateTime) : NaN
    if (!lv || !lv.rows.size || !Number.isFinite(dataAt)) throw new Error('即時資料是空的')
    const ageMin = (Date.now() - dataAt) / 60000
    if (ageMin > 60) return { speed: limitSpeed(G), live: { state: 'stale', updatedAt: dataAt, message: `即時資料已 ${Math.round(ageMin)} 分鐘未更新，改用速限估算` } }
    return {
      speed: liveProvider(G, st.edgeSection, lv.rows, dataAt),
      live: { state: ageMin > 10 ? 'recent' : 'live', updatedAt: dataAt, sections: lv.rows.size, matchedEdges: st.edgeSection.size, message: ageMin > 10 ? `最近有效資料（${Math.round(ageMin)} 分鐘前）` : '即時資料' },
    }
  } catch (e) {
    return { speed: limitSpeed(G), live: { state: 'error', message: `即時資料連線中斷（${(e as Error).message}），改用速限估算` } }
  }
}

function confidence(c: Candidate, departAt: number, live: LiveStatus, accessSource: string): Confidence {
  const why: string[] = []
  const liveShare = c.ev.coverage.live + c.ev.coverage.recent
  const lead = (departAt - Date.now()) / 60000
  const tripMin = (c.ev.arriveAt - departAt) / 60000
  if (live.state === 'not-configured' || live.state === 'error' || live.state === 'stale') why.push('沒有即時路況，只用速限估算')
  else {
    why.push(`約 ${Math.round(liveShare * 100)}% 路程有 TDX 即時車速（省道快速公路目前沒有即時資料，以速限估算）`)
    if (tripMin > 60) why.push('即時車速只代表現在；越晚才會抵達的路段，越接近以速限估算')
  }
  if (lead > 60) why.push('出發時間在 1 小時以後，第一版尚無歷史同期資料')
  if (accessSource !== 'osrm') why.push('一般道路接駁以直線距離粗估')
  else why.push('一般道路接駁使用 OSM 路網估算（不含市區即時路況）')
  const level =
    live.state === 'live' && liveShare >= 0.7 && lead <= 30 && tripMin <= 90
      ? 'high'
      : live.state !== 'not-configured' && liveShare >= 0.4 && lead <= 90
        ? 'medium'
        : 'low'
  return { level, reasons: why }
}

const edgeLine = (G: Graph, ed: number) => {
  const c = G.g.coords
  const out: [number, number][] = []
  for (let i = G.g.edges.g0[ed]; i < G.g.edges.g1[ed]; i++) out.push([c[i * 2], c[i * 2 + 1]])
  return out
}

/** 外部導航途經點：每條主要道路取一個「位於正確行車方向那一側」的點（主線有向邊的中點） */
function waypoints(G: Graph, c: Candidate): LatLon[] {
  const pts: LatLon[] = []
  const seen = new Set<string>()
  for (const s of c.ev.segments) {
    if (s.isRamp || s.lengthM < 5000 || seen.has(s.road)) continue
    seen.add(s.road)
    const ed = s.edges[Math.floor(s.edges.length / 2)]
    const line = edgeLine(G, ed)
    const [lon, lat] = line[Math.floor(line.length / 2)]
    pts.push({ lat, lon })
  }
  // 超過上限時保留轉換前後最關鍵的道路（頭、尾與中間）
  if (pts.length > MAX_WAYPOINTS) return [pts[0], pts[Math.floor(pts.length / 2)], pts.at(-1)!]
  return pts
}

const bearing = (a: [number, number], b: [number, number]) => {
  const r = Math.PI / 180
  const y = Math.sin((b[0] - a[0]) * r) * Math.cos(b[1] * r)
  const x = Math.cos(a[1] * r) * Math.sin(b[1] * r) - Math.sin(a[1] * r) * Math.cos(b[1] * r) * Math.cos((b[0] - a[0]) * r)
  return (Math.atan2(y, x) / r + 360) % 360
}
/**
 * 開車中重新規劃：GPS 若就在國道／快速公路主線上（120 公尺內、行進方向相差 50 度內），
 * 從那條主線「往前」接續，不會叫你先下交流道再上來。
 */
export function snapOnRoad(G: Graph, p: [number, number], heading: number): { node: number; accessS: number; road: string } | null {
  const e = G.g.edges
  const c = G.g.coords
  let best: { node: number; accessS: number; road: string; d: number } | null = null
  for (let ed = 0; ed < G.m; ed++) {
    if (isLink(e.cls[ed])) continue
    const f = G.g.nodes[e.from[ed]]
    if (Math.abs(f[1] - p[1]) > 0.05 || Math.abs(f[0] - p[0]) > 0.05) continue
    for (let i = e.g0[ed]; i < e.g1[ed] - 1; i++) {
      const a: [number, number] = [c[i * 2], c[i * 2 + 1]]
      const b: [number, number] = [c[i * 2 + 2], c[i * 2 + 3]]
      const kx = Math.cos((p[1] * Math.PI) / 180)
      const dx = (b[0] - a[0]) * kx
      const dy = b[1] - a[1]
      const L = dx * dx + dy * dy
      const t = L ? Math.max(0, Math.min(1, (((p[0] - a[0]) * kx) * dx + (p[1] - a[1]) * dy) / L)) : 0
      const q: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      const dist = haversine(p, q)
      if (dist > 120 || (best && dist >= best.d)) continue
      const diff = Math.abs(((bearing(a, b) - heading + 540) % 360) - 180)
      if (diff > 50) continue
      // 剩下到這條邊終點的距離
      let rest = haversine(q, b)
      for (let k = i + 1; k < e.g1[ed] - 1; k++) rest += haversine([c[k * 2], c[k * 2 + 1]], [c[k * 2 + 2], c[k * 2 + 3]])
      best = { node: e.to[ed], accessS: rest / (Math.max(30, e.kmh[ed]) / 3.6), road: G.g.refs[e.ref[ed]], d: dist }
    }
  }
  return best && { node: best.node, accessS: best.accessS, road: best.road }
}

export interface PlanOptions {
  /** 車上 3 人以上：高乘載管制時仍可以進入 */
  hov?: boolean
  /** 開車中重新規劃：目前行進方向（度，正北為 0） */
  heading?: number
}

/** 交通管制資料最多等 6 秒，取不到就照常規劃並說明 */
async function controlsQuick(): Promise<{ list: Control[]; ok: boolean }> {
  try {
    return { list: await Promise.race([trafficControls(), new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000))]), ok: true }
  } catch {
    return { list: [], ok: false }
  }
}

export async function plan(origin: LatLon, dest: LatLon, departAt: number, opt: PlanOptions = {}): Promise<PlanResult> {
  const o: [number, number] = [origin.lon, origin.lat]
  const d: [number, number] = [dest.lon, dest.lat]
  if (haversine(o, d) < 1000) throw new PlanError('起點與終點太近（相距不到 1 公里），不需要走國道', 'same-place')
  const G = graph()
  const onRoad = opt.heading !== undefined && Number.isFinite(opt.heading) ? snapOnRoad(G, o, opt.heading) : null
  const ins = onRoad ? [] : nearby(G, G.entries, o, 8)
  const outs = nearby(G, G.exits, d, 8)
  if (!onRoad && !ins.length) throw new PlanError('起點附近 40 公里內找不到可以駛入的國道或快速公路', 'no-entry')
  if (!outs.length) throw new PlanError('終點附近 40 公里內找不到可以駛離的國道或快速公路', 'no-exit')
  const [acc, sp, ctl] = await Promise.all([
    accessTimes(
      o,
      ins.map((x) => G.g.nodes[x.node]),
      outs.map((x) => G.g.nodes[x.node]),
      d,
    ),
    speedSource(G),
    controlsQuick(),
  ])
  const hov = Boolean(opt.hov)
  // 只考慮行程期間（出發到 8 小時內）有效的管制
  const inTrip = ctl.list.filter((c) => overlaps(c, departAt, departAt + 8 * 3600_000))
  const banned = edgeControls(G, inTrip.filter((c) => blocks(c, hov)))
  const speed = withControls(sp.speed, banned)
  const base = {
    sources: onRoad ? [{ node: onRoad.node, accessS: onRoad.accessS }] : ins.map((x, i) => ({ node: x.node, accessS: acc.to[i] })),
    targets: outs.map((x, i) => ({ node: x.node, egressS: acc.from[i] })),
    departAt,
  }
  const cs = candidates(G, { ...base, speed })
  if (!cs.length) throw new PlanError(banned.size ? '受交通管制（封閉或高乘載）影響，目前找不到可行的國道路線' : '找不到可行的國道路線（可能是路段封閉或資料不足）', 'no-route')
  // 不考慮管制時的最快路線會碰到哪些管制 → 這些就是「已幫你避開」的項目
  const naive = banned.size ? search(G, { ...base, speed: sp.speed }) : null
  const avoided = naive ? controlsOnPath(G, naive, departAt, sp.speed, banned).map((c) => c.text) : []
  const info = edgeControls(G, inTrip.filter((c) => !blocks(c, hov)))

  const minDist = Math.min(...cs.map((c) => c.ev.lengthM))
  const routes: RouteOut[] = cs.map((c, i) => {
    const line: [number, number][] = []
    for (const ed of c.path.edges) for (const p of edgeLine(G, ed)) if (line.at(-1)?.[0] !== p[0] || line.at(-1)?.[1] !== p[1]) line.push(p)
    const entry = G.g.nodes[c.path.source]
    const exit = G.g.nodes[c.path.target]
    const total = (c.ev.arriveAt - departAt) / 1000
    const freeway = (c.ev.freewayExitAt - c.ev.freewayEnterAt) / 1000
    const free = c.ev.segments.reduce((a, s) => a + s.freeSeconds, 0)
    return {
      id: `r${i}`,
      label: c.label,
      strategy: c.strategy,
      departAt,
      arriveAt: c.ev.arriveAt,
      totalMin: total / 60,
      freewayMin: freeway / 60,
      delayMin: Math.max(0, (freeway - free) / 60),
      accessMin: c.path.accessS / 60,
      egressMin: c.path.egressS / 60,
      accessSource: acc.source,
      lengthKm: c.ev.lengthM / 1000,
      extraKm: (c.ev.lengthM - minDist) / 1000,
      congestedKm: c.ev.congestedM / 1000,
      roads: c.ev.roads,
      transfers: c.ev.transfers,
      entry: { lat: entry[1], lon: entry[0], name: c.ev.segments[0]?.from },
      exit: { lat: exit[1], lon: exit[0], name: c.ev.segments.at(-1)?.to },
      segments: c.ev.segments
        .filter((s) => !s.isRamp || s.lengthM > 1500)
        .map((s) => ({
          road: s.road,
          isRamp: s.isRamp,
          from: s.from,
          to: s.to,
          km: s.lengthM / 1000,
          min: s.seconds / 60,
          freeMin: s.freeSeconds / 60,
          avgKmh: s.avgKmh,
          slowestKmh: s.slowestKmh,
          enterAt: s.enterAt,
          line: simplify(
            s.edges.flatMap((ed) => edgeLine(G, ed)),
            0.0003,
          ).map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)] as [number, number]),
          source: (Object.entries(s.sources).sort((a, b) => b[1] - a[1])[0][0] ?? 'limit') as SpeedSource,
        })),
      coverage: c.ev.coverage,
      confidence: confidence(c, departAt, sp.live, acc.source),
      geometry: simplify(line, 0.0002).map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)] as [number, number]),
      alerts: controlsOnPath(G, c.path, departAt, speed, info).map((x) => (x.kind === 'hov' ? `${x.text}；你已設定車上 3 人以上，可以通行` : `沿途施工：${x.text}`)),
      nav: { google: googleMapsUrl(origin, dest, waypoints(G, c)), apple: appleMapsUrl(origin, dest), waypoints: waypoints(G, c).length },
    }
  })

  // 推薦：最快的路線若比「最少轉換的路線」快不到門檻，就推薦較單純的那條
  const simplest = [...routes].sort((a, b) => a.transfers.length - b.transfers.length || a.totalMin - b.totalMin)[0]
  const best = routes[0]
  const saving = Math.round(simplest.totalMin) - Math.round(best.totalMin)
  const recommend = saving >= REROUTE_MIN_SAVING || simplest.id === best.id ? best : simplest
  const reason =
    recommend.id === best.id
      ? simplest.id === best.id
        ? '預估最快，而且轉換最少'
        : `比最單純的路線（${simplest.label}）快約 ${Math.round(saving)} 分鐘`
      : `最快路線只快約 ${Math.max(0, Math.round(saving))} 分鐘，未達 ${REROUTE_MIN_SAVING} 分鐘門檻，建議走轉換較少的路線`

  return {
    origin,
    dest,
    departAt,
    generatedAt: Date.now(),
    hov,
    startOnRoad: onRoad?.road,
    controls: {
      ok: ctl.ok,
      active: inTrip.length,
      avoided,
      message: !ctl.ok
        ? '暫時取不到高公局封閉與高乘載資料，這次規劃沒有納入交通管制'
        : avoided.length
          ? `已避開 ${avoided.length} 項交通管制`
          : inTrip.some((c) => blocks(c, hov))
            ? '已檢查封閉與高乘載管制，路線不受影響'
            : '行程期間沒有會擋住路的封閉或高乘載管制',
    },
    live: sp.live,
    recommendId: recommend.id,
    reason,
    savingVsSimplestMin: Math.max(0, saving),
    routes,
    notes: [
      '只沿 OSM 有向路網行駛：不逆向、不跨越分隔島、不使用不存在的交流道。',
      acc.source === 'osrm' ? '起終點到國道的一般道路時間由 OSM 路網估算，不含市區即時路況。' : '起終點到國道的一般道路時間以直線距離粗估。',
      '已納入高公局公告的匝道封閉、主線封閉（施工封閉 RSS）與連假疏導新聞稿的封閉入口、高乘載管制，依「抵達該路段的時間」判斷；臨時事故與未公告的管制不在內。',
      '尚未納入歷史同期車速，出發時間越晚、預估越不準。',
    ],
    graphBuiltAt: G.g.meta.builtAt,
  }
}


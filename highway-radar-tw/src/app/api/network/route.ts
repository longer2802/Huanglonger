import { connection } from 'next/server'
import { simplify } from '@/lib/graph/format'
import { congestionOf } from '@/lib/congestion'
import { graph } from '@/server/graph'
import { speedSource } from '@/server/plan'

/**
 * 地圖用的國道／快速公路主線（GeoJSON），附目前車速與壅塞分級。
 * 沒有即時資料的路段分級為 0（資料不足，灰色）——不會用速限冒充即時路況。
 */
export async function GET() {
  await connection()
  const G = graph()
  const { speed, live } = await speedSource(G)
  const now = Date.now()
  const e = G.g.edges
  const c = G.g.coords
  const features = []
  for (let ed = 0; ed < G.m; ed++) {
    if (e.cls[ed] !== 0 && e.cls[ed] !== 2) continue
    const pts: [number, number][] = []
    for (let i = e.g0[ed]; i < e.g1[ed]; i++) pts.push([c[i * 2], c[i * 2 + 1]])
    const s = speed(ed, now)
    const isLive = s.source === 'live' || s.source === 'recent'
    features.push({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: simplify(pts, 0.0003).map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)]) },
      properties: { r: G.g.refs[e.ref[ed]], c: e.cls[ed], k: isLive ? congestionOf(s.kmh, e.kmh[ed]) : 0, v: isLive ? Math.round(s.kmh ?? 0) : null, lim: e.kmh[ed], len: e.len[ed] },
    })
  }
  // 交流道（含系統交流道）
  for (const [k, name] of Object.entries(G.g.junctions)) {
    const [lon, lat] = G.g.nodes[Number(k)]
    features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: { j: name, sys: /系統|轉接/.test(name) ? 1 : 0 } } as never)
  }
  return Response.json(
    { type: 'FeatureCollection', live, features },
    { headers: { 'cache-control': `public, s-maxage=${live.state === 'live' ? 60 : 300}, stale-while-revalidate=300` } },
  )
}

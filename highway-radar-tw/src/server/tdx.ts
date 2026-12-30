import 'server-only'
import { haversine } from '@/lib/graph/format'
import type { Graph, SpeedProvider, SpeedSample } from '@/lib/graph/router'
import { UA } from './fetchx'
import { parseMile, safeStreamUrl, type Camera } from '@/lib/cctv'

/**
 * 交通部 TDX 運輸資料流通服務（需免費會員 Client ID／Secret，放在 Vercel 環境變數）
 *   TDX_CLIENT_ID、TDX_CLIENT_SECRET
 * 沒有設定金鑰時，所有即時功能回傳「未設定」，App 改用速限估算並清楚標示。
 */
const BASE = 'https://tdx.transportdata.tw/api/basic'
const TOKEN_URL = 'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token'

export const tdxConfigured = () => !!(process.env.TDX_CLIENT_ID && process.env.TDX_CLIENT_SECRET)

let token: { value: string; exp: number } | undefined
async function getToken(): Promise<string> {
  if (token && Date.now() < token.exp - 60_000) return token.value
  const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: process.env.TDX_CLIENT_ID!, client_secret: process.env.TDX_CLIENT_SECRET! })
  const r = await fetch(TOKEN_URL, { method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded', 'User-Agent': UA }, signal: AbortSignal.timeout(10000), cache: 'no-store' })
  if (!r.ok) throw new Error(`TDX 金鑰驗證失敗（HTTP ${r.status}）`)
  const j = (await r.json()) as { access_token: string; expires_in: number }
  token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 }
  return token.value
}

/** 只允許程式內固定的 TDX 路徑（不是任意網址代理） */
export const TDX_PATHS = {
  live: '/v2/Road/Traffic/Live/Freeway',
  section: '/v2/Road/Traffic/Section/Freeway',
  shape: '/v2/Road/Traffic/SectionShape/Freeway',
  cctv: '/v2/Road/Traffic/CCTV/Freeway',
  highwayNews: '/v2/Road/Traffic/Live/News/Highway',
} as const

/** 診斷用：最新消息可能的路徑（固定清單） */
export const NEWS_PROBE = ['/v2/Road/Traffic/Live/News/Freeway', '/v2/Road/Traffic/News/Freeway', '/v2/Road/Traffic/Live/News/Highway', '/v2/Road/Traffic/News/Highway', '/v2/Road/Traffic/Live/Event/Freeway'] as const

async function tdxGet<T>(path: (typeof TDX_PATHS)[keyof typeof TDX_PATHS] | (typeof NEWS_PROBE)[number]): Promise<T> {
  for (let i = 0; i < 2; i++) {
    const r = await fetch(`${BASE}${path}?$format=JSON`, { headers: { authorization: `Bearer ${await getToken()}`, 'User-Agent': UA, 'Accept-Encoding': 'gzip' }, signal: AbortSignal.timeout(15000), cache: 'no-store' })
    if (r.status === 401) {
      token = undefined
      continue
    }
    if (r.status === 429) throw new Error('TDX 呼叫次數已達上限，請稍後再試')
    if (!r.ok) throw new Error(`TDX HTTP ${r.status}`)
    return (await r.json()) as T
  }
  throw new Error('TDX 金鑰無效')
}

// ── 欄位（依 TDX v2 文件；實際欄位於取得金鑰後驗證，見 DATA_SOURCES.md）────────────────
export interface LiveRow {
  SectionID: string
  TravelTime?: number
  TravelSpeed?: number
  CongestionLevelID?: string | number
  CongestionLevel?: string
  DataCollectTime?: string
}
export interface SectionRow {
  SectionID: string
  SectionName?: string
  RoadID?: string
  RoadName?: string
  RoadDirection?: string
  SectionLength?: number
  SpeedLimit?: number
  RoadSection?: { Start?: string; End?: string }
  SectionMile?: { StartKM?: string; EndKM?: string }
}
export interface ShapeRow {
  SectionID: string
  Geometry?: string
}
export interface CctvRow {
  CCTVID: string
  VideoStreamURL?: string
  VideoImageURL?: string
  PositionLon?: number
  PositionLat?: number
  RoadName?: string
  RoadDirection?: string
  LocationMile?: string
  SurveillanceDescription?: string
  RoadSection?: { Start?: string; End?: string }
}

/** WKT LINESTRING / MULTILINESTRING → 座標陣列 */
export function parseWkt(w?: string): [number, number][] {
  if (!w) return []
  return [...w.matchAll(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])] as [number, number])
}

const bearing = (a: [number, number], b: [number, number]) => {
  const r = Math.PI / 180
  const y = Math.sin((b[0] - a[0]) * r) * Math.cos(b[1] * r)
  const x = Math.cos(a[1] * r) * Math.sin(b[1] * r) - Math.sin(a[1] * r) * Math.cos(b[1] * r) * Math.cos((b[0] - a[0]) * r)
  return (Math.atan2(y, x) / r + 360) % 360
}
const angleDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)

/**
 * 把 TDX 路段（含方向）對應到路網的有向主線邊：
 * 邊的中點距路段形狀 80 公尺內、行進方位相差 45 度內，才算同一路段同一方向。
 */
export function matchSections(G: Graph, shapes: ShapeRow[]): Map<number, string> {
  const cell = 0.01
  const grid = new Map<string, { id: string; a: [number, number]; b: [number, number] }[]>()
  for (const s of shapes) {
    const pts = parseWkt(s.Geometry)
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]
      const b = pts[i]
      const key = `${Math.floor((a[0] + b[0]) / 2 / cell)},${Math.floor((a[1] + b[1]) / 2 / cell)}`
      ;(grid.get(key) ?? grid.set(key, []).get(key)!).push({ id: s.SectionID, a, b })
    }
  }
  const e = G.g.edges
  const c = G.g.coords
  const out = new Map<number, string>()
  /** 找 p 附近、方向一致（45 度內）、80 公尺內最近的 TDX 路段 */
  const near = (p: [number, number], br: number) => {
    let best = 80
    let id: string | undefined
    const cx = Math.floor(p[0] / cell)
    const cy = Math.floor(p[1] / cell)
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const seg of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
          if (angleDiff(bearing(seg.a, seg.b), br) > 45) continue
          const d = pointSegM(p, seg.a, seg.b)
          if (d < best) {
            best = d
            id = seg.id
          }
        }
    return id
  }
  for (let ed = 0; ed < G.m; ed++) {
    if (e.cls[ed] !== 0) continue // 只對應國道主線
    // 沿著實際道路形狀取樣（不是兩端點連線的中點：彎道、山區、長隧道的連線中點會偏離道路），
    // 每個取樣點用所在小段的行進方位比對，最後多數決
    const g0 = e.g0[ed]
    const n = e.g1[ed] - g0
    const votes = new Map<string, number>()
    const samples = Math.min(n - 1, 7)
    for (let k = 0; k < samples; k++) {
      const i = g0 + Math.floor(((k + 0.5) * (n - 1)) / samples)
      const a: [number, number] = [c[i * 2], c[i * 2 + 1]]
      const b: [number, number] = [c[i * 2 + 2], c[i * 2 + 3]]
      const id = near([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], bearing(a, b))
      if (id) votes.set(id, (votes.get(id) ?? 0) + 1)
    }
    let top: string | undefined
    let topV = 0
    for (const [id, v] of votes) if (v > topV) [top, topV] = [id, v]
    if (top) out.set(ed, top)
  }
  return out
}

function pointSegM(p: [number, number], a: [number, number], b: [number, number]) {
  const k = Math.cos((p[1] * Math.PI) / 180)
  const ax = (a[0] - p[0]) * k
  const ay = a[1] - p[1]
  const bx = (b[0] - p[0]) * k
  const by = b[1] - p[1]
  const dx = bx - ax
  const dy = by - ay
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
  return haversine(p, [p[0] + (ax + t * dx) / k, p[1] + ay + t * dy])
}

// ── 快取：路段與形狀每天、即時每分鐘 ────────────────────────────────
let staticCache: { at: number; sections: SectionRow[]; edgeSection: Map<number, string> } | undefined
let liveCache: { at: number; updateTime?: string; rows: Map<string, LiveRow> } | undefined
let liveInflight: Promise<typeof liveCache> | undefined

export async function tdxStatic(G: Graph) {
  if (staticCache && Date.now() - staticCache.at < 24 * 3600_000) return staticCache
  const [sec, shp] = await Promise.all([tdxGet<{ Sections?: SectionRow[] }>(TDX_PATHS.section), tdxGet<{ SectionShapes?: ShapeRow[] }>(TDX_PATHS.shape)])
  staticCache = { at: Date.now(), sections: sec.Sections ?? [], edgeSection: matchSections(G, shp.SectionShapes ?? []) }
  return staticCache
}

export async function tdxLive() {
  if (liveCache && Date.now() - liveCache.at < 60_000) return liveCache
  liveInflight ??= tdxGet<{ UpdateTime?: string; LiveTraffics?: LiveRow[] }>(TDX_PATHS.live)
    .then((j) => (liveCache = { at: Date.now(), updateTime: j.UpdateTime, rows: new Map((j.LiveTraffics ?? []).map((r) => [r.SectionID, r])) }))
    .finally(() => (liveInflight = undefined))
  return liveInflight
}

/** 即時車速是否可用（TravelSpeed 為 -99 等異常值時不可用） */
export const validSpeed = (v?: number) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 150

/**
 * 時間相依車速：
 * - 預計 20 分鐘內進入的路段：用即時車速
 * - 更晚抵達的路段：即時車速影響力逐漸降低（時間常數 45 分鐘），往速限回歸；標示為「近期推估」
 * 第一版沒有歷史同期資料，因此遠期路段的可信度標示為低。
 */
export function liveProvider(G: Graph, edgeSection: Map<number, string>, live: Map<string, LiveRow>, dataAt: number): SpeedProvider {
  return (ed, enterAt): SpeedSample => {
    const limit = G.g.edges.kmh[ed]
    const sid = edgeSection.get(ed)
    const row = sid ? live.get(sid) : undefined
    if (!row || !validSpeed(row.TravelSpeed)) return { kmh: limit, source: 'limit' }
    const dt = Math.max(0, enterAt - dataAt) / 60000
    const lv = Number(row.CongestionLevelID)
    if (dt <= 20) return { kmh: row.TravelSpeed!, source: 'live', at: dataAt, level: Number.isFinite(lv) ? lv : undefined }
    const w = Math.exp(-(dt - 20) / 45)
    return { kmh: w * row.TravelSpeed! + (1 - w) * limit, source: 'recent', at: dataAt }
  }
}

/**
 * 診斷（只回傳統計，不含金鑰）：每條國道每個方向的 TDX 路段數、有形狀、有有效即時車速、成功對應到路網的數量，
 * 以及未對應路段的距離與方位差，用來找出對應率偏低的原因。
 */
export async function tdxDiag(G: Graph, road?: string) {
  const [sec, shp, live] = await Promise.all([
    tdxGet<{ Sections?: SectionRow[] }>(TDX_PATHS.section),
    tdxGet<{ SectionShapes?: ShapeRow[] }>(TDX_PATHS.shape),
    tdxLive(),
  ])
  const shapes = shp.SectionShapes ?? []
  const shapeOf = new Map(shapes.map((s) => [s.SectionID, parseWkt(s.Geometry)]))
  const matched = matchSections(G, shapes)
  const edgesPer = new Map<string, number>()
  for (const id of matched.values()) edgesPer.set(id, (edgesPer.get(id) ?? 0) + 1)
  const e = G.g.edges
  const c = G.g.coords
  /** 某點附近最近的國道主線邊：距離、方位差、所屬道路 */
  const nearest = (p: [number, number], br: number) => {
    let best = { m: Infinity, dAng: 0, ref: '', cls: -1 }
    for (let ed = 0; ed < G.m; ed++) {
      if (e.cls[ed] !== 0 && e.cls[ed] !== 1) continue
      const s0 = e.g0[ed]
      const s1 = e.g1[ed] - 1
      const a: [number, number] = [c[s0 * 2], c[s0 * 2 + 1]]
      const b: [number, number] = [c[s1 * 2], c[s1 * 2 + 1]]
      if (Math.abs(a[1] - p[1]) > 0.05 || Math.abs(a[0] - p[0]) > 0.05) continue
      const m = pointSegM(p, a, b)
      if (m < best.m) best = { m: Math.round(m), dAng: Math.round(angleDiff(bearing(a, b), br)), ref: G.g.refs[e.ref[ed]], cls: e.cls[ed] }
    }
    return best
  }
  const groups = new Map<string, { sections: number; withShape: number; withLive: number; matched: number; liveAndMatched: number; km: number; liveKm: number; unmatched: unknown[] }>()
  for (const s of sec.Sections ?? []) {
    const k = `${s.RoadName ?? s.RoadID}｜${s.RoadDirection ?? ''}`
    if (road && !k.includes(road)) continue
    const g = groups.get(k) ?? { sections: 0, withShape: 0, withLive: 0, matched: 0, liveAndMatched: 0, km: 0, liveKm: 0, unmatched: [] }
    groups.set(k, g)
    const pts = shapeOf.get(s.SectionID) ?? []
    const lv = live?.rows.get(s.SectionID)
    const hasLive = validSpeed(lv?.TravelSpeed)
    const km = s.SectionLength ?? 0
    g.sections++
    g.km += km
    if (pts.length >= 2) g.withShape++
    if (hasLive) {
      g.withLive++
      g.liveKm += km
    }
    if (edgesPer.has(s.SectionID)) {
      g.matched++
      if (hasLive) g.liveAndMatched++
    } else if (road && g.unmatched.length < 12) {
      const mid = pts[Math.floor(pts.length / 2)]
      const br = pts.length >= 2 ? bearing(pts[0], pts.at(-1)!) : 0
      g.unmatched.push({ id: s.SectionID, name: s.SectionName, km, shapePts: pts.length, live: lv?.TravelSpeed ?? null, nearest: mid ? nearest(mid, br) : null })
    }
  }
  const osm = new Map<string, [number, number]>()
  for (let ed = 0; ed < G.m; ed++) {
    if (e.cls[ed] !== 0) continue
    const r = G.g.refs[e.ref[ed]]
    const v = osm.get(r) ?? [0, 0]
    v[0] += e.len[ed]
    const sid = matched.get(ed)
    if (sid && validSpeed(live?.rows.get(sid)?.TravelSpeed)) v[1] += e.len[ed]
    osm.set(r, v)
  }
  const osmCoverage = Object.fromEntries([...osm].filter(([r]) => r.startsWith('國道')).map(([r, [t, l]]) => [r, `${Math.round(t / 1000)} km，${Math.round((100 * l) / t)}%`]))
  return {
    osmCoverage,
    sections: sec.Sections?.length ?? 0,
    shapes: shapes.length,
    liveRows: live?.rows.size ?? 0,
    sampleLive: road ? [...(live?.rows.values() ?? [])].slice(0, 2) : undefined,
    sampleSection: road ? (sec.Sections ?? []).find((s) => `${s.RoadName}`.includes(road)) : undefined,
    roads: Object.fromEntries([...groups].map(([k, g]) => [k, { ...g, km: Math.round(g.km), liveKm: Math.round(g.liveKm) }])),
  }
}

/** 診斷：監視器資料格式（筆數、影像網址主機與協定統計、範例） */
export async function tdxCctvDiag() {
  const j = await tdxGet<{ CCTVs?: CctvRow[] }>(TDX_PATHS.cctv)
  const rows = j.CCTVs ?? []
  const hosts = new Map<string, number>()
  for (const r of rows) {
    for (const u of [r.VideoStreamURL, r.VideoImageURL]) {
      if (!u) continue
      let k = 'invalid'
      try {
        const x = new URL(u)
        k = `${x.protocol}//${x.host}${x.pathname.replace(/[^/]+$/, '')}`
      } catch {}
      hosts.set(k, (hosts.get(k) ?? 0) + 1)
    }
  }
  return { keys: Object.keys(j), count: rows.length, hosts: Object.fromEntries(hosts), sample: rows.slice(0, 3), sample5: rows.filter((r) => `${r.RoadName}`.includes('5')).slice(0, 2) }
}

// ── 監視器清單（每天更新一次；只回傳安全的影像網址）──────────────────
let cctvCache: { at: number; updateTime?: string; cameras: Camera[] } | undefined
export async function tdxCctv() {
  if (cctvCache && Date.now() - cctvCache.at < 24 * 3600_000) return cctvCache
  const j = await tdxGet<{ UpdateTime?: string; CCTVs?: CctvRow[] }>(TDX_PATHS.cctv)
  const cameras: Camera[] = []
  for (const r of j.CCTVs ?? []) {
    const url = safeStreamUrl(r.VideoStreamURL)
    if (!url || !Number.isFinite(r.PositionLon) || !Number.isFinite(r.PositionLat)) continue
    const sec = r.RoadSection as { Start?: string; End?: string } | undefined
    cameras.push({
      id: r.CCTVID,
      lon: +r.PositionLon!.toFixed(6),
      lat: +r.PositionLat!.toFixed(6),
      road: r.RoadName ?? '',
      dir: r.RoadDirection ?? '',
      km: parseMile(r.LocationMile),
      mile: r.LocationMile ?? '',
      section: sec?.Start && sec?.End ? `${sec.Start}→${sec.End}` : (r.SurveillanceDescription ?? ''),
      url,
    })
  }
  cctvCache = { at: Date.now(), updateTime: j.UpdateTime, cameras }
  return cctvCache
}

/** 診斷：最新消息端點（狀態、欄位、前幾筆標題） */
export async function tdxNewsDiag() {
  const out: Record<string, unknown> = {}
  for (const p of NEWS_PROBE) {
    try {
      const j = await tdxGet<Record<string, unknown>>(p)
      const arr = Object.values(j).find(Array.isArray) as Record<string, unknown>[] | undefined
      out[p] = { ok: true, count: arr?.length, fields: [...new Set((arr ?? []).flatMap((x) => Object.keys(x)))], items: p.endsWith('Freeway') ? arr?.map((x) => ({ t: x.Title, c: x.NewsCategory, d: typeof x.Description === 'string' ? x.Description.slice(0, 160) : undefined, u: x.NewsURL, at: x.PublishTime, s: x.StartTime, e: x.EndTime })) : arr?.filter((x) => /高乘載|匝道/.test(`${x.Title}${x.Description}`)).slice(0, 3) }
    } catch (e) {
      out[p] = { ok: false, error: (e as Error).message }
    }
  }
  return out
}

/** 公路局（省道、快速公路）最新消息 */
export async function tdxHighwayNews() {
  const j = await tdxGet<{ Newses?: { NewsID?: string; Title?: string; Description?: string; PublishTime?: string }[] }>(TDX_PATHS.highwayNews)
  return j.Newses ?? []
}

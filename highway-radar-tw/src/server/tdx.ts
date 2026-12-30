import 'server-only'
import { haversine } from '@/lib/graph/format'
import type { Graph, SpeedProvider, SpeedSample } from '@/lib/graph/router'
import { UA } from './fetchx'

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
} as const

async function tdxGet<T>(path: (typeof TDX_PATHS)[keyof typeof TDX_PATHS]): Promise<T> {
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
  const out = new Map<number, string>()
  for (let ed = 0; ed < G.m; ed++) {
    if (e.cls[ed] !== 0) continue // 只對應國道主線
    const c = G.g.coords
    const s0 = e.g0[ed]
    const s1 = e.g1[ed] - 1
    const p0: [number, number] = [c[s0 * 2], c[s0 * 2 + 1]]
    const p1: [number, number] = [c[s1 * 2], c[s1 * 2 + 1]]
    const mid: [number, number] = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2]
    const br = bearing(p0, p1)
    let best = 80
    let id: string | undefined
    const cx = Math.floor(mid[0] / cell)
    const cy = Math.floor(mid[1] / cell)
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const seg of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
          if (angleDiff(bearing(seg.a, seg.b), br) > 45) continue
          const d = pointSegM(mid, seg.a, seg.b)
          if (d < best) {
            best = d
            id = seg.id
          }
        }
    if (id) out.set(ed, id)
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

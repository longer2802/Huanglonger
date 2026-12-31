/**
 * 即時導航的計算（純函式，前端與測試共用）：
 * 目前位置在路線上的進度、下一個動作（轉換國道／下交流道）、是否偏離路線、要不要換路線。
 * 本 App 只做國道與快速公路這一層的導航；一般道路的轉彎請依路標或其他地圖。
 */
import type { RouteOut } from './types'

export type LL = [number, number] // [經度, 緯度]
const R = 6371008.8
const rad = Math.PI / 180

/** 以第一點為原點的平面公尺座標（台灣範圍內誤差很小） */
function proj(o: LL) {
  const kx = Math.cos(o[1] * rad) * R * rad
  const ky = R * rad
  return (p: LL): [number, number] => [(p[0] - o[0]) * kx, (p[1] - o[1]) * ky]
}

export interface Progress {
  /** 與路線的距離（公尺） */
  offM: number
  /** 沿路線已走的距離（公尺） */
  alongM: number
  totalM: number
}

/** 把位置投影到路線折線上 */
export function progress(line: LL[], p: LL): Progress {
  if (line.length < 2) return { offM: Infinity, alongM: 0, totalM: 0 }
  const P = proj(line[0])
  const q = P(p)
  let acc = 0
  let best = { offM: Infinity, alongM: 0 }
  let prev = P(line[0])
  for (let i = 1; i < line.length; i++) {
    const cur = P(line[i])
    const dx = cur[0] - prev[0]
    const dy = cur[1] - prev[1]
    const L2 = dx * dx + dy * dy
    const L = Math.sqrt(L2)
    const t = L2 ? Math.max(0, Math.min(1, ((q[0] - prev[0]) * dx + (q[1] - prev[1]) * dy) / L2)) : 0
    const off = Math.hypot(prev[0] + dx * t - q[0], prev[1] + dy * t - q[1])
    if (off < best.offM) best = { offM: off, alongM: acc + L * t }
    acc += L
    prev = cur
  }
  return { ...best, totalM: acc }
}

export interface Maneuver {
  id: string
  kind: 'transfer' | 'exit'
  /** 在路線上的位置（公尺） */
  atM: number
  title: string
  road?: string
}

/** 路線上要做的動作：每個轉換點、最後的下交流道 */
export function maneuvers(r: RouteOut): Maneuver[] {
  const out: Maneuver[] = r.transfers.map((t, i) => ({
    id: `t${i}-${t.at}`,
    kind: 'transfer' as const,
    atM: progress(r.geometry, [t.lon, t.lat]).alongM,
    title: `在 ${t.at} 轉 ${t.to.replace(/^國道(.+)號$/, '國$1').replace(/^台(.+)線$/, '台$1')}`,
    road: t.to,
  }))
  out.push({ id: `x-${r.exit.name ?? ''}`, kind: 'exit', atM: progress(r.geometry, [r.exit.lon, r.exit.lat]).alongM, title: `在 ${r.exit.name ?? '出口'} 下國道` })
  return out.sort((a, b) => a.atM - b.atM)
}

export const next = (list: Maneuver[], alongM: number) => list.find((m) => m.atM > alongM - 50)

/** 目前所在的道路（依路段長度換算到路線上的位置） */
export function roadAt(r: RouteOut, alongM: number, totalM: number): string | undefined {
  const segs = r.segments.filter((s) => !s.isRamp)
  const sum = segs.reduce((a, s) => a + s.km, 0) * 1000
  if (!sum || !totalM) return segs[0]?.road
  let acc = 0
  for (const s of segs) {
    acc += s.km * 1000 * (totalM / sum)
    if (alongM <= acc) return s.road
  }
  return segs.at(-1)?.road
}

/** 從目前道路開始還要走的道路序列（用來在重新規劃的結果裡找「繼續原路線」那一條） */
export function remainingRoads(r: RouteOut, current: string | undefined): string[] {
  const i = current ? r.roads.indexOf(current) : -1
  return i >= 0 ? r.roads.slice(i) : r.roads
}

export type Phase = 'access' | 'freeway' | 'egress' | 'arrived'

/**
 * 偏離路線判斷：已經上過路線之後，連續 3 次定位都離路線 200 公尺以上（扣掉定位誤差）才算偏離，
 * 避免高架、隧道或定位飄移誤判。還沒上國道（前往入口）的階段不判斷偏離，改用定期重新規劃。
 */
export class OffRoute {
  private bad = 0
  onRoute = false
  update(offM: number, accuracyM: number): boolean {
    const off = offM - Math.min(accuracyM, 100)
    if (offM < 80) this.onRoute = true
    this.bad = this.onRoute && off > 200 ? this.bad + 1 : 0
    return this.bad >= 3
  }
  reset() {
    this.bad = 0
    this.onRoute = false
  }
}

/** 定期依最新路況重新規劃的間隔 */
export const REPLAN_MS = 3 * 60_000

/** 改走新路線的門檻：比繼續原路線快 5 分鐘以上才建議改道（避免頻繁變換） */
export const SWITCH_MIN = 5

export interface Decision {
  route: RouteOut
  switched: boolean
  savingMin: number
}

/**
 * 重新規劃後怎麼選：
 * - 偏離路線：直接用新的推薦路線
 * - 定期更新：找到「繼續原路線」的候選；推薦路線比它快 SWITCH_MIN 分鐘以上才換，否則只更新時間
 */
export function decide(routes: RouteOut[], recommendId: string, keepRoads: string[], offRoute: boolean): Decision {
  const rec = routes.find((r) => r.id === recommendId) ?? routes[0]
  if (offRoute) return { route: rec, switched: true, savingMin: 0 }
  const same = routes.find((r) => r.roads.join('>') === keepRoads.join('>'))
  if (!same) return { route: rec, switched: rec.roads.join('>') !== keepRoads.join('>'), savingMin: 0 }
  const saving = (same.arriveAt - rec.arriveAt) / 60000
  if (rec.id !== same.id && saving >= SWITCH_MIN) return { route: rec, switched: true, savingMin: saving }
  return { route: same, switched: false, savingMin: 0 }
}

/** 由兩次定位算行進方向（度，正北為 0） */
export function headingOf(a: LL, b: LL): number {
  const y = Math.sin((b[0] - a[0]) * rad) * Math.cos(b[1] * rad)
  const x = Math.cos(a[1] * rad) * Math.sin(b[1] * rad) - Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((b[0] - a[0]) * rad)
  return (Math.atan2(y, x) / rad + 360) % 360
}

export const distM = (a: LL, b: LL) => {
  const s = Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)))
}

/** 「12.3 公里」「800 公尺」 */
export const distLabel = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} 公里` : `${Math.max(0, Math.round(m / 50) * 50)} 公尺`)

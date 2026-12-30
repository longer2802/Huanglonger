/** 國道先知有向道路圖的檔案格式與共用小工具（伺服器、前端、預處理共用） */

export const CLASS = ['motorway', 'motorway_link', 'trunk', 'trunk_link'] as const
export type RoadClass = (typeof CLASS)[number]
export const isLink = (cls: number) => cls === 1 || cls === 3

export interface GraphFile {
  meta: { source: string; builtAt: string; osmWays: number; note: string }
  /** 道路名稱表，例如「國道1號」「台61線」「匝道」 */
  refs: string[]
  /** 節點座標 [經度, 緯度] */
  nodes: [number, number][]
  /** 交流道節點名稱（節點編號 → 名稱） */
  junctions: Record<number, string>
  /** 有向邊（欄位分開存，檔案較小）：起點、終點、長度（公尺）、道路等級、道路名稱、速限估算（km/h）、OSM way、幾何範圍 */
  edges: { from: number[]; to: number[]; len: number[]; cls: number[]; ref: number[]; kmh: number[]; way: number[]; g0: number[]; g1: number[] }
  /** 所有邊的簡化幾何，攤平成 [經度, 緯度, 經度, 緯度, …] */
  coords: number[]
}

/** OSM ref → 台灣慣用道路名稱 */
export function refLabel(highway: string, ref?: string, name?: string): string {
  const first = ref?.split(';')[0]?.trim()
  if (highway === 'motorway' || highway === 'motorway_link') {
    if (highway === 'motorway' && first && /^\d+[甲乙]?$/.test(first)) return `國道${first}號`
    if (highway === 'motorway' && name) return name
    return highway === 'motorway_link' ? '匝道' : '國道'
  }
  if (highway === 'trunk' && first) {
    if (/^\d+[甲乙]?$/.test(first)) return `台${first}線`
    return first
  }
  if (highway === 'trunk' && name) return name
  return highway === 'trunk_link' ? '快速公路匝道' : '快速公路'
}

/** 簡稱：國道1號 → 國1、台61線 → 台61 */
export const shortRef = (label: string) => label.replace(/^國道(.+)號$/, '國$1').replace(/^台(.+)線$/, '台$1')

const R = 6371008.8
export function haversine(a: readonly [number, number] | number[], b: readonly [number, number] | number[]): number {
  const toRad = Math.PI / 180
  const dLat = (b[1] - a[1]) * toRad
  const dLon = (b[0] - a[0]) * toRad
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toRad) * Math.cos(b[1] * toRad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)))
}

/** Douglas–Peucker 簡化折線（tol 單位：度） */
export function simplify(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length <= 2) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length) {
    const [s, e] = stack.pop()!
    const [x1, y1] = pts[s]
    const [x2, y2] = pts[e]
    const dx = x2 - x1
    const dy = y2 - y1
    const d2 = dx * dx + dy * dy
    let best = -1
    let bi = -1
    for (let i = s + 1; i < e; i++) {
      const [x, y] = pts[i]
      let t = d2 ? ((x - x1) * dx + (y - y1) * dy) / d2 : 0
      t = Math.max(0, Math.min(1, t))
      const px = x1 + t * dx - x
      const py = y1 + t * dy - y
      const dd = px * px + py * py
      if (dd > best) {
        best = dd
        bi = i
      }
    }
    if (bi > 0 && best > tol * tol) {
      keep[bi] = 1
      stack.push([s, bi], [bi, e])
    }
  }
  return pts.filter((_, i) => keep[i])
}

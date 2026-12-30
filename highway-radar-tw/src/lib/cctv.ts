/** 國道監視器（資料：TDX CCTV/Freeway；影像由使用者的瀏覽器直接向高公局讀取） */
export interface Camera {
  id: string
  lon: number
  lat: number
  road: string
  dir: string
  /** 里程（公里） */
  km: number
  mile: string
  section: string
  url: string
}

export const DIR_LABEL: Record<string, string> = { N: '北向', S: '南向', E: '東向', W: '西向' }

/** 只接受高公局監視器主機的 HTTPS 影像網址；其他一律丟棄，避免顯示來路不明的內容 */
const ALLOWED = /^(cctvn|cctvn5|cctvc|cctvs)\.freeway\.gov\.tw$/
export function safeStreamUrl(u?: string): string | null {
  if (!u) return null
  try {
    const x = new URL(u)
    if (x.protocol === 'http:' && ALLOWED.test(x.hostname)) x.protocol = 'https:'
    return x.protocol === 'https:' && ALLOWED.test(x.hostname) ? x.toString() : null
  } catch {
    return null
  }
}

/** "12K+345" → 12.345 */
export function parseMile(m?: string): number {
  const r = m?.match(/(\d+)\s*K\s*\+\s*(\d+)/i)
  return r ? Number(r[1]) + Number(r[2]) / 1000 : NaN
}

const R = 6371000
export function distM(a: [number, number], b: [number, number]) {
  const k = Math.PI / 180
  const x = (b[0] - a[0]) * k * Math.cos(((a[1] + b[1]) / 2) * k)
  const y = (b[1] - a[1]) * k
  return Math.sqrt(x * x + y * y) * R
}

/** 點選路段時：同一條國道、3 公里內最近的監視器（兩個方向都列，方向寫在標籤上） */
export function nearbyCameras(list: Camera[], p: [number, number], road?: string, maxM = 3000, k = 6) {
  return list
    // 高架道路的監視器道路名稱是「國道1號五股楊梅高架道路」等，用開頭比對
    .filter((c) => !road || c.road === road || (c.road.startsWith(road) && !/^\d/.test(c.road.slice(road.length))))
    .map((c) => ({ c, m: distM(p, [c.lon, c.lat]) }))
    .filter((x) => x.m <= maxM)
    .sort((a, b) => a.m - b.m)
    .slice(0, k)
}

/** 同一條國道、同方向，依里程排序的前／後一支 */
export function neighbor(list: Camera[], cam: Camera, step: 1 | -1): Camera | undefined {
  const same = list.filter((c) => c.road === cam.road && c.dir === cam.dir && Number.isFinite(c.km)).sort((a, b) => a.km - b.km)
  const i = same.findIndex((c) => c.id === cam.id)
  return i < 0 ? undefined : same[i + step]
}

const sameRoad = (c: Camera, road: string) => c.road === road || (c.road.startsWith(road) && !/^\d/.test(c.road.slice(road.length)))

/** 行進方向（以路段起點到終點的大致方位判斷：南北向或東西向） */
export function travelDir(line: [number, number][]): 'N' | 'S' | 'E' | 'W' | null {
  if (line.length < 2) return null
  const [a, b] = [line[0], line[line.length - 1]]
  const dx = (b[0] - a[0]) * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180)
  const dy = b[1] - a[1]
  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return null
  return Math.abs(dy) >= Math.abs(dx) ? (dy > 0 ? 'N' : 'S') : dx > 0 ? 'E' : 'W'
}

/** 點到折線的最短距離（公尺）與沿線位置（公尺） */
function project(line: [number, number][], p: [number, number]) {
  let best = Infinity
  let along = 0
  let acc = 0
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]
    const b = line[i + 1]
    const seg = distM(a, b)
    // 在局部平面上投影
    const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180)
    const vx = (b[0] - a[0]) * k
    const vy = b[1] - a[1]
    const wx = (p[0] - a[0]) * k
    const wy = p[1] - a[1]
    const L = vx * vx + vy * vy
    const t = L ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / L)) : 0
    const q: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    const d = distM(p, q)
    if (d < best) {
      best = d
      along = acc + seg * t
    }
    acc += seg
  }
  return { d: best, along }
}

/**
 * 路線上某一段沿途的監視器：同一條國道、距離路線 400 公尺內，依行進順序排列。
 * 有行進方向的監視器時只列同方向（例如南下只列南向），沒有的話才列全部。
 */
export function camerasAlong(list: Camera[], line: [number, number][] | undefined, road: string, maxM = 400): { c: Camera; along: number; sameDir: boolean }[] {
  if (!line || line.length < 2) return []
  const dir = travelDir(line)
  const hits = list
    .filter((c) => sameRoad(c, road))
    .map((c) => ({ c, ...project(line, [c.lon, c.lat]) }))
    .filter((x) => x.d <= maxM)
  const same = hits.filter((x) => x.c.dir === dir)
  const use = same.length ? same : hits
  return use.sort((a, b) => a.along - b.along).map((x) => ({ c: x.c, along: x.along, sameDir: x.c.dir === dir }))
}

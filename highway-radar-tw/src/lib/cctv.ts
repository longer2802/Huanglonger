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

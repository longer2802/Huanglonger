/** 兩點距離（公尺，Haversine） */
export function distance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371008.8
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)))
}

/** 降低精度：送給第三方 API 前把座標四捨五入（3 位小數約 110 公尺） */
export const coarse = (v: number, digits = 3) => Math.round(v * 10 ** digits) / 10 ** digits

/** 經度正規化到 -180~180（跨換日線） */
export const wrapLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180

export const validLatLon = (lat: number, lon: number) => Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} 公尺`
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} 公里`
}

export function localDate(ts: number, tz?: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ts)
  } catch {
    return new Date(ts).toISOString().slice(0, 10)
  }
}

export const deviceTZ = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

/**
 * 外部導航交接（Google Maps 官方 Maps URLs、Apple 地圖）
 * - Google Maps：https://developers.google.com/maps/documentation/urls/get-started
 *   途經點以「|」分隔；手機版瀏覽器／App 能接受的途經點較少，本 App 最多帶 3 個
 * - Apple 地圖網址不支援途經點，只能帶起終點
 * 外部導航會自行重新規劃，不保證與本 App 推薦路線完全相同。
 */
export const MAX_WAYPOINTS = 3

export interface LatLon {
  lat: number
  lon: number
}
const ll = (p: LatLon) => `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`

export function googleMapsUrl(origin: LatLon, dest: LatLon, waypoints: LatLon[] = []): string {
  const q = new URLSearchParams({ api: '1', origin: ll(origin), destination: ll(dest), travelmode: 'driving' })
  const w = waypoints.slice(0, MAX_WAYPOINTS)
  if (w.length) q.set('waypoints', w.map(ll).join('|'))
  return `https://www.google.com/maps/dir/?${q.toString()}`
}

export function appleMapsUrl(origin: LatLon, dest: LatLon): string {
  return `https://maps.apple.com/?${new URLSearchParams({ saddr: ll(origin), daddr: ll(dest), dirflg: 'd' }).toString()}`
}

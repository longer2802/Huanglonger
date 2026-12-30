import 'server-only'
import { fetchJSON, memo } from './fetchx'

export interface Place {
  name: string
  detail: string
  lat: number
  lon: number
}
/**
 * 地址／地標搜尋：OpenStreetMap Nominatim（免金鑰；官方政策每秒最多 1 次、需標明 App）。
 * 伺服器端快取 1 天，避免重複查詢；只查台灣。
 */
const cache = memo<Place[]>(24 * 3600 * 1000)
let lastCall = 0
export async function geocode(q: string): Promise<Place[]> {
  const key = q.trim().toLowerCase()
  return cache(key, async () => {
    const wait = lastCall + 1100 - Date.now()
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    lastCall = Date.now()
    const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: 'jsonv2', countrycodes: 'tw', limit: '6', 'accept-language': 'zh-TW', addressdetails: '0' })}`
    const r = await fetchJSON<{ name: string; display_name: string; lat: string; lon: string }[]>(url, { timeoutMs: 8000 })
    return r.map((x) => ({ name: x.name || x.display_name.split(',')[0], detail: x.display_name.split(',').slice(0, 4).join(','), lat: +x.lat, lon: +x.lon }))
  })
}

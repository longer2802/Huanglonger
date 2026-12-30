import 'server-only'
import { fetchJSON, memo } from './fetchx'
import { mergePlaces, splitCity, twAddress, type Place } from '@/lib/placeSearch'

export type { Place }

/**
 * 地址／地標搜尋（免費、免金鑰，都是 OpenStreetMap 資料）：
 * 1. Nominatim：地址、地標（官方政策每秒最多 1 次、需標明 App）
 * 2. Photon（komoot）：名稱開頭比對，例如「瓦城」也找得到「瓦城泰國料理」各分店
 * 輸入開頭有縣市（高雄瓦城）時，只在該縣市範圍內找。伺服器端快取 1 天。
 */
const cache = memo<Place[]>(24 * 3600 * 1000)
let lastCall = 0

type NomRow = { name: string; display_name: string; lat: string; lon: string; address?: Record<string, string> }
async function nominatim(q: string, box?: [number, number, number, number]): Promise<Place[]> {
  const wait = lastCall + 1100 - Date.now()
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  lastCall = Date.now()
  const p = new URLSearchParams({ q, format: 'jsonv2', countrycodes: 'tw', limit: '10', 'accept-language': 'zh-TW', addressdetails: '1' })
  if (box) {
    p.set('viewbox', box.join(','))
    p.set('bounded', '1')
  }
  const r = await fetchJSON<NomRow[]>(`https://nominatim.openstreetmap.org/search?${p}`, { timeoutMs: 8000 })
  return r.map((x) => {
    const addr = x.address ? twAddress(x.address) : ''
    return { name: x.name || x.display_name.split(',')[0], detail: addr || x.display_name.split(',').slice(0, 4).join(','), lat: +x.lat, lon: +x.lon }
  })
}

/** 台灣外框，Photon 只在這個範圍內找 */
const TW: [number, number, number, number] = [118.1, 21.8, 122.1, 26.4]
type PhotonFeat = { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> }
/** Photon（komoot，OSM 資料、免金鑰）：支援名稱開頭比對，「瓦城」也找得到「瓦城泰國料理」各分店 */
async function photon(q: string, box?: [number, number, number, number]): Promise<Place[]> {
  const b = box ?? TW
  const p = new URLSearchParams({ q, limit: '15', bbox: b.join(','), lat: String((b[1] + b[3]) / 2), lon: String((b[0] + b[2]) / 2) })
  const r = await fetchJSON<{ features?: PhotonFeat[] }>(`https://photon.komoot.io/api/?${p}`, { timeoutMs: 8000 })
  return (r.features ?? []).flatMap((f) => {
    const t = f.properties
    if (!t.name || (t.countrycode && t.countrycode !== 'TW')) return []
    const [lon, lat] = f.geometry.coordinates
    return [{ name: t.name, detail: twAddress({ city: t.city ?? t.county ?? t.state, suburb: t.district, road: t.street, house_number: t.housenumber }), lat, lon }]
  })
}

export async function geocode(q: string): Promise<Place[]> {
  const key = q.trim().toLowerCase()
  return cache(key, async () => {
    const { city, rest } = splitCity(q)
    const box = city?.box
    const [nom, ph] = await Promise.allSettled([
      // 有縣市：先在縣市範圍內找其餘字；找不到再用原字串全台找
      box ? nominatim(rest, box).then(async (r) => (r.length ? r : nominatim(q))) : nominatim(q),
      photon(rest, box),
    ])
    if (nom.status === 'rejected' && ph.status === 'rejected') throw nom.reason
    const places = mergePlaces([nom.status === 'fulfilled' ? nom.value : [], ph.status === 'fulfilled' ? ph.value : []], box, 15, [q, rest])
    // 沒有地址的店家，補上縣市名稱
    return places.map((p) => ({ ...p, detail: p.detail || city?.label || '' }))
  })
}

import type { Attraction, AttractionKind } from '../lib/types'
import { getJSON, qs } from './http'

/**
 * OpenStreetMap Nominatim（免費、免金鑰）：地址反查與補充搜尋。
 * 依官方使用規範（https://operations.osmfoundation.org/policies/nominatim/）：
 * - 整個 App 每秒最多 1 次請求（http.ts 依主機節流），只在使用者操作時查詢，不做自動完成
 * - 結果快取（地址 30 天、搜尋 1 天），減少重複請求
 * - 顯示「© OpenStreetMap 貢獻者」來源標示（ODbL）
 * 使用量變大時，應改用自架 Nominatim 或其他供應商（只需改這個檔案）。
 */
const BASE = 'https://nominatim.openstreetmap.org'
const DAY = 86400000
export const OSM_ATTRIBUTION = '© OpenStreetMap 貢獻者（ODbL）'

export interface OsmAddress {
  label: string
  countryCode?: string
  country?: string
  city?: string
  state?: string
  postcode?: string
}
type Addr = Record<string, string | undefined>

export function formatAddress(a: Addr | undefined, fallback = ''): OsmAddress {
  if (!a) return { label: fallback }
  const cc = a.country_code?.toUpperCase()
  // 台灣的縣市在 county（例如屏東縣），鄉鎮在 town
  const city = cc === 'TW' ? (a.city ?? a.county ?? a.town) : (a.city ?? a.town ?? a.village ?? a.municipality ?? a.county)
  const east = cc === 'TW' || cc === 'JP' || cc === 'CN' || cc === 'KR' || cc === 'HK' || cc === 'MO'
  const no = a.house_number && cc === 'TW' && /^\d+(-\d+)?$/.test(a.house_number) ? `${a.house_number}號` : a.house_number
  const street = [a.road ?? a.pedestrian ?? a.footway, no].filter(Boolean)
  const parts = east
    ? [a.postcode, a.state ?? a.province, a.county, a.city, a.town ?? a.village ?? a.municipality, a.city_district ?? a.suburb ?? a.quarter, ...street]
    : [[...street].reverse().join(' '), a.suburb, city, a.state, a.postcode, a.country]
  const label = parts.filter((x, i, arr) => x && arr.indexOf(x) === i).join(east ? '' : ', ')
  return { label: label || fallback, countryCode: cc, country: a.country, city, state: a.state ?? a.province, postcode: a.postcode }
}

/** 座標 → 地址（正體中文優先） */
export async function reverseGeocode(lat: number, lon: number, signal?: AbortSignal): Promise<OsmAddress | null> {
  const url = `${BASE}/reverse?${qs({ format: 'jsonv2', lat: lat.toFixed(5), lon: lon.toFixed(5), zoom: 18, addressdetails: 1, 'accept-language': 'zh-TW,zh,en' })}`
  const r = await getJSON<{ display_name?: string; address?: Addr; error?: string }>(url, { signal, cacheMs: 30 * DAY, retries: 1 })
  if (!r || !r.address) return null
  return formatAddress(r.address, r.display_name)
}

interface NomResult {
  osm_type: string
  osm_id: number
  lat: string
  lon: string
  name?: string
  display_name: string
  category?: string
  class?: string
  type: string
  importance?: number
  address?: Addr
  extratags?: Record<string, string>
  namedetails?: Record<string, string>
}

/** OSM 類別 → 景點類型；道路、行政區等不是景點的回傳 null */
export function osmKind(cls: string, type: string): AttractionKind | null {
  if (cls === 'tourism') return type === 'museum' ? 'museum' : type === 'gallery' ? 'gallery' : type === 'viewpoint' ? 'nature' : type === 'theme_park' || type === 'zoo' ? 'park' : ['hotel', 'hostel', 'guest_house', 'motel', 'apartment', 'camp_site', 'information'].includes(type) ? null : 'landmark'
  if (cls === 'historic') return type === 'castle' ? 'castle' : 'historic'
  if (cls === 'amenity' && type === 'place_of_worship') return 'temple'
  if (cls === 'leisure') return ['park', 'garden', 'nature_reserve'].includes(type) ? 'park' : null
  if (cls === 'natural') return type === 'peak' || type === 'volcano' ? 'mountain' : type === 'water' ? 'lake' : type === 'beach' || type === 'cape' || type === 'bay' ? 'coast' : 'nature'
  if (cls === 'man_made') return ['tower', 'lighthouse', 'bridge', 'observatory'].includes(type) ? 'landmark' : null
  if (cls === 'building') return 'building'
  if (cls === 'boundary' && type === 'national_park') return 'park'
  return null
}

/** 用名稱搜尋 OSM 地點（補充 Wikidata 沒收錄的景點） */
export async function searchOsm(q: string, signal?: AbortSignal): Promise<(Attraction & { osmWikidata?: string })[]> {
  const url = `${BASE}/search?${qs({ format: 'jsonv2', q, limit: 10, addressdetails: 1, extratags: 1, namedetails: 1, 'accept-language': 'zh-TW,zh,en' })}`
  const rows = await getJSON<NomResult[]>(url, { signal, cacheMs: DAY, retries: 1 })
  const out: (Attraction & { osmWikidata?: string })[] = []
  for (const r of Array.isArray(rows) ? rows : []) {
    const kind = osmKind(r.category ?? r.class ?? '', r.type)
    const lat = Number(r.lat)
    const lon = Number(r.lon)
    if (!kind || !Number.isFinite(lat) || !Number.isFinite(lon)) continue
    const name = r.namedetails?.['name:zh-Hant'] ?? r.namedetails?.['name:zh-TW'] ?? r.namedetails?.['name:zh'] ?? r.name ?? r.display_name.split(',')[0]
    const addr = formatAddress(r.address, r.display_name)
    const qid = /^Q\d+$/.test(r.extratags?.wikidata ?? '') ? r.extratags!.wikidata : undefined
    const osmUrl = `https://www.openstreetmap.org/${r.osm_type}/${r.osm_id}`
    out.push({
      id: `osm:${r.osm_type}:${r.osm_id}`,
      title: name,
      titles: {},
      lat,
      lon,
      kinds: [kind],
      score: 0,
      sitelinkCount: 0,
      description: addr.label,
      address: addr.label,
      source: { lang: 'osm', pageid: 0, url: osmUrl },
      osm: { url: osmUrl, countryCode: addr.countryCode, country: addr.country, city: addr.city },
      osmWikidata: qid,
    })
  }
  return out
}

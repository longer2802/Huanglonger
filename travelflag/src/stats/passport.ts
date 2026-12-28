import type { AttractionKind, Visit } from '../lib/types'
import { CONTINENTS, JP_PREFS, TW_COUNTIES, continentOf } from './regions'

export interface Stats {
  total: number
  gps: number
  manual: number
  countries: string[] // ISO
  countryNames: Record<string, string>
  cities: string[]
  continents: string[]
  tw: string[]
  jp: string[]
  kinds: Partial<Record<AttractionKind, number>>
  firstAt?: number
  lastAt?: number
  byYear: Record<string, number>
  byCountry: { code: string; name: string; count: number }[]
  /** 旅行次數：相鄰插旗日期相隔超過 2 天就算新的一趟 */
  trips: number
  tripsByYear: Record<string, number>
}

const dayNum = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000)

/** 依日期把插旗分成「一趟趟旅行」（純函式，方便測試） */
export function groupTrips(dates: string[], gap = 2): string[][] {
  const ds = [...new Set(dates)].sort()
  const out: string[][] = []
  for (const d of ds) {
    const last = out.at(-1)
    if (last && dayNum(d) - dayNum(last.at(-1)!) <= gap) last.push(d)
    else out.push([d])
  }
  return out
}

export function computeStats(visits: Visit[]): Stats {
  const v = visits.filter((x) => !x.deleted)
  const countries = new Set<string>()
  const countryNames: Record<string, string> = {}
  const cities = new Set<string>()
  const continents = new Set<string>()
  const tw = new Set<string>()
  const jp = new Set<string>()
  const kinds: Stats['kinds'] = {}
  const byYear: Record<string, number> = {}
  const byC: Record<string, number> = {}
  for (const x of v) {
    if (x.countryCode) {
      countries.add(x.countryCode)
      if (x.countryName) countryNames[x.countryCode] = x.countryName
      byC[x.countryCode] = (byC[x.countryCode] ?? 0) + 1
    }
    if (x.city) cities.add(`${x.countryCode ?? ''}:${x.city}`)
    const cont = x.continent ?? continentOf(x.countryCode)
    if (cont) continents.add(cont)
    if (x.countryCode === 'TW' && x.adminRegion && TW_COUNTIES.includes(x.adminRegion)) tw.add(x.adminRegion)
    if (x.countryCode === 'JP' && x.adminRegion && JP_PREFS.includes(x.adminRegion)) jp.add(x.adminRegion)
    for (const k of x.kinds ?? []) kinds[k] = (kinds[k] ?? 0) + 1
    const y = x.localDate.slice(0, 4)
    byYear[y] = (byYear[y] ?? 0) + 1
  }
  const times = v.map((x) => x.visitedAt)
  const tripList = groupTrips(v.map((x) => x.localDate))
  const tripsByYear: Record<string, number> = {}
  for (const t of tripList) tripsByYear[t[0].slice(0, 4)] = (tripsByYear[t[0].slice(0, 4)] ?? 0) + 1
  return {
    trips: tripList.length,
    tripsByYear,
    total: v.length,
    gps: v.filter((x) => x.visitType === 'gps').length,
    manual: v.filter((x) => x.visitType !== 'gps').length,
    countries: [...countries],
    countryNames,
    cities: [...cities],
    continents: [...continents],
    tw: [...tw],
    jp: [...jp],
    kinds,
    firstAt: times.length ? Math.min(...times) : undefined,
    lastAt: times.length ? Math.max(...times) : undefined,
    byYear,
    byCountry: Object.entries(byC)
      .map(([code, count]) => ({ code, name: countryNames[code] ?? code, count }))
      .sort((a, b) => b.count - a.count),
  }
}

export interface Achievement {
  id: string
  title: string
  desc: string
  icon: string // lucide 名稱
  progress: (s: Stats) => [number, number]
}

const n = (k: AttractionKind[], s: Stats) => k.reduce((a, x) => a + (s.kinds[x] ?? 0), 0)

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-flag', title: '第一面旗', desc: '完成第一次插旗', icon: 'Flag', progress: (s) => [Math.min(s.total, 1), 1] },
  { id: 'flags-10', title: '旗開得勝', desc: '累積插旗 10 次', icon: 'Flag', progress: (s) => [Math.min(s.total, 10), 10] },
  { id: 'flags-50', title: '旅旗收藏家', desc: '累積插旗 50 次', icon: 'Award', progress: (s) => [Math.min(s.total, 50), 50] },
  { id: 'gps-10', title: '真的到過', desc: '以 GPS 確認抵達 10 個景點', icon: 'MapPin', progress: (s) => [Math.min(s.gps, 10), 10] },
  { id: 'tw-explorer', title: '台灣探索者', desc: '在 5 個台灣縣市插旗', icon: 'Map', progress: (s) => [Math.min(s.tw.length, 5), 5] },
  { id: 'tw-complete', title: '寶島全制霸', desc: '走遍台灣 22 縣市', icon: 'Crown', progress: (s) => [s.tw.length, 22] },
  { id: 'jp-explorer', title: '日本巡禮者', desc: '在 5 個都道府縣插旗', icon: 'Map', progress: (s) => [Math.min(s.jp.length, 5), 5] },
  { id: 'jp-complete', title: '日本全制霸', desc: '走遍日本 47 都道府縣', icon: 'Crown', progress: (s) => [s.jp.length, 47] },
  { id: 'countries-5', title: '世界旅人', desc: '在 5 個國家插旗', icon: 'Globe', progress: (s) => [Math.min(s.countries.length, 5), 5] },
  { id: 'continents-5', title: '五大洲冒險家', desc: '在五大洲插旗（亞、歐、非、美、大洋洲）', icon: 'Earth', progress: (s) => {
    const five = new Set(s.continents.map((c) => (c === 'NA' || c === 'SA' ? 'AM' : c)).filter((c) => c !== 'AN'))
    return [five.size, 5]
  } },
  { id: 'temples-10', title: '寺廟巡禮者', desc: '造訪 10 座寺廟或神社', icon: 'Landmark', progress: (s) => [Math.min(n(['temple', 'shrine'], s), 10), 10] },
  { id: 'castles-5', title: '城堡收藏家', desc: '造訪 5 座城堡或宮殿', icon: 'Castle', progress: (s) => [Math.min(n(['castle'], s), 5), 5] },
  { id: 'museums-10', title: '博物館探索者', desc: '造訪 10 座博物館或美術館', icon: 'Building2', progress: (s) => [Math.min(n(['museum', 'gallery'], s), 10), 10] },
  { id: 'heritage-5', title: '世界遺產旅人', desc: '造訪 5 處世界遺產', icon: 'Sparkles', progress: (s) => [Math.min(n(['heritage'], s), 5), 5] },
  { id: 'home-base', title: '我的基地', desc: '在自己的家插上旗子', icon: 'House', progress: (s) => [Math.min(n(['home'], s), 1), 1] },
  { id: 'nature-10', title: '山海之間', desc: '造訪 10 個自然景點', icon: 'Mountain', progress: (s) => [Math.min(n(['mountain', 'lake', 'coast', 'nature', 'park'], s), 10), 10] },
]

export const unlocked = (s: Stats) => ACHIEVEMENTS.filter((a) => {
  const [x, y] = a.progress(s)
  return x >= y
})

export { CONTINENTS }

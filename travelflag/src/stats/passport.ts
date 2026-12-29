import type { AttractionKind, Mood, Visit } from '../lib/types'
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
  /** 以下給成就用 */
  years: number
  months: number
  maxPerDay: number
  longestTripDays: number
  weekend: number
  night: number
  early: number
  newYear: boolean
  notes: number
  rated: number
  fiveStars: number
  moods: Mood[]
  hemis: ('N' | 'S' | 'E' | 'W')[]
  equator: boolean
  arctic: boolean
  farSouth: boolean
  maxInCountry: number
  flagsUsed: number
  custom: number
  home: number
}

/** 插旗當地的小時（只用在 GPS 插旗；補登沒有真實時間） */
function localHour(t: number, tz: string) {
  try {
    return Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(t)) % 24
  } catch {
    return new Date(t).getHours()
  }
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
  const perDay: Record<string, number> = {}
  const months = new Set<string>()
  const moods = new Set<Mood>()
  const hemis = new Set<'N' | 'S' | 'E' | 'W'>()
  let weekend = 0, night = 0, early = 0, notes = 0, rated = 0, fiveStars = 0, custom = 0, home = 0
  let equator = false, arctic = false, farSouth = false, newYear = false
  for (const x of v) {
    perDay[x.localDate] = (perDay[x.localDate] ?? 0) + 1
    months.add(x.localDate.slice(0, 7))
    if (x.localDate.slice(5) === '01-01') newYear = true
    const dow = new Date(`${x.localDate}T00:00:00Z`).getUTCDay()
    if (dow === 0 || dow === 6) weekend++
    if (x.visitType === 'gps') {
      const h = localHour(x.visitedAt, x.timeZone)
      if (h >= 20 || h < 4) night++
      if (h >= 4 && h < 7) early++
    }
    if (x.note?.trim()) notes++
    if (x.rating) rated++
    if (x.rating === 5) fiveStars++
    if (x.mood) moods.add(x.mood)
    if (x.attractionId.startsWith('custom:')) custom++
    if (x.kinds?.includes('home')) home++
    if (Number.isFinite(x.latitude) && Number.isFinite(x.longitude) && !(x.latitude === 0 && x.longitude === 0)) {
      hemis.add(x.latitude >= 0 ? 'N' : 'S')
      hemis.add(x.longitude >= 0 ? 'E' : 'W')
      if (Math.abs(x.latitude) <= 5) equator = true
      if (x.latitude >= 60) arctic = true
      if (x.latitude <= -40) farSouth = true
    }
  }
  const times = v.map((x) => x.visitedAt)
  const tripList = groupTrips(v.map((x) => x.localDate))
  const tripsByYear: Record<string, number> = {}
  for (const t of tripList) tripsByYear[t[0].slice(0, 4)] = (tripsByYear[t[0].slice(0, 4)] ?? 0) + 1
  return {
    years: Object.keys(byYear).length,
    months: months.size,
    maxPerDay: Math.max(0, ...Object.values(perDay)),
    longestTripDays: Math.max(0, ...tripList.map((t) => dayNum(t.at(-1)!) - dayNum(t[0]) + 1)),
    weekend,
    night,
    early,
    newYear,
    notes,
    rated,
    fiveStars,
    moods: [...moods],
    hemis: [...hemis],
    equator,
    arctic,
    farSouth,
    maxInCountry: Math.max(0, ...Object.values(byC)),
    flagsUsed: new Set(v.map((x) => x.flagId)).size,
    custom,
    home,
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

export type AchievementGroup = '插旗里程碑' | '世界足跡' | '台灣' | '日本' | '景點收藏' | '旅行習慣' | '回憶紀錄' | '我的旗與家'
export const GROUPS: AchievementGroup[] = ['插旗里程碑', '世界足跡', '台灣', '日本', '景點收藏', '旅行習慣', '回憶紀錄', '我的旗與家']

export interface Achievement {
  id: string
  group: AchievementGroup
  title: string
  desc: string
  icon: string // lucide 名稱
  progress: (s: Stats) => [number, number]
}

const n = (k: AttractionKind[], s: Stats) => k.reduce((a, x) => a + (s.kinds[x] ?? 0), 0)
const cap = (x: number, y: number): [number, number] => [Math.min(x, y), y]
const has = (x: boolean): [number, number] => [x ? 1 : 0, 1]
const count = (list: string[], want: string[]) => want.filter((w) => list.includes(w)).length
const TW_SIX = ['臺北市', '新北市', '桃園市', '臺中市', '臺南市', '高雄市']
const TW_ISLANDS = ['澎湖縣', '金門縣', '連江縣']
const TW_EAST = ['宜蘭縣', '花蓮縣', '臺東縣']
const JP_KANSAI = ['京都府', '大阪府', '兵庫県', '奈良県', '滋賀県', '和歌山県']
const JP_KANTO = ['東京都', '神奈川県', '埼玉県', '千葉県', '茨城県', '栃木県', '群馬県']
const JP_KYUSHU = ['福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県']
const five = (s: Stats) => new Set(s.continents.map((c) => (c === 'NA' || c === 'SA' ? 'AM' : c)).filter((c) => c !== 'AN')).size

type Def = [id: string, title: string, desc: string, icon: string, progress: (s: Stats) => [number, number]]
const G = (group: AchievementGroup, defs: Def[]): Achievement[] => defs.map(([id, title, desc, icon, progress]) => ({ id, group, title, desc, icon, progress }))

/** 100 個旅遊成就（id 一旦發布就不改，雲端同步用） */
export const ACHIEVEMENTS: Achievement[] = [
  ...G('插旗里程碑', [
    ['first-flag', '第一面旗', '完成第一次插旗', 'Flag', (s) => cap(s.total, 1)],
    ['flags-5', '小試身手', '累積插旗 5 次', 'Flag', (s) => cap(s.total, 5)],
    ['flags-10', '旗開得勝', '累積插旗 10 次', 'Flag', (s) => cap(s.total, 10)],
    ['flags-25', '四處插旗', '累積插旗 25 次', 'Flag', (s) => cap(s.total, 25)],
    ['flags-50', '旅旗收藏家', '累積插旗 50 次', 'Award', (s) => cap(s.total, 50)],
    ['flags-100', '百旗飄揚', '累積插旗 100 次', 'Medal', (s) => cap(s.total, 100)],
    ['flags-365', '一年 365 面旗', '累積插旗 365 次', 'Trophy', (s) => cap(s.total, 365)],
    ['flags-500', '旅旗大師', '累積插旗 500 次', 'Trophy', (s) => cap(s.total, 500)],
    ['flags-1000', '千旗傳說', '累積插旗 1000 次', 'Crown', (s) => cap(s.total, 1000)],
    ['gps-1', '親自抵達', '第一次用 GPS 確認抵達', 'MapPin', (s) => cap(s.gps, 1)],
    ['gps-10', '真的到過', '以 GPS 確認抵達 10 個景點', 'MapPin', (s) => cap(s.gps, 10)],
    ['gps-50', '腳踏實地', '以 GPS 確認抵達 50 個景點', 'Footprints', (s) => cap(s.gps, 50)],
    ['gps-100', '行萬里路', '以 GPS 確認抵達 100 個景點', 'Footprints', (s) => cap(s.gps, 100)],
  ]),
  ...G('世界足跡', [
    ['countries-2', '第一次出國', '在 2 個國家插旗', 'Plane', (s) => cap(s.countries.length, 2)],
    ['countries-3', '三國行', '在 3 個國家插旗', 'Plane', (s) => cap(s.countries.length, 3)],
    ['countries-5', '世界旅人', '在 5 個國家插旗', 'Globe', (s) => cap(s.countries.length, 5)],
    ['countries-10', '十國護照', '在 10 個國家插旗', 'Globe', (s) => cap(s.countries.length, 10)],
    ['countries-20', '環遊世界', '在 20 個國家插旗', 'Earth', (s) => cap(s.countries.length, 20)],
    ['countries-50', '半個世界', '在 50 個國家插旗', 'Rocket', (s) => cap(s.countries.length, 50)],
    ['countries-100', '百國傳奇', '在 100 個國家插旗', 'Crown', (s) => cap(s.countries.length, 100)],
    ['continents-2', '跨洲旅行', '在 2 個洲插旗', 'Compass', (s) => cap(five(s), 2)],
    ['continents-3', '三洲走透透', '在 3 個洲插旗', 'Compass', (s) => cap(five(s), 3)],
    ['continents-5', '五大洲冒險家', '在五大洲插旗（亞、歐、非、美、大洋洲）', 'Earth', (s) => [five(s), 5]],
    ['antarctica', '極地探險家', '在南極洲插旗', 'Snowflake', (s) => has(s.continents.includes('AN'))],
    ['cities-3', '城市漫遊', '在 3 個城市插旗', 'MapPinned', (s) => cap(s.cities.length, 3)],
    ['cities-10', '十城記', '在 10 個城市插旗', 'MapPinned', (s) => cap(s.cities.length, 10)],
    ['cities-25', '城市收集者', '在 25 個城市插旗', 'Building', (s) => cap(s.cities.length, 25)],
    ['cities-100', '百城之旅', '在 100 個城市插旗', 'Building2', (s) => cap(s.cities.length, 100)],
    ['hemi-south', '南半球', '在南半球插旗', 'Sun', (s) => has(s.hemis.includes('S'))],
    ['hemi-west', '西半球', '在西半球插旗', 'Sunrise', (s) => has(s.hemis.includes('W'))],
    ['hemi-all', '四個半球', '在南、北、東、西四個半球都插過旗', 'Earth', (s) => [s.hemis.length, 4]],
    ['equator', '赤道之上', '在赤道附近（南北緯 5 度內）插旗', 'Sun', (s) => has(s.equator)],
    ['arctic', '北國之旅', '在北緯 60 度以北插旗', 'Snowflake', (s) => has(s.arctic)],
    ['far-south', '南方盡頭', '在南緯 40 度以南插旗', 'Anchor', (s) => has(s.farSouth)],
    ['country-deep-20', '深度旅行', '在同一個國家插旗 20 次', 'Target', (s) => cap(s.maxInCountry, 20)],
  ]),
  ...G('台灣', [
    ['tw-explorer', '台灣探索者', '在 5 個台灣縣市插旗', 'Map', (s) => cap(s.tw.length, 5)],
    ['tw-10', '環島進行中', '在 10 個台灣縣市插旗', 'Route', (s) => cap(s.tw.length, 10)],
    ['tw-15', '寶島達人', '在 15 個台灣縣市插旗', 'Route', (s) => cap(s.tw.length, 15)],
    ['tw-complete', '寶島全制霸', '走遍台灣 22 縣市', 'Crown', (s) => [s.tw.length, 22]],
    ['tw-six', '六都巡禮', '走遍台北、新北、桃園、台中、台南、高雄', 'Building2', (s) => [count(s.tw, TW_SIX), 6]],
    ['tw-east', '後山日子', '走遍宜蘭、花蓮、台東', 'Waves', (s) => [count(s.tw, TW_EAST), 3]],
    ['tw-island', '跳島旅人', '去過澎湖、金門或馬祖', 'Ship', (s) => cap(count(s.tw, TW_ISLANDS), 1)],
    ['tw-islands-all', '離島全制霸', '澎湖、金門、馬祖都去過', 'Anchor', (s) => [count(s.tw, TW_ISLANDS), 3]],
  ]),
  ...G('日本', [
    ['jp-1', '日本初登場', '在 1 個都道府縣插旗', 'Map', (s) => cap(s.jp.length, 1)],
    ['jp-explorer', '日本巡禮者', '在 5 個都道府縣插旗', 'Map', (s) => cap(s.jp.length, 5)],
    ['jp-10', '日本通', '在 10 個都道府縣插旗', 'Route', (s) => cap(s.jp.length, 10)],
    ['jp-20', '日本達人', '在 20 個都道府縣插旗', 'Route', (s) => cap(s.jp.length, 20)],
    ['jp-complete', '日本全制霸', '走遍日本 47 都道府縣', 'Crown', (s) => [s.jp.length, 47]],
    ['jp-kansai', '關西之旅', '走遍京都、大阪、兵庫、奈良、滋賀、和歌山', 'Landmark', (s) => [count(s.jp, JP_KANSAI), 6]],
    ['jp-kanto', '關東之旅', '走遍關東一都六縣', 'Building2', (s) => [count(s.jp, JP_KANTO), 7]],
    ['jp-kyushu', '九州之旅', '走遍九州七縣', 'Flame', (s) => [count(s.jp, JP_KYUSHU), 7]],
    ['jp-north-south', '從北海道到沖繩', '北海道和沖繩都去過', 'TreePalm', (s) => [count(s.jp, ['北海道', '沖縄県']), 2]],
  ]),
  ...G('景點收藏', [
    ['temple-1', '參拜初體驗', '造訪 1 座寺廟或神社', 'Landmark', (s) => cap(n(['temple', 'shrine'], s), 1)],
    ['temples-10', '寺廟巡禮者', '造訪 10 座寺廟或神社', 'Landmark', (s) => cap(n(['temple', 'shrine'], s), 10)],
    ['castle-1', '城堡初探', '造訪 1 座城堡或宮殿', 'Castle', (s) => cap(n(['castle'], s), 1)],
    ['castles-5', '城堡收藏家', '造訪 5 座城堡或宮殿', 'Castle', (s) => cap(n(['castle'], s), 5)],
    ['museum-1', '藝文初體驗', '造訪 1 座博物館或美術館', 'Building2', (s) => cap(n(['museum', 'gallery'], s), 1)],
    ['museums-10', '博物館探索者', '造訪 10 座博物館或美術館', 'Building2', (s) => cap(n(['museum', 'gallery'], s), 10)],
    ['heritage-1', '世界遺產初訪', '造訪 1 處世界遺產', 'Sparkles', (s) => cap(n(['heritage'], s), 1)],
    ['heritage-5', '世界遺產旅人', '造訪 5 處世界遺產', 'Sparkles', (s) => cap(n(['heritage'], s), 5)],
    ['heritage-20', '遺產守望者', '造訪 20 處世界遺產', 'Gem', (s) => cap(n(['heritage'], s), 20)],
    ['nature-1', '走進自然', '造訪 1 個自然景點', 'TreePine', (s) => cap(n(['mountain', 'lake', 'coast', 'nature', 'park'], s), 1)],
    ['nature-10', '山海之間', '造訪 10 個自然景點', 'Mountain', (s) => cap(n(['mountain', 'lake', 'coast', 'nature', 'park'], s), 10)],
    ['nature-50', '大自然的孩子', '造訪 50 個自然景點', 'TreePine', (s) => cap(n(['mountain', 'lake', 'coast', 'nature', 'park'], s), 50)],
    ['mountains-5', '登高望遠', '造訪 5 座山', 'Mountain', (s) => cap(n(['mountain'], s), 5)],
    ['lakes-5', '湖光山色', '造訪 5 座湖泊', 'Waves', (s) => cap(n(['lake'], s), 5)],
    ['coasts-5', '海岸線', '造訪 5 處海岸', 'Waves', (s) => cap(n(['coast'], s), 5)],
    ['parks-10', '公園散步', '造訪 10 座公園', 'TreePine', (s) => cap(n(['park'], s), 10)],
    ['historic-10', '時光旅人', '造訪 10 處歷史古蹟', 'Landmark', (s) => cap(n(['historic'], s), 10)],
    ['churches-5', '鐘聲響起', '造訪 5 座教堂', 'Church', (s) => cap(n(['church'], s), 5)],
    ['buildings-10', '建築控', '造訪 10 座知名建築', 'Building', (s) => cap(n(['building'], s), 10)],
    ['districts-5', '老街散策', '造訪 5 個特色街區', 'MapPinned', (s) => cap(n(['district'], s), 5)],
  ]),
  ...G('旅行習慣', [
    ['trips-3', '說走就走', '完成 3 趟旅行', 'Route', (s) => cap(s.trips, 3)],
    ['trips-10', '常常出門', '完成 10 趟旅行', 'Route', (s) => cap(s.trips, 10)],
    ['trips-30', '旅行成癮', '完成 30 趟旅行', 'Plane', (s) => cap(s.trips, 30)],
    ['trips-50', '人生就是旅行', '完成 50 趟旅行', 'Plane', (s) => cap(s.trips, 50)],
    ['years-2', '第二年', '在 2 個不同年份插旗', 'CalendarDays', (s) => cap(s.years, 2)],
    ['years-5', '五年足跡', '在 5 個不同年份插旗', 'CalendarDays', (s) => cap(s.years, 5)],
    ['months-6', '四季旅人', '在 6 個不同月份插旗', 'CalendarDays', (s) => cap(s.months, 6)],
    ['months-12', '月月有旅行', '在 12 個不同月份插旗', 'Repeat', (s) => cap(s.months, 12)],
    ['day-3', '一日三旗', '同一天插旗 3 次', 'Zap', (s) => cap(s.maxPerDay, 3)],
    ['day-10', '暴走一日', '同一天插旗 10 次', 'Zap', (s) => cap(s.maxPerDay, 10)],
    ['long-trip-7', '長途旅行', '一趟旅行連續 7 天以上', 'Tent', (s) => cap(s.longestTripDays, 7)],
    ['weekend-10', '週末旅人', '在週末插旗 10 次', 'Sun', (s) => cap(s.weekend, 10)],
    ['night-owl', '夜貓子', '晚上 8 點到凌晨 4 點用 GPS 插旗', 'Moon', (s) => cap(s.night, 1)],
    ['early-bird', '早起的鳥兒', '清晨 4 點到 7 點用 GPS 插旗', 'Sunrise', (s) => cap(s.early, 1)],
    ['new-year', '新年第一旗', '在 1 月 1 日插旗', 'Sparkle', (s) => has(s.newYear)],
  ]),
  ...G('回憶紀錄', [
    ['note-1', '旅行日記', '第一次寫下旅行心得', 'NotebookPen', (s) => cap(s.notes, 1)],
    ['notes-10', '旅行作家', '寫下 10 則旅行心得', 'NotebookPen', (s) => cap(s.notes, 10)],
    ['rated-1', '評審上任', '第一次幫景點評分', 'Star', (s) => cap(s.rated, 1)],
    ['rated-20', '專業評審', '幫 20 個景點評分', 'Star', (s) => cap(s.rated, 20)],
    ['five-stars-5', '五星好評', '給 5 個景點五顆星', 'Star', (s) => cap(s.fiveStars, 5)],
    ['mood-1', '記錄心情', '第一次記錄旅行心情', 'Smile', (s) => cap(s.moods.length, 1)],
    ['moods-all', '百感交集', '六種旅行心情都記錄過', 'Smile', (s) => [s.moods.length, 6]],
  ]),
  ...G('我的旗與家', [
    ['home-base', '我的基地', '在自己的家插上旗子', 'House', (s) => cap(s.home, 1)],
    ['home-5', '戀家', '在自己的家插旗 5 次', 'House', (s) => cap(s.home, 5)],
    ['custom-1', '私房景點', '在自己建立的地標插旗', 'MapPinned', (s) => cap(s.custom, 1)],
    ['custom-10', '秘境獵人', '在自己建立的地標插旗 10 次', 'Compass', (s) => cap(s.custom, 10)],
    ['flags-used-3', '換面旗子', '用 3 面不同的旗子插旗', 'Palette', (s) => cap(s.flagsUsed, 3)],
    ['flags-used-10', '旗幟設計師', '用 10 面不同的旗子插旗', 'Palette', (s) => cap(s.flagsUsed, 10)],
  ]),
]

export const unlocked = (s: Stats) => ACHIEVEMENTS.filter((a) => {
  const [x, y] = a.progress(s)
  return x >= y
})

export { CONTINENTS }

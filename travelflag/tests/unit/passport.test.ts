import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, GROUPS, computeStats, unlocked } from '../../src/stats/passport'
import { JP_PREFS, TW_COUNTIES, continentOf, matchJP, matchTW } from '../../src/stats/regions'
import type { Visit } from '../../src/lib/types'

let n = 0
const v = (p: Partial<Visit>): Visit => ({
  id: 'v' + n++, attractionId: 'a' + n, attractionName: 'x', latitude: 0, longitude: 0, flagId: 'f', visitedAt: n, localDate: '2026-01-01', timeZone: 'Asia/Taipei',
  createdAt: 0, updatedAt: 0, visitType: 'gps', schemaVersion: 1, ...p,
})

describe('行政區對應', () => {
  it('台灣 22 縣市、日本 47 都道府縣', () => {
    expect(TW_COUNTIES).toHaveLength(22)
    expect(JP_PREFS).toHaveLength(47)
  })
  it('台／臺異體字與省略市縣', () => {
    expect(matchTW(['中西區', '台南市'])).toBe('臺南市')
    expect(matchTW(['屏東'])).toBe('屏東縣')
    expect(matchTW(['恆春鎮', '屏東縣'])).toBe('屏東縣')
  })
  it('日本：日文、繁中、英文名稱', () => {
    expect(matchJP(['台東区', '東京都'])).toBe('東京都')
    expect(matchJP(['京都市', '京都府'])).toBe('京都府')
    expect(matchJP(['廣島縣'])).toBe('広島県')
    expect(matchJP(['Osaka'])).toBe('大阪府')
    expect(matchJP(['Shizuoka Prefecture'])).toBe('静岡県')
  })
  it('洲別', () => {
    expect(continentOf('TW')).toBe('AS')
    expect(continentOf('fr')).toBe('EU')
    expect(continentOf('US')).toBe('NA')
    expect(continentOf('BR')).toBe('SA')
    expect(continentOf('AU')).toBe('OC')
    expect(continentOf('EG')).toBe('AF')
    expect(continentOf(undefined)).toBeUndefined()
  })
})

describe('統計與成就', () => {
  it('計算國家、縣市、GPS／手動與刪除排除', () => {
    const s = computeStats([
      v({ countryCode: 'TW', countryName: '臺灣', adminRegion: '臺南市', city: '臺南市', kinds: ['historic'] }),
      v({ countryCode: 'TW', adminRegion: '屏東縣', visitType: 'manual' }),
      v({ countryCode: 'JP', adminRegion: '京都府', kinds: ['temple'] }),
      v({ countryCode: 'FR', deleted: true }),
    ])
    expect(s.total).toBe(3)
    expect(s.gps).toBe(2)
    expect(s.manual).toBe(1)
    expect(s.countries.sort()).toEqual(['JP', 'TW'])
    expect(s.tw.sort()).toEqual(['屏東縣', '臺南市'])
    expect(s.jp).toEqual(['京都府'])
    expect(s.byCountry[0]).toEqual({ code: 'TW', name: '臺灣', count: 2 })
  })
  it('成就解鎖', () => {
    const s = computeStats([v({ countryCode: 'TW' })])
    expect(unlocked(s).map((a) => a.id)).toEqual(['first-flag', 'gps-1', 'new-year'])
    const five = computeStats(['TW', 'FR', 'EG', 'US', 'AU'].map((c) => v({ countryCode: c, continent: continentOf(c) })))
    expect(unlocked(five).map((a) => a.id)).toContain('continents-5')
    expect(unlocked(five).map((a) => a.id)).toContain('countries-5')
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(10)
  })
  it('剛好 100 個成就：編號不重複、每個都有分類與圖示、舊成就編號保留', () => {
    expect(ACHIEVEMENTS).toHaveLength(100)
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(100)
    for (const g of GROUPS) expect(ACHIEVEMENTS.some((a) => a.group === g)).toBe(true)
    for (const id of ['first-flag', 'flags-10', 'flags-50', 'gps-10', 'tw-explorer', 'tw-complete', 'jp-explorer', 'jp-complete', 'countries-5', 'continents-5', 'temples-10', 'castles-5', 'museums-10', 'heritage-5', 'home-base', 'nature-10'])
      expect(ACHIEVEMENTS.map((a) => a.id)).toContain(id)
    // 沒有任何插旗時全部都還沒解鎖，進度都在 0..目標 之間
    const empty = computeStats([])
    expect(unlocked(empty)).toEqual([])
    for (const a of ACHIEVEMENTS) {
      const [x, y] = a.progress(empty)
      expect(y).toBeGreaterThan(0)
      expect(x).toBe(0)
    }
  })
  it('新成就的統計：半球、緯度、同日次數、長途旅行、心得評分心情、自建地標與家、元旦', () => {
    const s = computeStats([
      v({ latitude: -33.86, longitude: 151.2, localDate: '2025-01-01', note: '雪梨歌劇院好美', rating: 5, mood: 'happy', flagId: 'f1' }),
      v({ latitude: 40.7, longitude: -74, localDate: '2025-01-02', rating: 3, mood: 'amazed', flagId: 'f2' }),
      v({ latitude: 64.1, longitude: -21.9, localDate: '2025-01-03', flagId: 'f3' }),
      v({ latitude: 0.5, longitude: 32.5, localDate: '2025-01-03' }),
      v({ latitude: 25, longitude: 121.5, localDate: '2025-01-03', attractionId: 'custom:home1', kinds: ['home'] }),
      v({ latitude: -45, longitude: 170, localDate: '2025-01-05' }),
      v({ latitude: -45, longitude: 170, localDate: '2025-01-07' }),
    ])
    expect(s.hemis.sort()).toEqual(['E', 'N', 'S', 'W'])
    expect(s.equator && s.arctic && s.farSouth).toBe(true)
    expect(s.maxPerDay).toBe(3)
    expect(s.longestTripDays).toBe(7)
    expect([s.notes, s.rated, s.fiveStars, s.moods.length]).toEqual([1, 2, 1, 2])
    expect([s.custom, s.home, s.flagsUsed]).toEqual([1, 1, 4])
    expect(s.newYear).toBe(true)
    const ids = unlocked(s).map((a) => a.id)
    for (const id of ['hemi-all', 'equator', 'arctic', 'far-south', 'day-3', 'long-trip-7', 'note-1', 'five-stars-5', 'home-base', 'custom-1', 'flags-used-3', 'new-year']) {
      if (id === 'five-stars-5') expect(ids).not.toContain(id)
      else expect(ids).toContain(id)
    }
  })
  it('夜貓子／早起只算 GPS 插旗的當地時間', () => {
    const at = (iso: string) => Date.parse(iso)
    const s = computeStats([
      v({ visitType: 'gps', visitedAt: at('2025-03-01T14:30:00Z'), timeZone: 'Asia/Taipei' }), // 台北 22:30
      v({ visitType: 'gps', visitedAt: at('2025-03-01T21:30:00Z'), timeZone: 'Asia/Taipei' }), // 台北 05:30
      v({ visitType: 'manual', visitedAt: at('2025-03-01T15:00:00Z'), timeZone: 'Asia/Taipei' }),
    ])
    expect([s.night, s.early]).toEqual([1, 1])
  })
})

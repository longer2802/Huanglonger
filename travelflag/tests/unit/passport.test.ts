import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, computeStats, unlocked } from '../../src/stats/passport'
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
    expect(unlocked(s).map((a) => a.id)).toEqual(['first-flag'])
    const five = computeStats(['TW', 'FR', 'EG', 'US', 'AU'].map((c) => v({ countryCode: c, continent: continentOf(c) })))
    expect(unlocked(five).map((a) => a.id)).toContain('continents-5')
    expect(unlocked(five).map((a) => a.id)).toContain('countries-5')
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(10)
  })
})

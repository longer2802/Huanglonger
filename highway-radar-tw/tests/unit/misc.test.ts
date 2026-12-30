import { describe, expect, it } from 'vitest'
import { googleMapsUrl, appleMapsUrl } from '@/lib/navlinks'
import { congestionOf } from '@/lib/congestion'
import { arriveLabel, dur } from '@/lib/time'
import { refLabel, shortRef, simplify } from '@/lib/graph/format'
import { parseWkt, validSpeed } from '@/server/tdx'

describe('外部導航', () => {
  it('Google Maps 官方 URL：帶起終點、行車模式，途經點最多 3 個', () => {
    const w = Array.from({ length: 6 }, (_, i) => ({ lat: 23 + i / 10, lon: 120.5 }))
    const u = new URL(googleMapsUrl({ lat: 22.7397, lon: 120.4877 }, { lat: 25.0375, lon: 121.5637 }, w))
    expect(u.origin + u.pathname).toBe('https://www.google.com/maps/dir/')
    expect(u.searchParams.get('api')).toBe('1')
    expect(u.searchParams.get('travelmode')).toBe('driving')
    expect(u.searchParams.get('origin')).toBe('22.739700,120.487700')
    expect(u.searchParams.get('waypoints')!.split('|')).toHaveLength(3)
  })
  it('Apple 地圖只帶起終點', () => {
    const u = new URL(appleMapsUrl({ lat: 22.7, lon: 120.4 }, { lat: 25, lon: 121.5 }))
    expect(u.searchParams.get('dirflg')).toBe('d')
    expect(u.searchParams.get('saddr')).toBe('22.700000,120.400000')
  })
})

describe('壅塞分級', () => {
  it('官方等級優先；沒有時用車速÷速限；無資料為 0（灰色）', () => {
    expect(congestionOf(30, 100, 1)).toBe(1)
    expect(congestionOf(90, 100)).toBe(1)
    expect(congestionOf(65, 100)).toBe(2)
    expect(congestionOf(45, 100)).toBe(3)
    expect(congestionOf(25, 100)).toBe(4)
    expect(congestionOf(10, 100)).toBe(5)
    expect(congestionOf(null, 100)).toBe(0)
    expect(congestionOf(-99, 100)).toBe(0)
  })
})

describe('時間（Asia/Taipei）', () => {
  it('跨午夜顯示「隔天」', () => {
    const dep = Date.parse('2026-12-30T22:30:00+08:00')
    expect(arriveLabel(dep, Date.parse('2026-12-31T02:10:00+08:00'))).toBe('隔天 02:10')
    expect(arriveLabel(dep, Date.parse('2026-12-30T23:50:00+08:00'))).toBe('23:50')
    expect(dur(215)).toBe('3 小時 35 分')
  })
})

describe('道路名稱與資料解析', () => {
  it('OSM ref → 台灣用語', () => {
    expect(refLabel('motorway', '1')).toBe('國道1號')
    expect(refLabel('motorway', '3甲')).toBe('國道3甲號')
    expect(refLabel('trunk', '61')).toBe('台61線')
    expect(refLabel('motorway_link')).toBe('匝道')
    expect(shortRef('國道10號')).toBe('國10')
  })
  it('TDX 路段形狀 WKT 與異常車速', () => {
    expect(parseWkt('LINESTRING(120.1 22.5,120.2 22.6)')).toEqual([
      [120.1, 22.5],
      [120.2, 22.6],
    ])
    expect(parseWkt('MULTILINESTRING((1 2,3 4),(5 6,7 8))')).toHaveLength(4)
    expect(validSpeed(-99)).toBe(false)
    expect(validSpeed(0)).toBe(false)
    expect(validSpeed(88)).toBe(true)
  })
  it('折線簡化保留端點', () => {
    const s = simplify(
      [
        [0, 0],
        [1, 0.00001],
        [2, 0],
      ],
      0.001,
    )
    expect(s).toEqual([
      [0, 0],
      [2, 0],
    ])
  })
})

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

import { nearbyCameras, neighbor, parseMile, safeStreamUrl, type Camera } from '@/lib/cctv'
describe('監視器', () => {
  it('只接受高公局監視器主機的影像網址，http 自動升級為 https', () => {
    expect(safeStreamUrl('https://cctvn.freeway.gov.tw/abs2mjpg/bmjpg?camera=10000')).toBe('https://cctvn.freeway.gov.tw/abs2mjpg/bmjpg?camera=10000')
    expect(safeStreamUrl('http://cctvs.freeway.gov.tw/live-view/mjpg/video.cgi?camera=1')).toBe('https://cctvs.freeway.gov.tw/live-view/mjpg/video.cgi?camera=1')
    expect(safeStreamUrl('https://evil.example.com/x.jpg')).toBeNull()
    expect(safeStreamUrl('https://cctvn.freeway.gov.tw.evil.com/x')).toBeNull()
    expect(safeStreamUrl('javascript:alert(1)')).toBeNull()
    expect(safeStreamUrl(undefined)).toBeNull()
  })
  it('里程解析', () => {
    expect(parseMile('12K+345')).toBeCloseTo(12.345)
    expect(parseMile('0K+070')).toBeCloseTo(0.07)
    expect(parseMile('')).toBeNaN()
  })
  const mk = (id: string, dir: string, km: number, lon: number): Camera => ({ id, lon, lat: 25, road: '國道1號', dir, km, mile: '', section: '', url: 'https://cctvn.freeway.gov.tw/a' })
  const list = [mk('a', 'S', 1, 121.5), mk('b', 'S', 2, 121.51), mk('c', 'N', 1.5, 121.505), mk('d', 'S', 3, 121.52)]
  it('前／後一支：同國道同方向依里程', () => {
    expect(neighbor(list, list[1], 1)?.id).toBe('d')
    expect(neighbor(list, list[1], -1)?.id).toBe('a')
    expect(neighbor(list, list[0], -1)).toBeUndefined()
  })
  it('附近監視器：同國道、依距離排序、3 公里內', () => {
    const r = nearbyCameras(list, [121.506, 25], '國道1號')
    expect(r[0].c.id).toBe('c')
    expect(nearbyCameras(list, [121.506, 25], '國道3號')).toHaveLength(0)
    expect(nearbyCameras(list, [122.5, 25], '國道1號')).toHaveLength(0)
  })
})
describe('監視器道路名稱比對', () => {
  const c = (road: string): Camera => ({ id: road, lon: 121.5, lat: 25, road, dir: 'N', km: 1, mile: '', section: '', url: 'https://cctvn.freeway.gov.tw/a' })
  it('國道1號包含高架道路，但不包含國道10號', () => {
    const r = nearbyCameras([c('國道1號'), c('國道1號五股楊梅高架道路'), c('國道10號')], [121.5, 25], '國道1號').map((x) => x.c.id)
    expect(r).toContain('國道1號五股楊梅高架道路')
    expect(r).not.toContain('國道10號')
  })
})

import { camerasAlong, travelDir } from '@/lib/cctv'
describe('沿途監視器', () => {
  const cam = (id: string, dir: string, lon: number, lat: number, road = '國道1號'): Camera => ({ id, lon, lat, road, dir, km: 0, mile: '', section: '', url: 'https://cctvn.freeway.gov.tw/a' })
  // 往南的一段路（緯度遞減）
  const south: [number, number][] = [
    [120.5, 24.0],
    [120.5, 23.9],
    [120.5, 23.8],
  ]
  it('判斷行進方向', () => {
    expect(travelDir(south)).toBe('S')
    expect(travelDir([...south].reverse())).toBe('N')
    expect(travelDir([[120, 24], [120.2, 24.01]])).toBe('E')
  })
  it('只列同方向、路線附近、同國道，依行進順序', () => {
    const list = [cam('s2', 'S', 120.501, 23.82), cam('s1', 'S', 120.501, 23.98), cam('n1', 'N', 120.501, 23.9), cam('far', 'S', 120.6, 23.9), cam('g3', 'S', 120.5, 23.9, '國道3號')]
    expect(camerasAlong(list, south, '國道1號').map((x) => x.c.id)).toEqual(['s1', 's2'])
  })
  it('沒有同方向的監視器時列出全部；沒有路線座標時回傳空', () => {
    expect(camerasAlong([cam('n1', 'N', 120.501, 23.9)], south, '國道1號').map((x) => x.c.id)).toEqual(['n1'])
    expect(camerasAlong([cam('n1', 'N', 120.501, 23.9)], undefined, '國道1號')).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import { coarse, distance, formatDistance, localDate, validLatLon, wrapLon } from '../../src/lib/geo'

describe('geo', () => {
  it('Haversine：台北101 到 台北車站 約 4.3 公里', () => {
    const d = distance(25.033964, 121.564468, 25.047778, 121.517222)
    expect(d).toBeGreaterThan(4900)
    expect(d).toBeLessThan(5100)
  })
  it('同一點距離為 0、跨換日線距離正確', () => {
    expect(distance(10, 20, 10, 20)).toBe(0)
    expect(distance(0, 179.9, 0, -179.9)).toBeLessThan(25000)
  })
  it('座標降精度（送第三方前）', () => {
    expect(coarse(25.0339641)).toBe(25.034)
    expect(coarse(-74.0444449)).toBe(-74.044)
  })
  it('經度正規化與座標驗證', () => {
    expect(wrapLon(190)).toBe(-170)
    expect(wrapLon(-190)).toBe(170)
    expect(validLatLon(91, 0)).toBe(false)
    expect(validLatLon(0, 181)).toBe(false)
    expect(validLatLon(NaN, 0)).toBe(false)
    expect(validLatLon(-90, 180)).toBe(true)
  })
  it('距離文字', () => {
    expect(formatDistance(83.4)).toBe('83 公尺')
    expect(formatDistance(1530)).toBe('1.5 公里')
    expect(formatDistance(23000)).toBe('23 公里')
  })
  it('依時區取得當地日期', () => {
    const t = Date.UTC(2026, 0, 1, 20, 0) // UTC 1/1 20:00
    expect(localDate(t, 'Asia/Taipei')).toBe('2026-01-02')
    expect(localDate(t, 'America/New_York')).toBe('2026-01-01')
  })
})

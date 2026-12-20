import { describe, expect, it } from 'vitest'
import { computeRadar, fixedTotal, money, type Entry, type MonthSettings } from '../lib/calc'

const base: MonthSettings = {
  rent: 30000, utilities: 5000, payroll: 20000, otherFixed: 5000, // 固定 60,000
  mode: 'margin', marginPct: 60, avgTicket: 150, openDays: 25,
}
const day = (d: number, revenue: number, purchase = 0): Entry => ({
  id: `e${d}`, date: `2026-05-${String(d).padStart(2, '0')}`, revenue, purchase,
})

describe('fixedTotal', () => {
  it('四項加總', () => expect(fixedTotal(base)).toBe(60000))
  it('負數或非數字當 0', () =>
    expect(fixedTotal({ ...base, rent: -5, utilities: Number.NaN })).toBe(25000))
})

describe('毛利率模式（營收×毛利率－固定開銷）', () => {
  // 打平營收 = 60000 / 0.6 = 100,000
  const entries = [day(1, 10000), day(2, 10000), day(3, 10000), day(4, 10000)] // 40,000

  it('還差多少錢、幾單、幾天', () => {
    const r = computeRadar(base, entries)
    expect(r.breakEvenRevenue).toBeCloseTo(100000)
    expect(r.revenueGap).toBeCloseTo(60000)
    expect(r.net).toBeCloseTo(40000 * 0.6 - 60000) // -36,000
    expect(r.ordersNeeded).toBe(400) // 60000/150
    expect(r.dailyAvg).toBe(10000)
    expect(r.daysNeeded).toBe(6)
    expect(r.daysLeft).toBe(21)
    expect(r.requiredDaily).toBeCloseTo(60000 / 21)
    expect(r.onTrack).toBe(true)
    expect(r.status).toBe('red')
    expect(r.progress).toBeCloseTo(0.4)
  })

  it('單數無條件進位', () => {
    const r = computeRadar({ ...base, avgTicket: 130 }, entries)
    expect(r.ordersNeeded).toBe(Math.ceil(60000 / 130)) // 462
  })

  it('達 80% 為黃燈', () => {
    const r = computeRadar(base, [day(1, 80000)])
    expect(r.progress).toBeCloseTo(0.8)
    expect(r.status).toBe('yellow')
    expect(r.revenueGap).toBeCloseTo(20000)
  })

  it('剛好打平為綠燈、淨賺 0', () => {
    const r = computeRadar(base, [day(1, 50000), day(2, 50000)])
    expect(r.status).toBe('green')
    expect(r.revenueGap).toBe(0)
    expect(r.surplus).toBeCloseTo(0)
    expect(r.ordersNeeded).toBe(0)
    expect(r.daysNeeded).toBe(0)
    expect(r.brokeEvenOnDay).toBe(2)
    expect(r.daysEarly).toBe(23)
  })

  it('已打平：淨賺金額與提早天數', () => {
    const entries2 = Array.from({ length: 12 }, (_, i) => day(i + 1, 10000)) // 120,000
    const r = computeRadar(base, entries2)
    expect(r.status).toBe('green')
    expect(r.surplus).toBeCloseTo(120000 * 0.6 - 60000) // 12,000
    expect(r.brokeEvenOnDay).toBe(10) // 第 10 天累計 100,000
    expect(r.daysEarly).toBe(15)
    expect(r.rows[9].cumNet).toBe(0)
    expect(r.rows[0].cumNet).toBe(-54000)
  })

  it('照目前速度打不平時 onTrack=false', () => {
    const r = computeRadar({ ...base, openDays: 6 }, [day(1, 5000), day(2, 5000)])
    expect(r.daysLeft).toBe(4)
    expect(r.daysNeeded).toBe(18) // (100000-10000)/5000
    expect(r.onTrack).toBe(false)
  })

  it('營業天數用完時 requiredDaily 為 null', () => {
    const r = computeRadar({ ...base, openDays: 2 }, [day(1, 5000), day(2, 5000)])
    expect(r.daysLeft).toBe(0)
    expect(r.requiredDaily).toBeNull()
  })

  it('同一天多筆合併', () => {
    const r = computeRadar(base, [day(1, 6000), { ...day(1, 4000), id: 'x' }])
    expect(r.recordedDays).toBe(1)
    expect(r.revenue).toBe(10000)
  })
})

describe('實際進貨模式（實際營收－實際進貨－固定開銷）', () => {
  const s: MonthSettings = { ...base, mode: 'actual' }

  it('以實際毛利率推算打平營收', () => {
    const r = computeRadar(s, [day(1, 20000, 8000), day(2, 20000, 8000)]) // 毛利 24,000，毛利率 60%
    expect(r.gross).toBe(24000)
    expect(r.net).toBe(-36000)
    expect(r.margin).toBeCloseTo(0.6)
    expect(r.revenueGap).toBeCloseTo(60000)
    expect(r.ordersNeeded).toBe(400)
    expect(r.daysNeeded).toBe(3)
  })

  it('打平後超過的金額', () => {
    const r = computeRadar(s, [day(1, 50000, 10000), day(2, 40000, 10000)]) // 毛利 70,000
    expect(r.status).toBe('green')
    expect(r.surplus).toBe(10000)
    expect(r.brokeEvenOnDay).toBe(2)
  })

  it('尚無營收時用預估毛利率', () => {
    const r = computeRadar(s, [])
    expect(r.margin).toBeCloseTo(0.6)
    expect(r.revenueGap).toBeCloseTo(100000)
    expect(r.status).toBe('red')
    expect(r.daysNeeded).toBeNull()
  })

  it('進貨大於營收：毛利率 0，缺口無法換算', () => {
    const r = computeRadar(s, [day(1, 1000, 3000)])
    expect(r.margin).toBe(0)
    expect(r.revenueGap).toBe(Infinity)
    expect(r.ordersNeeded).toBeNull()
    expect(money(r.revenueGap)).toBe('—')
  })
})

describe('格式', () => {
  it('千分位', () => expect(money(1234567)).toBe('$1,234,567'))
})

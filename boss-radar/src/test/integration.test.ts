// 完整營運流程：建立模型 → 口述記帳 → 確認儲存 → 結帳 → 目標重新分攤
import { describe, expect, it } from 'vitest'
import { DEFAULT_PROFILE, ceilMoney, monthPlan, type Profile } from '../lib/breakeven'
import { parseLedger, summarizeDrafts } from '../lib/ledger-parser'
import { commitDrafts, emptyData, overridesFor, profileFor, setProfile, setSettled, toggleBusinessDay, type AppData } from '../lib/store'

const T = new Date(2026, 5, 1) // 2026-06-01（週一）
const profile: Profile = {
  ...DEFAULT_PROFILE,
  fixed: { ...DEFAULT_PROFILE.fixed, rent: 50000, payroll: 80000, utilities: 20000 },
  price: 100,
  unitCost: 40,
  weekdays: [false, true, true, true, true, true, true], // 週日公休 → 6 月 26 天
}
const planOf = (d: AppData, today: string) =>
  monthPlan({ profile: profileFor(d, '2026-06'), month: '2026-06', txns: d.txns, overrides: overridesFor(d, '2026-06'), today, settled: d.settled })

describe('一天的營運流程', () => {
  let d: AppData = setProfile({ ...emptyData(), onboarded: true, setupDone: true }, '2026-06', profile)
  const speech = '今天營收8500元，雞蛋廠商1800元，肉品廠商2200元，蔬菜1200元，清潔用品350元，設備維修500元。'
  const parsed = parseLedger(speech, { today: T })

  it('語音拆解：營收 8,500、進貨 5,200、額外支出 850', () => {
    const s = summarizeDrafts(parsed.items)
    expect([s.income, s.purchase, s.expense]).toEqual([8500, 5200, 850])
    expect(parsed.items.every((x) => x.pending.length === 0)).toBe(true)
  })

  it('開店時：今日目標 = 兩平營收 ÷ 營業天數', () => {
    const p = planOf(d, '2026-06-01')
    expect(p.D).toBe(26)
    expect(ceilMoney(p.breakeven)).toBe(250000)
    expect(ceilMoney(p.today!.target!)).toBe(9616) // 250000 ÷ 26 = 9615.38
    expect(p.today!.units).toBe(97)
  })

  it('儲存後：進貨不重複扣除；未含在成本模型的 850 才提高目標；今日目標不變', () => {
    const before = planOf(d, '2026-06-01')
    d = commitDrafts(d, parsed.items, 'b1', 'voice')
    const p = planOf(d, '2026-06-01')
    expect(p.A).toBe(850)
    expect(p.breakeven).toBeCloseTo((150000 + 850) / 0.6, 6)
    expect(p.today!.revenue).toBe(8500)
    // 額外費用會讓本月目標重新計算（今天開始時的營收不變，只有 A 變）
    expect(p.today!.target!).toBeCloseTo((150850 / 0.6) / 26, 6)
    expect(p.today!.target!).toBeGreaterThan(before.today!.target!)
  })

  it('同一批重複送出不會重複記帳', () => {
    const n = d.txns.length
    d = commitDrafts(d, parsed.items, 'b1', 'voice')
    expect(d.txns).toHaveLength(n)
    expect(planOf(d, '2026-06-01').revenue).toBe(8500)
  })

  it('完成今日結帳 → 剩餘 25 天重新分攤', () => {
    d = setSettled(d, '2026-06-01', true)
    const p = planOf(d, '2026-06-01')
    expect(p.remainingDays).toBe(25)
    expect(p.daily!).toBeCloseTo((150850 / 0.6 - 8500) / 25, 6)
    expect(ceilMoney(p.daily!)).toBe(9717)
    expect(p.dailyUnits).toBe(98)
  })

  it('隔天自動帶入新的今日目標；臨時公休再重新分攤', () => {
    const p = planOf(d, '2026-06-02')
    expect(ceilMoney(p.today!.target!)).toBe(9717)
    d = toggleBusinessDay(d, '2026-06-20')
    const q = planOf(d, '2026-06-02')
    expect(q.D).toBe(25)
    expect(ceilMoney(q.today!.target!)).toBe(Math.ceil((150850 / 0.6 - 8500) / 24 - 1e-6))
  })

  it('跨月份：7 月沿用模型、6 月成為已結束月份', () => {
    expect(profileFor(d, '2026-07').price).toBe(100)
    const june = planOf(d, '2026-07-01')
    expect(june.phase).toBe('past')
    expect(june.remainingDays).toBe(0)
  })
})

import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PROFILE, businessDays, ceilMoney, costIncluded, marginOf, monthPlan, simulate, type Plan, type Profile, type TxnLike,
} from '../lib/breakeven'

// 規格範例：固定成本 150,000、每份 100 元、變動成本 40 元、本月營業 25 天
const P: Profile = {
  ...DEFAULT_PROFILE,
  fixed: { ...DEFAULT_PROFILE.fixed, rent: 150000 },
  mode: 'unit',
  price: 100,
  unitCost: 40,
  weekdays: [true, true, true, true, true, true, true],
}
const M = '2026-06'
const OV = { closed: ['2026-06-26', '2026-06-27', '2026-06-28', '2026-06-29', '2026-06-30'], extra: [] }
const inc = (date: string, amount: number): TxnLike => ({ date, cat: 'income', sub: 'sales', amount })
const plan = (today: string, txns: TxnLike[] = [], extra: Partial<Parameters<typeof monthPlan>[0]> = {}) =>
  monthPlan({ profile: P, month: M, txns, overrides: OV, today, ...extra })
const shown = (p: Plan) => ({ daily: ceilMoney(p.daily!), units: p.dailyUnits })

/** 金額、份數都不可以出現 NaN / Infinity / 負數目標 */
function sane(p: Plan) {
  for (const [k, v] of Object.entries(p)) if (typeof v === 'number') expect(Number.isFinite(v), k).toBe(true)
  expect(p.remaining).toBeGreaterThanOrEqual(0)
  if (p.daily !== null) expect(p.daily).toBeGreaterThanOrEqual(0)
  if (p.today?.target !== null && p.today?.target !== undefined) expect(p.today.target).toBeGreaterThanOrEqual(0)
}

describe('損益兩平公式', () => {
  it('初始結果：兩平 250,000、每日 10,000、每日 100 份', () => {
    const p = plan('2026-06-01')
    expect(p.D).toBe(25)
    expect(p.M).toBeCloseTo(0.6)
    expect(ceilMoney(p.breakeven)).toBe(250000)
    expect(ceilMoney(p.baseDaily!)).toBe(10000)
    expect(p.baseUnits).toBe(100)
    expect(ceilMoney(p.today!.target!)).toBe(10000)
    expect(p.today!.units).toBe(100)
    sane(p)
  })

  it('變動成本率模式：M = 1 − 成本率', () => {
    const p = monthPlan({ profile: { ...P, mode: 'rate', costRate: 40 }, month: M, txns: [], overrides: OV, today: '2026-06-01' })
    expect(ceilMoney(p.breakeven)).toBe(250000)
    expect(p.today!.units).toBe(100)
  })

  it('變動成本率模式沒填客單價時不估份數', () => {
    const p = monthPlan({ profile: { ...P, mode: 'rate', costRate: 40, price: 0 }, month: M, txns: [], overrides: OV, today: '2026-06-01' })
    expect(p.ok).toBe(true)
    expect(p.today!.units).toBeNull()
  })

  it('浮點誤差不會讓目標多進位 1 元', () => {
    expect(ceilMoney(150000 / ((100 - 40) / 100))).toBe(250000)
    expect(ceilMoney(10083.333333)).toBe(10084)
  })

  it('自訂盈利目標：目標營收與原始每日目標都含目標利潤', () => {
    const p = monthPlan({ profile: { ...P, goal: 'profit', targetProfit: 30000 }, month: M, txns: [], overrides: OV, today: '2026-06-01' })
    expect(ceilMoney(p.breakeven)).toBe(250000)
    expect(ceilMoney(p.target)).toBe(300000)
    expect(ceilMoney(p.baseDaily!)).toBe(12000)
    expect(p.baseUnits).toBe(120)
  })
})

describe('動態目標重新分攤（規格範例）', () => {
  const d1 = inc('2026-06-01', 8000)
  const d2 = inc('2026-06-02', 7000)
  const d3 = inc('2026-06-03', 12000)

  it('第一天營收 8,000 → 次日每日目標 10,084、101 份', () => {
    expect(shown(plan('2026-06-02', [d1]))).toEqual({ daily: 10084, units: 101 })
    expect(ceilMoney(plan('2026-06-02', [d1]).today!.target!)).toBe(10084)
  })
  it('第二天營收 7,000 → 次日 10,218、103 份', () => {
    expect(shown(plan('2026-06-03', [d1, d2]))).toEqual({ daily: 10218, units: 103 })
  })
  it('第三天營收 12,000 → 次日 10,137、102 份', () => {
    const p = plan('2026-06-04', [d1, d2, d3])
    expect(shown(p)).toEqual({ daily: 10137, units: 102 })
    expect(p.remainingDays).toBe(22)
    expect(p.deltaDaily).toBe(137)
    expect(p.deltaUnits).toBe(2)
    sane(p)
  })
  it('不重複累加已分攤的差額：結果只取決於累計營收與剩餘天數', () => {
    const p = plan('2026-06-04', [d1, d2, d3])
    expect(p.daily).toBeCloseTo((250000 - 27000) / 22, 6)
  })

  it('今日目標是快照：當天新增營收不改變今日目標，結帳後才重新分攤', () => {
    const before = plan('2026-06-02', [d1])
    const during = plan('2026-06-02', [d1, inc('2026-06-02', 3000), inc('2026-06-02', 4000)])
    expect(during.today!.target).toBe(before.today!.target)
    expect(during.daily).toBe(before.daily) // 未結帳：剩餘目標仍含今天
    expect(during.today!.revenue).toBe(7000)
    expect(during.today!.gap).toBe(10084 - 7000)
    const settled = plan('2026-06-02', [d1, d2], { settled: ['2026-06-02'] })
    expect(settled.today!.target).toBe(before.today!.target)
    expect(shown(settled)).toEqual({ daily: 10218, units: 103 })
    expect(settled.remainingDays).toBe(23)
  })
})

describe('今日情境', () => {
  it('低於目標：顯示差額與份數', () => {
    const t = plan('2026-06-01', [inc('2026-06-01', 6000)]).today!
    expect(t.gap).toBe(4000)
    expect(t.gapUnits).toBe(40)
    expect(t.rate).toBeCloseTo(0.6)
  })
  it('超過目標：差額 0、記錄超出金額，結帳後剩餘目標下降', () => {
    const p = plan('2026-06-01', [inc('2026-06-01', 13000)], { settled: ['2026-06-01'] })
    expect(p.today!.gap).toBe(0)
    expect(p.today!.over).toBe(3000)
    expect(ceilMoney(p.daily!)).toBe(9875)
    expect(p.deltaDaily).toBe(-125)
  })
  it('今天零營收：達成率 0，結帳後差額平均分到剩餘日', () => {
    const p = plan('2026-06-01', [], { settled: ['2026-06-01'] })
    expect(p.today!.rate).toBe(0)
    expect(ceilMoney(p.daily!)).toBe(10417)
    sane(p)
  })
  it('今天公休：沒有今日目標，顯示下一個營業日目標', () => {
    const p = plan('2026-06-28', [inc('2026-06-10', 100000)])
    expect(p.today!.open).toBe(false)
    expect(p.today!.target).toBeNull()
    expect(p.remainingDays).toBe(0)
    sane(p)
  })
})

describe('月份情境', () => {
  it('提前達成損益兩平：目標歸 0、不出現負數，顯示超過兩平的估算盈利', () => {
    const txns = Array.from({ length: 10 }, (_, i) => inc(`2026-06-${String(i + 1).padStart(2, '0')}`, 30000))
    const p = plan('2026-06-11', txns)
    expect(p.breakevenReached).toBe(true)
    expect(p.remaining).toBe(0)
    expect(p.daily).toBe(0)
    expect(p.today!.target).toBe(0)
    expect(p.overProfit).toBeCloseTo((300000 - 250000) * 0.6)
    sane(p)
  })
  it('剩餘營業天數為 0：不除以 0，顯示尚差金額', () => {
    const p = plan('2026-06-30', [inc('2026-06-10', 100000)])
    expect(p.remainingDays).toBe(0)
    expect(p.daily).toBeNull()
    expect(ceilMoney(p.remaining)).toBe(150000)
    sane(p)
  })
  it('臨時公休／增加營業日會重新計算', () => {
    const base = plan('2026-06-04', [inc('2026-06-01', 8000)])
    const closed = plan('2026-06-04', [inc('2026-06-01', 8000)], { overrides: { closed: [...OV.closed, '2026-06-20'], extra: [] } })
    const extra = plan('2026-06-04', [inc('2026-06-01', 8000)], { overrides: { closed: OV.closed.slice(1), extra: [] } })
    expect(closed.D).toBe(24)
    expect(extra.D).toBe(26)
    expect(closed.daily!).toBeGreaterThan(base.daily!)
    expect(extra.daily!).toBeLessThan(base.daily!)
  })
  it('修改歷史營收會重新計算', () => {
    const a = plan('2026-06-03', [inc('2026-06-01', 8000), inc('2026-06-02', 7000)])
    const b = plan('2026-06-03', [inc('2026-06-01', 9000), inc('2026-06-02', 7000)])
    expect(a.daily! - b.daily!).toBeCloseTo(1000 / 23, 6)
  })
  it('月底預估：尚無完成營業日時不顯示', () => {
    expect(plan('2026-06-01').forecast).toBeNull()
    const p = plan('2026-06-03', [inc('2026-06-01', 8000), inc('2026-06-02', 12000)])
    expect(p.avgDaily).toBe(10000)
    expect(p.forecast).toBeCloseTo(10000 * 25 * 0.6 - 150000)
  })
  it('A／B／C 三種盈虧資訊分開', () => {
    const p = plan('2026-06-03', [inc('2026-06-01', 8000), inc('2026-06-02', 12000), inc('2026-06-03', 5000)])
    expect(p.contribution).toBeCloseTo(25000 * 0.6) // A 含今天營收
    expect(p.toDate).toBeCloseTo(25000 * 0.6 - 150000 * (3 / 25)) // B 估算
    expect(p.forecast).toBeCloseTo(10000 * 25 * 0.6 - 150000) // C 只用已完成營業日
  })
  it('跨月份：過去月份全部營業日都完成，未來月份沒有今日目標', () => {
    const past = monthPlan({ profile: P, month: M, txns: [inc('2026-06-05', 200000)], overrides: OV, today: '2026-07-15' })
    expect(past.phase).toBe('past')
    expect(past.doneDays).toBe(25)
    expect(past.today).toBeNull()
    expect(past.forecast).toBeCloseTo(200000 * 0.6 - 150000)
    const future = monthPlan({ profile: P, month: '2026-08', txns: [], today: '2026-07-15' })
    expect(future.phase).toBe('future')
    expect(future.forecast).toBeNull()
    expect(future.today).toBeNull()
  })
})

describe('防止重複計算', () => {
  it('進貨不增加目標（已含在變動成本）', () => {
    const p = plan('2026-06-02', [{ date: '2026-06-01', cat: 'purchase', sub: 'egg', amount: 1800 }])
    expect(p.A).toBe(0)
    expect(ceilMoney(p.breakeven)).toBe(250000)
  })
  it('已含在固定成本的支出不增加目標；額外費用才增加', () => {
    const p = plan('2026-06-02', [
      { date: '2026-06-01', cat: 'expense', sub: 'rent', amount: 150000 },
      { date: '2026-06-01', cat: 'expense', sub: 'repair', amount: 600 },
    ])
    expect(p.A).toBe(600)
    expect(ceilMoney(p.breakeven)).toBe(251000)
    expect(ceilMoney(p.baseDaily!)).toBe(10000) // 原始每日目標不含 A
  })
  it('個別交易可覆寫是否已含在成本模型', () => {
    expect(costIncluded({ cat: 'expense', sub: 'repair', inModel: true }, P)).toBe(true)
    expect(costIncluded({ cat: 'expense', sub: 'rent', inModel: false }, P)).toBe(false)
  })
  it('損耗：預設已含在變動成本；設定為未含時才增加目標', () => {
    const loss: TxnLike = { date: '2026-06-01', cat: 'loss', sub: 'scrap', amount: 150 }
    expect(plan('2026-06-02', [loss]).A).toBe(0)
    expect(monthPlan({ profile: { ...P, lossInModel: false }, month: M, txns: [loss], overrides: OV, today: '2026-06-02' }).A).toBe(150)
  })
  it('非營業金流不算營收', () => {
    const p = plan('2026-06-02', [{ date: '2026-06-01', cat: 'nonop', sub: 'ownerIn', amount: 50000 }])
    expect(p.revenue).toBe(0)
    expect(p.A).toBe(0)
  })
})

describe('無效設定', () => {
  it.each([
    ['變動成本等於售價', { unitCost: 100 }],
    ['變動成本大於售價', { unitCost: 120 }],
    ['售價為 0', { price: 0 }],
    ['成本率 100%', { mode: 'rate' as const, costRate: 100 }],
    ['成本率超過 100%', { mode: 'rate' as const, costRate: 130 }],
  ])('%s：提示修正，不出現 Infinity／NaN', (_, patch) => {
    const p = monthPlan({ profile: { ...P, ...patch }, month: M, txns: [inc('2026-06-01', 5000)], overrides: OV, today: '2026-06-02' })
    expect(p.ok).toBe(false)
    expect(p.reason).toBeTruthy()
    sane(p)
    expect(marginOf({ ...P, ...patch }).ok).toBe(false)
  })
  it('沒有營業日：提示調整', () => {
    const p = monthPlan({ profile: { ...P, weekdays: Array(7).fill(false) }, month: M, txns: [], today: '2026-06-02' })
    expect(p.ok).toBe(false)
    expect(p.reason).toMatch(/營業日/)
    sane(p)
  })
})

describe('營業日', () => {
  it('每週公休與國定假日', () => {
    const sunOff = { ...P, weekdays: [false, true, true, true, true, true, true] }
    expect(businessDays(sunOff, '2026-10').length).toBe(27) // 10 月有 4 個週日
    expect(businessDays({ ...sunOff, holidaysOpen: false }, '2026-10')).not.toContain('2026-10-10')
    expect(businessDays({ ...sunOff, holidaysOpen: true }, '2026-10')).toContain('2026-10-10')
  })
})

describe('損益試算', () => {
  const base = { mode: 'unit' as const, price: 100, unitCost: 40, costRate: 40, fixed: 150000, days: 25, targetProfit: 0 }
  it('基準', () => {
    const r = simulate(base)
    expect(r.ok && [ceilMoney(r.breakeven), ceilMoney(r.daily), r.dailyUnits, r.monthlyUnits]).toEqual([250000, 10000, 100, 2500])
  })
  it('漲價 5 元：每日份數下降', () => {
    const r = simulate({ ...base, price: 105 })
    expect(r.ok && r.dailyUnits).toBe(93) // 150000 ÷ (65/105) ÷ 25 ÷ 105 = 92.3 → 無條件進位 93
  })
  it('多聘一位員工、少營業兩天、多賺 3 萬', () => {
    const hire = simulate({ ...base, fixed: 180000 })
    expect(hire.ok && ceilMoney(hire.daily)).toBe(12000)
    const fewer = simulate({ ...base, days: 23 })
    expect(fewer.ok && ceilMoney(fewer.daily)).toBe(10870)
    const more = simulate({ ...base, targetProfit: 30000 })
    expect(more.ok && [ceilMoney(more.target), more.targetDailyUnits]).toEqual([300000, 120])
  })
  it('無效輸入回傳原因', () => {
    expect(simulate({ ...base, unitCost: 100 }).ok).toBe(false)
    expect(simulate({ ...base, days: 0 }).ok).toBe(false)
  })
})

describe('月中開始使用', () => {
  it('不把開始前的日子當成零營收；固定成本依剩餘營業日比例計入', () => {
    const p = plan('2026-06-11', [], { startDate: '2026-06-11' })
    expect(p.D).toBe(15)
    expect(p.ratio).toBeCloseTo(0.6)
    expect(ceilMoney(p.breakeven)).toBe(150000)
    expect(ceilMoney(p.today!.target!)).toBe(10000) // 與整月的原始每日目標相同
    expect(p.forecast).toBeNull() // 沒有完成營業日，不顯示虛假預測
    expect(p.series.every((d) => d.date >= '2026-06-11')).toBe(true)
    sane(p)
  })
  it('沒有 startDate 時整月計算（月中才開始會被誤判為落後）', () => {
    const p = plan('2026-06-11')
    expect(ceilMoney(p.today!.target!)).toBe(16667)
  })
  it('開始日在其他月份時不影響', () => {
    expect(plan('2026-06-11', [], { startDate: '2026-05-20' }).D).toBe(25)
  })
})

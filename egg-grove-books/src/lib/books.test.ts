import { describe, expect, it } from 'vitest'
import {
  addMonths, amortFor, amortProgress, cashDiff, countsTotal, emptyCounts, emptyData, monthOf, monthSummary,
  parseData, recurringFrom, yearCsv, yearSummary, type Data, type Entry,
setMonthIncome, upsertExpense, } from './books'

let n = 0
const e = (month: string, cat: Entry['cat'], amount: number, payee?: string): Entry => ({ id: `e${++n}`, month, cat, amount, at: n, ...(payee ? { payee } : {}) })

describe('月份', () => {
  it('跨年加減', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(addMonths('2026-03', -14)).toBe('2025-01')
  })
  it('以台北時間判斷月份', () => {
    expect(monthOf(new Date('2026-12-31T16:30:00Z'))).toBe('2027-01')
    expect(monthOf(new Date('2026-12-31T15:59:00Z'))).toBe('2026-12')
  })
})

describe('攤提', () => {
  const a = { id: 'a', name: '冷凍櫃', total: 100000, months: 3, start: '2026-11' }
  it('平均分攤，餘數放最後一期，總和等於總額', () => {
    expect([amortFor(a, '2026-10'), amortFor(a, '2026-11'), amortFor(a, '2026-12'), amortFor(a, '2027-01'), amortFor(a, '2027-02')]).toEqual([0, 33333, 33333, 33334, 0])
  })
  it('進度', () => {
    expect(amortProgress(a, '2026-12')).toMatchObject({ period: 2, months: 3, paid: 66666, remaining: 33334, active: true, end: '2027-01' })
  })
  it('無效設定不產生金額', () => {
    expect(amortFor({ ...a, months: 0 }, '2026-11')).toBe(0)
    expect(amortFor({ ...a, total: Number.NaN }, '2026-11')).toBe(0)
  })
})

describe('月結與年度加總', () => {
  const d: Data = { ...emptyData(), entries: [
    e('2026-01', 'income', 130000), e('2026-01', 'rent', 30000), e('2026-01', 'loan', 15000),
    e('2026-01', 'salary', 28000, '小美'), e('2026-01', 'salary', 26000, '阿明'), e('2026-01', 'salary', 2000, '小美'),
    e('2026-01', 'tax', 3000),
    e('2026-02', 'income', 90000), e('2026-02', 'rent', 30000), e('2026-02', 'salary', 70000, '小美'),
    e('2025-12', 'income', 999999),
  ], amort: [{ id: 'a', name: '餐車', total: 120000, months: 12, start: '2026-01' }] }

  it('一月：收入 13 萬，扣租金、貸款、薪水、攤提、稅金', () => {
    const s = monthSummary(d, '2026-01')
    expect(s.income).toBe(130000)
    expect(s.byCat).toEqual({ rent: 30000, loan: 15000, salary: 56000, amort: 10000, tax: 3000, other: 0 })
    expect(s.expense).toBe(114000)
    expect(s.surplus).toBe(16000)
    expect(s.salaryByPayee).toEqual([{ payee: '小美', amount: 30000 }, { payee: '阿明', amount: 26000 }])
    expect(s.autoAmort).toEqual([{ id: 'a', name: '餐車', amount: 10000, period: 1, months: 12 }])
  })
  it('虧損月份是負數', () => {
    expect(monthSummary(d, '2026-02').surplus).toBe(90000 - 30000 - 70000 - 10000)
  })
  it('全年加總 1～12 月，不含別的年份', () => {
    const y = yearSummary(d, 2026)
    expect(y.income).toBe(220000)
    expect(y.byCat.amort).toBe(120000)
    expect(y.surplus).toBe(16000 + -20000 + -10000 * 10)
    expect(y.surplus).toBe(y.months.reduce((s, m) => s + m.surplus, 0))
    expect(y.cumulative[11]).toBe(y.surplus)
    expect(y.activeMonths).toBe(12) // 攤提每個月都有
    expect(y.salaryByPayee[0]).toEqual({ payee: '小美', amount: 100000 })
  })
  it('沒有資料的年份全是 0，不出現 NaN', () => {
    const y = yearSummary(emptyData(), 2030)
    expect(y.surplus).toBe(0)
    expect(y.avgSurplus).toBeNull()
  })
  it('複製上月固定支出，不含收入', () => {
    let k = 0
    const c = recurringFrom(d, '2026-01', '2026-03', () => `n${++k}`, 1000)
    expect(c.map((x) => x.cat)).toEqual(['rent', 'loan', 'salary', 'salary', 'salary', 'tax'])
    expect(c.every((x) => x.month === '2026-03' && x.id.startsWith('n'))).toBe(true)
    expect(c[2].payee).toBe('小美')
  })
  it('CSV：有 BOM、全年合計列、防公式注入', () => {
    const csv = yearCsv({ ...d, entries: [...d.entries, { ...e('2026-03', 'other', 100), note: '=HYPERLINK("x")' }] }, 2026)
    expect(csv.startsWith('\ufeff月份,收入')).toBe(true)
    expect(csv).toContain('全年合計,220000')
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
  })
})

describe('收銀台預備金', () => {
  const std = { 1000: 0, 500: 2, 100: 20, 50: 10, 10: 30, 5: 20, 1: 20 }
  it('標準預備金總額', () => {
    expect(countsTotal(std)).toBe(1000 + 2000 + 500 + 300 + 100 + 20)
  })
  it('月底盤點：多的取出、少的要補', () => {
    const r = cashDiff(std, { ...std, 500: 5, 100: 18, 1: 23 })
    expect(r.rows.find((x) => x.denom === 500)).toMatchObject({ diff: 3, amount: 1500 })
    expect(r.rows.find((x) => x.denom === 100)).toMatchObject({ diff: -2, amount: -200 })
    expect(r.takeOut).toBe(1503)
    expect(r.topUp).toBe(200)
    expect(r.net).toBe(1303)
    expect(r.balanced).toBe(false)
    expect(cashDiff(std, std).balanced).toBe(true)
  })
  it('空白數量視為 0', () => {
    expect(cashDiff(std, emptyCounts()).countedTotal).toBe(0)
  })
})

describe('備份匯入驗證', () => {
  it('正確備份可匯入', () => {
    const d = { ...emptyData(), entries: [e('2026-01', 'income', 130000)], staff: ['小美', '小美', ' '] }
    const r = parseData({ app: 'egg-grove-books', data: d })
    expect(r.ok && r.data.entries.length).toBe(1)
    expect(r.ok && r.data.staff).toEqual(['小美'])
  })
  it('拒絕錯誤資料', () => {
    expect(parseData({ app: 'other' }).ok).toBe(false)
    expect(parseData({ ...emptyData(), entries: [{ ...e('2026-13', 'income', 1) }] }).ok).toBe(false)
    expect(parseData({ ...emptyData(), entries: [{ ...e('2026-01', 'income', -5) }] }).ok).toBe(false)
    expect(parseData({ ...emptyData(), entries: [{ ...e('2026-01', 'hack' as never, 5) }] }).ok).toBe(false)
    expect(parseData({ ...emptyData(), float: { 500: -1 } }).ok).toBe(false)
  })
})

describe('本月收入一筆、支出欄位、店家資料', () => {
  let n = 0
  const id = () => `n${++n}`
  it('收入設成一筆；原本多筆會合併、保留備註；清空就移除', () => {
    let d = emptyData()
    d = setMonthIncome(d, '2026-12', 50000, id, 1)
    d = { ...d, entries: [...d.entries, { id: 'x', month: '2026-12', cat: 'income', amount: 30000, at: 2, note: '第二筆' }] }
    expect(monthSummary(d, '2026-12').income).toBe(80000)
    d = setMonthIncome(d, '2026-12', 100000, id, 3)
    const inc = d.entries.filter((e) => e.cat === 'income')
    expect(inc).toHaveLength(1)
    expect(inc[0]).toMatchObject({ amount: 100000, note: '第二筆', at: 1 })
    expect(monthSummary(setMonthIncome(d, '2026-12', null, id), '2026-12').income).toBe(0)
  })
  it('支出欄位：有金額就新增或更新，清空金額就先移除', () => {
    let d = emptyData()
    const e = { id: 'r1', month: '2026-12', cat: 'rent' as const, amount: 30000, at: 1 }
    d = upsertExpense(d, e)
    d = upsertExpense(d, { ...e, cat: 'loan', amount: 15000 })
    expect(monthSummary(d, '2026-12').byCat).toMatchObject({ rent: 0, loan: 15000 })
    expect(upsertExpense(d, { ...e, amount: 0 }).entries).toHaveLength(0)
    expect(upsertExpense(emptyData(), { ...e, amount: 0 })).toEqual(emptyData())
  })
  it('備份會保留店名與 Logo，不合法的圖片會被丟掉', () => {
    const logo = 'data:image/png;base64,AAAA'
    const r = parseData({ ...emptyData(), profile: { name: ' 艾格森蛋餅 ', logo } })
    expect(r.ok && r.data.profile).toEqual({ name: '艾格森蛋餅', logo })
    const bad = parseData({ ...emptyData(), profile: { name: 'A', logo: 'javascript:alert(1)' } })
    expect(bad.ok && bad.data.profile).toEqual({ name: 'A' })
  })
})

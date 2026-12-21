import { describe, expect, it } from 'vitest'
import { fixedPlan, forecast, operatingProfit, outstanding, summarize, vendorStats } from '../lib/finance'
import { DEFAULT_SETTINGS, emptyData, type AppData, type Txn } from '../lib/store'
import { catOf } from '../lib/categories'

let i = 0
const tx = (date: string, sub: string, amount: number, extra: Partial<Txn> = {}): Txn => ({
  id: `t${i++}`, date, cat: catOf(sub)!, sub, name: sub, amount, paid: true, paidDate: date, createdAt: 0, ...extra,
})

describe('收支結餘依實際收付日期', () => {
  const txns = [
    tx('2026-05-10', 'cash', 12000),
    tx('2026-05-10', 'delivery', 3000, { paid: false, paidDate: undefined }),
    tx('2026-05-10', 'meat', 2200, { paid: false, paidDate: undefined }),
    tx('2026-05-10', 'egg', 1800),
    tx('2026-05-10', 'cleaning', 350),
    tx('2026-05-10', 'scrap', 150),
    tx('2026-05-10', 'ownerIn', 5000),
  ]
  it('當日', () => {
    const s = summarize(txns, '2026-05-10', '2026-05-10')
    expect(s).toMatchObject({
      income: 15000, incomeReceived: 12000, purchase: 4000, expense: 350, spend: 4350, loss: 150,
      cashIn: 12000, cashOut: 2150, balance: 9850, unpaidInRange: 2200, unreceivedInRange: 3000, nonopIn: 5000,
    })
  })
  it('損耗不從結餘扣除、非營業金流不算營收', () => {
    const s = summarize([tx('2026-05-10', 'scrap', 500), tx('2026-05-10', 'ownerIn', 9000)], '2026-05-10', '2026-05-10')
    expect(s.balance).toBe(0)
    expect(s.income).toBe(0)
  })
})

describe('應付帳款：付清不重複計入進貨成本', () => {
  const unpaid = tx('2026-04-28', 'meat', 2200, { paid: false, paidDate: undefined })
  const paidLater = { ...unpaid, paid: true, paidDate: '2026-05-05' }
  it('付清前列入應付', () => {
    expect(outstanding([unpaid], '2026-05-01').payable).toBe(2200)
  })
  it('付清後：4 月進貨成本不變、5 月才有現金支出', () => {
    const apr = summarize([paidLater], '2026-04-01', '2026-04-30')
    const may = summarize([paidLater], '2026-05-01', '2026-05-31')
    expect(apr.purchase).toBe(2200)
    expect(apr.cashOut).toBe(0)
    expect(apr.unpaidInRange).toBe(2200)
    expect(may.purchase).toBe(0) // 不重複計入進貨
    expect(may.cashOut).toBe(2200)
    expect(outstanding([paidLater], '2026-05-31').payable).toBe(0)
    expect(outstanding([paidLater], '2026-05-01').payable).toBe(2200) // 付款日前仍是應付
  })
})

describe('固定開銷不重複扣除', () => {
  it('預算與已記帳取較大者', () => {
    const s = summarize([tx('2026-05-01', 'rent', 28000), tx('2026-05-15', 'utilities', 3000), tx('2026-05-15', 'gas', 900)], '2026-05-01', '2026-05-31')
    const fp = fixedPlan({ ...DEFAULT_SETTINGS, rent: 25000, utilities: 5000, payroll: 30000, otherFixed: 1000 }, s)
    expect(fp.planned).toBe(28000 + 5000 + 30000 + 1000)
    expect(fp.recordedFixed).toBe(31900)
    expect(fp.remaining).toBe(0 + 1100 + 30000 + 1000)
  })
})

describe('營業利潤需要庫存資料', () => {
  const s = summarize([tx('2026-05-10', 'cash', 100000), tx('2026-05-10', 'food', 40000), tx('2026-05-10', 'cleaning', 2000)], '2026-05-01', '2026-05-31')
  it('沒有庫存：不宣稱淨利', () => {
    const p = operatingProfit(DEFAULT_SETTINGS, s)
    expect(p.available).toBe(false)
  })
  it('有期初期末庫存', () => {
    const p = operatingProfit({ ...DEFAULT_SETTINGS, invStart: 10000, invEnd: 15000, rent: 20000 }, s)
    expect(p).toEqual({ available: true, cogs: 35000, opExpense: 22000, profit: 43000 })
  })
})

describe('月底預測與損益兩平', () => {
  const d: AppData = { ...emptyData(), txns: [] }
  for (let day = 1; day <= 10; day++) {
    const date = `2026-05-${String(day).padStart(2, '0')}`
    d.txns.push(tx(date, 'cash', 10000), tx(date, 'food', 4000))
  }
  const settings = { ...DEFAULT_SETTINGS, rent: 30000, payroll: 30000, avgTicket: 150, openDays: 25 }
  it('估算', () => {
    const f = forecast(d, '2026-05', settings, '2026-05-10')
    expect(f.recordedDays).toBe(10)
    expect(f.varRate).toBeCloseTo(0.4)
    expect(f.projIncome).toBe(250000)
    expect(f.projBalance).toBeCloseTo(250000 * 0.6 - 60000)
    expect(f.breakEven).toBeCloseTo(100000)
    expect(f.gap).toBeCloseTo(0)
    expect(f.status).toBe('reached')
  })
  it('未達時換算單數與每日所需', () => {
    const f = forecast(d, '2026-05', { ...settings, rent: 60000 }, '2026-05-10')
    expect(f.breakEven).toBeCloseTo(150000)
    expect(f.gap).toBeCloseTo(50000)
    expect(f.ordersNeeded).toBe(334)
    expect(f.daysLeft).toBe(15)
    expect(f.requiredDaily).toBeCloseTo(50000 / 15)
    expect(f.status).toBe('behind')
  })
})

describe('廠商統計', () => {
  it('當月進貨、未付、常用付款方式', () => {
    const d: AppData = {
      ...emptyData(),
      vendors: [{ id: 'v', name: '肉商', aliases: [], sub: 'meat', terms: 'monthly', createdAt: 0 }],
      txns: [
        tx('2026-04-30', 'meat', 1000, { vendorId: 'v', paid: false, paidDate: undefined, method: 'transfer' }),
        tx('2026-05-02', 'meat', 2000, { vendorId: 'v', method: 'transfer' }),
        tx('2026-05-03', 'meat', 3000, { vendorId: 'v', paid: false, paidDate: undefined, method: 'cash' }),
      ],
    }
    expect(vendorStats(d, '2026-05')[0]).toMatchObject({ monthPurchase: 5000, monthPaid: 2000, monthCount: 2, unpaid: 4000, commonMethod: 'transfer' })
  })
})

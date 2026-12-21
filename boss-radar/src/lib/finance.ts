// 財務計算：營收／實際入帳／進貨／已付款支出／應付帳款／收支結餘／損耗／營業利潤
// 原則：
//  1. 收支結餘依「實際收付款日期」計算（現金基礎），不是淨利。
//  2. 進貨未付款＝應付帳款；日後付款只改付款日，不再計入一次進貨成本。
//  3. 損耗獨立統計，不從結餘再扣一次（成本已在進貨中）。
//  4. 非營業金流（老闆投入、私人提款、借還款）不算營收或費用。
//  5. 沒有期初、期末庫存就不宣稱算出營業利潤。
import { FIXED_SUBS, NONOP_SIGN, type Cat } from './categories'
import { daysInMonth, monthOf } from './date'
import type { AppData, MonthSettings, Txn } from './store'

export interface Summary {
  /** 營業收入（依交易日期） */
  income: number
  /** 其中已入帳 */
  incomeReceived: number
  purchase: number
  expense: number
  /** 支出合計＝進貨＋額外支出（依交易日期） */
  spend: number
  loss: number
  nonopIn: number
  nonopOut: number
  /** 區間內實際收到的營業收入（依入帳日期） */
  cashIn: number
  /** 區間內實際付出的進貨與支出（依付款日期，含付清以前的貨款） */
  cashOut: number
  /** 收支結餘＝cashIn − cashOut */
  balance: number
  /** 區間內發生、到區間結束仍未付的金額 */
  unpaidInRange: number
  unreceivedInRange: number
  bySub: Record<string, number>
  count: number
}

const inRange = (d: string | undefined, from: string, to: string) => !!d && d >= from && d <= to

export function summarize(txns: Txn[], from: string, to: string): Summary {
  const s: Summary = {
    income: 0, incomeReceived: 0, purchase: 0, expense: 0, spend: 0, loss: 0, nonopIn: 0, nonopOut: 0,
    cashIn: 0, cashOut: 0, balance: 0, unpaidInRange: 0, unreceivedInRange: 0, bySub: {}, count: 0,
  }
  for (const t of txns) {
    const settle = t.paid ? t.paidDate ?? t.date : undefined
    if (inRange(t.date, from, to)) {
      s.count++
      s.bySub[t.sub] = (s.bySub[t.sub] ?? 0) + t.amount
      if (t.cat === 'income') {
        s.income += t.amount
        if (t.paid && settle! <= to) s.incomeReceived += t.amount
        else s.unreceivedInRange += t.amount
      } else if (t.cat === 'purchase' || t.cat === 'expense') {
        s[t.cat] += t.amount
        if (!t.paid || settle! > to) s.unpaidInRange += t.amount
      } else if (t.cat === 'loss') s.loss += t.amount
      else if (t.cat === 'nonop') {
        if ((NONOP_SIGN[t.sub] ?? 1) > 0) s.nonopIn += t.amount
        else s.nonopOut += t.amount
      }
    }
    if (inRange(settle, from, to)) {
      if (t.cat === 'income') s.cashIn += t.amount
      else if (t.cat === 'purchase' || t.cat === 'expense') s.cashOut += t.amount
    }
  }
  s.spend = s.purchase + s.expense
  s.balance = s.cashIn - s.cashOut
  return s
}

export const monthRange = (month: string) => [`${month}-01`, `${month}-${String(daysInMonth(month)).padStart(2, '0')}`] as const

/** 截至某日仍未付的廠商貨款與支出（所有月份） */
export function outstanding(txns: Txn[], asOf: string) {
  let payable = 0
  let receivable = 0
  for (const t of txns) {
    if (t.date > asOf) continue
    const open = !t.paid || (t.paidDate ?? t.date) > asOf
    if (!open) continue
    if (t.cat === 'purchase' || t.cat === 'expense') payable += t.amount
    else if (t.cat === 'income') receivable += t.amount
  }
  return { payable, receivable }
}

// ---------- 廠商統計 ----------
export interface VendorStat {
  vendorId: string
  name: string
  monthPurchase: number
  monthPaid: number
  monthCount: number
  unpaid: number
  totalPurchase: number
  lastDate?: string
  commonMethod?: string
}

export function vendorStats(d: AppData, month: string): VendorStat[] {
  const map = new Map<string, VendorStat>()
  const methods = new Map<string, Record<string, number>>()
  for (const v of d.vendors) map.set(v.id, { vendorId: v.id, name: v.name, monthPurchase: 0, monthPaid: 0, monthCount: 0, unpaid: 0, totalPurchase: 0 })
  for (const t of d.txns) {
    if (!t.vendorId || !map.has(t.vendorId)) continue
    const st = map.get(t.vendorId)!
    st.totalPurchase += t.amount
    if (!t.paid) st.unpaid += t.amount
    if (monthOf(t.date) === month) {
      st.monthPurchase += t.amount
      st.monthCount++
      if (t.paid) st.monthPaid += t.amount
    }
    if (!st.lastDate || t.date > st.lastDate) st.lastDate = t.date
    if (t.method) {
      const m = methods.get(t.vendorId) ?? {}
      m[t.method] = (m[t.method] ?? 0) + 1
      methods.set(t.vendorId, m)
    }
  }
  for (const [id, m] of methods) {
    const best = Object.entries(m).sort((a, b) => b[1] - a[1])[0]
    if (best) map.get(id)!.commonMethod = best[0]
  }
  return [...map.values()].sort((a, b) => b.monthPurchase - a.monthPurchase || b.unpaid - a.unpaid)
}

// ---------- 每日序列 ----------
export function dailySeries(txns: Txn[], month: string, cat: Cat): number[] {
  const arr = Array.from({ length: daysInMonth(month) }, () => 0)
  for (const t of txns) if (t.cat === cat && monthOf(t.date) === month) arr[Number(t.date.slice(8)) - 1] += t.amount
  return arr
}

// ---------- 固定開銷（預算 vs 已記帳，取較大者，避免重複扣除） ----------
export function fixedPlan(s: MonthSettings, sum: Summary) {
  const rec = (k: string) => sum.bySub[k] ?? 0
  const items = {
    rent: { budget: s.rent, recorded: rec('rent') },
    payroll: { budget: s.payroll, recorded: rec('payroll') },
    utilities: { budget: s.utilities, recorded: rec('utilities') + rec('gas') },
    other: { budget: s.otherFixed, recorded: 0 },
  }
  const planned = Object.values(items).reduce((a, x) => a + Math.max(x.budget, x.recorded), 0)
  const recordedFixed = FIXED_SUBS.reduce((a, k) => a + rec(k), 0)
  /** 尚未記帳、但預算內一定會發生的固定開銷 */
  const remaining = Object.values(items).reduce((a, x) => a + Math.max(0, x.budget - x.recorded), 0)
  return { items, planned, recordedFixed, remaining }
}

// ---------- 月底營運預測（估算） ----------
export interface Forecast {
  recordedDays: number
  openDays: number
  daysLeft: number
  dailyIncome: number
  projIncome: number
  /** 進貨＋變動雜支 占營收比 */
  varRate: number | null
  fixedPlanned: number
  projBalance: number | null
  breakEven: number | null
  gap: number | null
  ordersNeeded: number | null
  requiredDaily: number | null
  progress: number | null
  status: 'reached' | 'near' | 'behind' | 'unknown'
  isPast: boolean
}

export function forecast(d: AppData, month: string, settings: MonthSettings, todayS: string): Forecast {
  const [from, to] = monthRange(month)
  const sum = summarize(d.txns, from, to)
  const fp = fixedPlan(settings, sum)
  const incomeDays = new Set(d.txns.filter((t) => t.cat === 'income' && monthOf(t.date) === month && t.date <= todayS).map((t) => t.date))
  const recordedDays = incomeDays.size
  const isPast = month < monthOf(todayS)
  const openDays = Math.max(settings.openDays, recordedDays)
  const daysLeft = isPast ? 0 : Math.max(0, openDays - recordedDays)
  const dailyIncome = recordedDays ? sum.income / recordedDays : 0
  const projIncome = sum.income + dailyIncome * daysLeft
  const variable = sum.purchase + sum.expense - fp.recordedFixed
  const varRate = sum.income > 0 ? variable / sum.income : null
  const projBalance = varRate === null ? null : projIncome * (1 - varRate) - fp.planned
  const breakEven = varRate !== null && varRate < 1 ? fp.planned / (1 - varRate) : null
  const gap = breakEven === null ? null : Math.max(0, breakEven - sum.income)
  const ordersNeeded = gap === null || !settings.avgTicket ? null : Math.ceil(gap / settings.avgTicket)
  const requiredDaily = gap === null || daysLeft === 0 ? null : gap / daysLeft
  const progress = breakEven ? sum.income / breakEven : null
  const status: Forecast['status'] =
    progress === null || fp.planned === 0 ? 'unknown' : progress >= 1 ? 'reached' : progress >= 0.8 ? 'near' : 'behind'
  return { recordedDays, openDays, daysLeft, dailyIncome, projIncome, varRate, fixedPlanned: fp.planned, projBalance, breakEven, gap, ordersNeeded, requiredDaily, progress, status, isPast }
}

// ---------- 營業利潤（需要庫存資料） ----------
export type Profit =
  | { available: true; cogs: number; opExpense: number; profit: number }
  | { available: false; reason: string }

export function operatingProfit(settings: MonthSettings, sum: Summary): Profit {
  if (settings.invStart === null || settings.invEnd === null) {
    return { available: false, reason: '缺少期初與期末庫存，無法計算實際營業利潤' }
  }
  const fp = fixedPlan(settings, sum)
  const cogs = settings.invStart + sum.purchase - settings.invEnd
  const opExpense = sum.expense + fp.remaining
  return { available: true, cogs, opExpense, profit: sum.income - cogs - opExpense }
}

export const fmt = (n: number) => (Number.isFinite(n) ? Math.round(n).toLocaleString('zh-TW') : '—')
export const money = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? '—' : `$${fmt(n)}`)
export const signedMoney = (n: number) => (n < 0 ? `−$${fmt(-n)}` : `$${fmt(n)}`)

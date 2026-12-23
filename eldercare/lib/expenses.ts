import type { Expense } from './types'

/** 每人應攤：四捨五入到元，餘數由墊付者吸收 */
export function shareOf(e: Pick<Expense, 'amount' | 'split'>): number {
  if (!e.split.length) return 0
  return Math.round(e.amount / e.split.length)
}

/** 這筆開銷還有誰沒把錢還給墊付者 */
export function unsettledOf(e: Expense): string[] {
  return e.split.filter((p) => p !== e.payer && !e.settled[p])
}

export const isFullySettled = (e: Expense) => unsettledOf(e).length === 0

export const inMonth = (e: Pick<Expense, 'date'>, ym: string) => e.date.startsWith(ym)

export interface MonthSummary {
  total: number
  count: number
  paidBy: Record<string, number> // 每人墊付多少
  topPayer?: { id: string; amount: number }
}

export function monthSummary(list: Expense[], ym: string): MonthSummary {
  const m = list.filter((e) => inMonth(e, ym))
  const paidBy: Record<string, number> = {}
  let total = 0
  for (const e of m) {
    total += e.amount
    paidBy[e.payer] = (paidBy[e.payer] ?? 0) + e.amount
  }
  let topPayer: MonthSummary['topPayer']
  for (const [id, amount] of Object.entries(paidBy)) if (!topPayer || amount > topPayer.amount) topPayer = { id, amount }
  return { total, count: m.length, paidBy, topPayer }
}

export interface Debt {
  from: string // 欠錢的人
  to: string // 墊付的人
  amount: number
}

/** 所有未結清的欠款，同一對人合併 */
export function openDebts(list: Expense[]): Debt[] {
  const map = new Map<string, number>()
  for (const e of list) {
    const s = shareOf(e)
    for (const p of unsettledOf(e)) {
      const k = `${p}>${e.payer}`
      map.set(k, (map.get(k) ?? 0) + s)
    }
  }
  return [...map.entries()].map(([k, amount]) => {
    const [from, to] = k.split('>')
    return { from, to, amount }
  })
}

/** 每個人的未結清狀態：正數＝別人還欠他，負數＝他還欠別人 */
export function balances(list: Expense[]): Record<string, number> {
  const b: Record<string, number> = {}
  for (const d of openDebts(list)) {
    b[d.from] = (b[d.from] ?? 0) - d.amount
    b[d.to] = (b[d.to] ?? 0) + d.amount
  }
  return b
}

export const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`

// 損益兩平與每日動態目標引擎（Boss Radar 的核心）
//
// 符號：F 每月固定成本、P 平均每份售價、V 平均每份變動成本、M 貢獻毛利率、
//       D 本月預計營業天數、E 已完成營業天數、R 本月累計營收、T 目標利潤、
//       A 未包含於原始成本模型的額外費用。
//
//   M = (P − V) ÷ P             （變動成本率模式：M = 1 − 變動成本率）
//   本月損益兩平營收 = (F + A) ÷ M
//   本月目標營收     = (F + A + T) ÷ M
//   原始每日營收目標 = (F + T) ÷ M ÷ D
//   剩餘目標營收     = MAX(0, 本月目標營收 − 已完成營業日的累計營收)
//   最新每日營收目標 = 剩餘目標營收 ÷ 剩餘營業天數
//   每日銷售份數     = 每日營收目標 ÷ P，無條件進位
//
// 原則：
//  - 進貨不是當天成本：食材、包材等已由變動成本（P−V 或成本率）涵蓋，不再扣一次。
//  - 已含在每月固定成本的支出（租金、薪資、水電…）不再扣一次。
//  - 只有「未包含於成本模型」的額外費用與損耗才進入 A，提高本月目標。
//  - 今日目標＝今天開始時的快照：只用「今天以前」的營收計算，今天新增營收不會改變今日目標；
//    今日結帳後，今天才算完成營業日，剩餘營業日的目標才重新分攤。
//  - 內部保留完整精度，顯示時目標金額無條件進位到整數。
import { holidayName } from './holidays'
import { daysInMonth } from './date'

export interface FixedCosts {
  rent: number
  payroll: number
  ownerSalary: number
  utilities: number
  depreciation: number
  insurance: number
  other: number
}

export const FIXED_ITEMS: { key: keyof FixedCosts; label: string; hint?: string }[] = [
  { key: 'rent', label: '店面租金' },
  { key: 'payroll', label: '人事薪資' },
  { key: 'ownerSalary', label: '老闆薪資', hint: '選填，想把自己的薪水算進成本再填' },
  { key: 'utilities', label: '固定水電費' },
  { key: 'depreciation', label: '設備折舊', hint: '設備總價 ÷ 預計使用月數' },
  { key: 'insurance', label: '保險費' },
  { key: 'other', label: '其他固定成本' },
]

export interface Profile {
  fixed: FixedCosts
  /** unit：平均每份售價＋平均每份變動成本；rate：平均變動成本率 */
  mode: 'unit' | 'rate'
  price: number
  unitCost: number
  /** 變動成本率（%）；rate 模式使用 */
  costRate: number
  /** 每週營業日，索引 0＝星期日 */
  weekdays: boolean[]
  holidaysOpen: boolean
  goal: 'breakeven' | 'profit'
  targetProfit: number
  /** 已包含在每月固定成本的支出分類（記帳時不再另外扣） */
  inModelSubs: string[]
  /** 損耗是否已包含在變動成本（成本率） */
  lossInModel: boolean
}

export const DEFAULT_IN_MODEL = ['rent', 'payroll', 'utilities', 'gas']

export const DEFAULT_PROFILE: Profile = {
  fixed: { rent: 0, payroll: 0, ownerSalary: 0, utilities: 0, depreciation: 0, insurance: 0, other: 0 },
  mode: 'unit',
  price: 0,
  unitCost: 0,
  costRate: 40,
  weekdays: [false, true, true, true, true, true, true],
  holidaysOpen: true,
  goal: 'breakeven',
  targetProfit: 0,
  inModelSubs: DEFAULT_IN_MODEL,
  lossInModel: true,
}

const num = (v: unknown, max = 1e10) => {
  const x = Number(v)
  return Number.isFinite(x) && x >= 0 ? Math.min(x, max) : 0
}

export function sanitizeProfile(raw: unknown): Profile {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Profile>
  const f = (o.fixed && typeof o.fixed === 'object' ? o.fixed : {}) as Partial<FixedCosts>
  const fixed = { ...DEFAULT_PROFILE.fixed }
  for (const { key } of FIXED_ITEMS) fixed[key] = Math.round(num(f[key]))
  const wd = Array.isArray(o.weekdays) && o.weekdays.length === 7 ? o.weekdays.map(Boolean) : [...DEFAULT_PROFILE.weekdays]
  return {
    fixed,
    mode: o.mode === 'rate' ? 'rate' : 'unit',
    price: num(o.price, 1e7),
    unitCost: num(o.unitCost, 1e7),
    costRate: num(o.costRate, 1000),
    weekdays: wd,
    holidaysOpen: o.holidaysOpen !== false,
    goal: o.goal === 'profit' ? 'profit' : 'breakeven',
    targetProfit: Math.round(num(o.targetProfit)),
    inModelSubs: Array.isArray(o.inModelSubs) ? o.inModelSubs.filter((s) => typeof s === 'string').slice(0, 40) : [...DEFAULT_IN_MODEL],
    lossInModel: o.lossInModel !== false,
  }
}

export const fixedTotal = (p: Pick<Profile, 'fixed'>) => FIXED_ITEMS.reduce((a, { key }) => a + (p.fixed[key] || 0), 0)
export const targetProfitOf = (p: Pick<Profile, 'goal' | 'targetProfit'>) => (p.goal === 'profit' ? p.targetProfit : 0)

export type Margin =
  | { ok: true; m: number; price: number | null; perUnit: number | null }
  | { ok: false; reason: string; field: 'price' | 'unitCost' | 'costRate' }

/** 貢獻毛利率；設定無效時回傳原因，絕不產生 Infinity／NaN */
export function marginOf(p: Pick<Profile, 'mode' | 'price' | 'unitCost' | 'costRate'>): Margin {
  if (p.mode === 'unit') {
    if (!(p.price > 0)) return { ok: false, reason: '請輸入平均每份售價', field: 'price' }
    if (p.unitCost >= p.price)
      return { ok: false, reason: '平均每份變動成本大於或等於售價，每賣一份都在虧錢，無法打平。請調整售價或成本。', field: 'unitCost' }
    return { ok: true, m: (p.price - p.unitCost) / p.price, price: p.price, perUnit: p.price - p.unitCost }
  }
  if (!(p.costRate >= 0) || p.costRate >= 100)
    return { ok: false, reason: '變動成本率需介於 0% 到 100% 之間（不含 100%），否則賣越多虧越多。', field: 'costRate' }
  const m = 1 - p.costRate / 100
  const price = p.price > 0 ? p.price : null
  return { ok: true, m, price, perUnit: price ? price * m : null }
}

/** 目標金額無條件進位（扣掉浮點誤差，避免 250000.0000001 變成 250001） */
export const ceilMoney = (x: number) => Math.max(0, Math.ceil(x - 1e-6))
export const unitsFor = (revenue: number | null, price: number | null) =>
  revenue === null || !price ? null : Math.max(0, Math.ceil(revenue / price - 1e-7))

// ---------- 營業日 ----------
export interface DayOverrides {
  /** 臨時公休（原本營業的日子） */
  closed: string[]
  /** 臨時增加的營業日（原本公休的日子） */
  extra: string[]
}

const dateOf = (month: string, day: number) => `${month}-${String(day).padStart(2, '0')}`
const dow = (date: string) => new Date(date + 'T00:00:00').getDay()

/** 依每週營業日與國定假日設定，判斷這天原本是否營業（不含臨時調整） */
export function isBaseOpen(p: Pick<Profile, 'weekdays' | 'holidaysOpen'>, date: string) {
  if (!p.weekdays[dow(date)]) return false
  return p.holidaysOpen || !holidayName(date)
}

export function isOpen(p: Pick<Profile, 'weekdays' | 'holidaysOpen'>, date: string, ov?: DayOverrides) {
  return isBaseOpen(p, date) ? !ov?.closed.includes(date) : !!ov?.extra.includes(date)
}

/** 本月實際預計營業日 */
export function businessDays(p: Pick<Profile, 'weekdays' | 'holidaysOpen'>, month: string, ov?: DayOverrides): string[] {
  const out: string[] = []
  for (let d = 1; d <= daysInMonth(month); d++) {
    const date = dateOf(month, d)
    if (isOpen(p, date, ov)) out.push(date)
  }
  return out
}

// ---------- 交易如何進入模型 ----------
export interface TxnLike {
  date: string
  cat: string
  sub: string
  amount: number
  /** 個別覆寫：true＝已含在成本模型，false＝額外費用 */
  inModel?: boolean
}

/** 這筆支出是否已含在原始成本模型（不需另外扣） */
export function costIncluded(t: Pick<TxnLike, 'cat' | 'sub' | 'inModel'>, p: Pick<Profile, 'inModelSubs' | 'lossInModel'>): boolean {
  if (t.cat === 'purchase') return true // 進貨＝變動成本，已由 P−V 或成本率涵蓋
  if (t.cat === 'expense') return t.inModel ?? p.inModelSubs.includes(t.sub)
  if (t.cat === 'loss') return t.inModel ?? p.lossInModel
  return true // 營收、非營業金流不是成本
}

/** 會增加本月兩平目標的額外費用金額（A） */
export const extraCost = (t: TxnLike, p: Pick<Profile, 'inModelSubs' | 'lossInModel'>) =>
  (t.cat === 'expense' || t.cat === 'loss') && !costIncluded(t, p) ? t.amount : 0

// ---------- 月計畫 ----------
export interface DayPoint {
  date: string
  open: boolean
  revenue: number
  /** 當天開始時的營收目標快照（公休日為 null） */
  target: number | null
  status: 'met' | 'missed' | 'today' | 'closed'
}

export interface TodayPlan {
  date: string
  open: boolean
  settled: boolean
  /** 今日目標快照（完整精度）；公休為 null */
  target: number | null
  units: number | null
  revenue: number
  rate: number | null
  /** 距離今日目標尚差（已達標為 0） */
  gap: number
  gapUnits: number | null
  /** 已超過今日目標的金額 */
  over: number
}

export interface Plan {
  month: string
  /** 月中開始使用時的起算日（固定成本依比例計入） */
  partialFrom: string | null
  ratio: number
  phase: 'past' | 'current' | 'future'
  ok: boolean
  reason?: string
  F: number
  A: number
  T: number
  M: number
  price: number | null
  days: string[]
  D: number
  /** 本月損益兩平營收 (F+A)/M */
  breakeven: number
  /** 本月目標營收 (F+A+T)/M */
  target: number
  /** 原始每日營收目標 (F+T)/M/D */
  baseDaily: number | null
  baseUnits: number | null
  /** 本月累計營收（含今天） */
  revenue: number
  /** 已完成營業日的累計營收（用於分攤） */
  revenueDone: number
  doneDays: number
  remainingDays: number
  /** 剩餘目標營收 */
  remaining: number
  /** 重新分攤後每日目標（剩餘營業日為 0 時為 null） */
  daily: number | null
  dailyUnits: number | null
  /** 每日目標增減（顯示用：進位後相減） */
  deltaDaily: number | null
  deltaUnits: number | null
  today: TodayPlan | null
  /** A. 本月已累積貢獻毛利 */
  contribution: number
  /** B. 截至目前估算營運損益（固定成本依營業日比例估算） */
  toDate: number
  elapsedDays: number
  /** C. 月底預估損益（尚無完成營業日時為 null） */
  forecast: number | null
  avgDaily: number | null
  breakevenReached: boolean
  targetReached: boolean
  /** 已超過兩平的估算盈利 */
  overProfit: number
  series: DayPoint[]
}

export interface PlanInput {
  profile: Profile
  month: string
  txns: TxnLike[]
  overrides?: DayOverrides
  today: string
  settled?: string[]
  /**
   * 開始使用日。月中才開始、又沒有補登先前營收時，本月只從這天起算：
   * 之前的營業日不當成「零營收」，固定成本與目標利潤依剩餘營業日比例計入。
   */
  startDate?: string
}

export function monthPlan({ profile: p, month, txns, overrides, today, settled = [], startDate }: PlanInput): Plan {
  const mine = txns.filter((t) => t.date.startsWith(month))
  const allDays = businessDays(p, month, overrides)
  const from = startDate && startDate.slice(0, 7) === month ? startDate : null
  const days = from ? allDays.filter((d) => d >= from) : allDays
  const D = days.length
  const ratio = from && allDays.length ? D / allDays.length : 1
  const F = fixedTotal(p) * ratio
  const T = targetProfitOf(p) * ratio
  const A = mine.reduce((a, t) => a + extraCost(t, p), 0)
  const revByDate = new Map<string, number>()
  for (const t of mine) if (t.cat === 'income') revByDate.set(t.date, (revByDate.get(t.date) ?? 0) + t.amount)
  const R = [...revByDate.values()].reduce((a, b) => a + b, 0)
  const revBefore = (date: string) => [...revByDate].reduce((a, [d, v]) => (d < date ? a + v : a), 0)
  const phase: Plan['phase'] = month < today.slice(0, 7) ? 'past' : month > today.slice(0, 7) ? 'future' : 'current'
  const mg = marginOf(p)

  const base: Plan = {
    month, phase, ok: false, partialFrom: from, ratio, F, A, T, M: 0, price: null, days, D, breakeven: 0, target: 0, baseDaily: null, baseUnits: null,
    revenue: R, revenueDone: 0, doneDays: 0, remainingDays: 0, remaining: 0, daily: null, dailyUnits: null, deltaDaily: null,
    deltaUnits: null, today: null, contribution: 0, toDate: 0, elapsedDays: 0, forecast: null, avgDaily: null,
    breakevenReached: false, targetReached: false, overProfit: 0, series: [],
  }
  if (!mg.ok) return { ...base, reason: mg.reason }
  if (D === 0) return { ...base, reason: '本月沒有營業日，請到基本設定或每日紀錄調整營業日。' }

  const M = mg.m
  const price = mg.price
  const breakeven = (F + A) / M
  const target = (F + A + T) / M
  const baseDaily = (F + T) / M / D

  // 已完成營業日與已完成營收
  const isSettled = settled.includes(today)
  const todayOpen = phase === 'current' && days.includes(today)
  const before = phase === 'past' ? D : phase === 'future' ? 0 : days.filter((d) => d < today).length
  const E = before + (todayOpen && isSettled ? 1 : 0)
  const Rc = phase === 'past' ? R : phase === 'future' ? 0 : revBefore(today) + (isSettled ? revByDate.get(today) ?? 0 : 0)
  const remainingDays = D - E
  const remaining = Math.max(0, target - Rc)
  const daily = remainingDays > 0 ? remaining / remainingDays : null
  const dailyUnits = unitsFor(daily, price)
  const baseUnits = unitsFor(baseDaily, price)

  let todayPlan: TodayPlan | null = null
  if (phase === 'current') {
    const rev = revByDate.get(today) ?? 0
    let t: number | null = null
    if (todayOpen) t = Math.max(0, target - revBefore(today)) / (D - before)
    const shown = t === null ? null : ceilMoney(t)
    const gap = shown === null ? 0 : Math.max(0, shown - rev)
    todayPlan = {
      date: today,
      open: todayOpen,
      settled: isSettled,
      target: t,
      units: unitsFor(t, price),
      revenue: rev,
      rate: shown ? rev / shown : shown === 0 ? 1 : null,
      gap,
      gapUnits: unitsFor(gap, price),
      over: shown === null ? 0 : Math.max(0, rev - shown),
    }
  }

  const elapsed = phase === 'past' ? D : phase === 'future' ? 0 : days.filter((d) => d <= today).length
  const contribution = R * M
  const toDate = contribution - F * (elapsed / D) - A
  const avgDaily = E > 0 ? Rc / E : null
  const forecast = avgDaily === null ? null : avgDaily * D * M - F - A
  const breakevenReached = R >= breakeven - 1e-6
  const targetReached = R >= target - 1e-6

  // 每日目標快照（到今天為止）
  const series: DayPoint[] = []
  const last = phase === 'past' ? daysInMonth(month) : phase === 'future' ? 0 : Number(today.slice(8))
  for (let d = 1; d <= last; d++) {
    const date = dateOf(month, d)
    if (from && date < from) continue
    const open = days.includes(date)
    const revenue = revByDate.get(date) ?? 0
    if (!open && !revenue) continue
    const idx = days.filter((x) => x < date).length
    const tgt = open ? Math.max(0, target - revBefore(date)) / (D - idx) : null
    const status: DayPoint['status'] = !open ? 'closed' : date === today ? 'today' : revenue >= ceilMoney(tgt!) ? 'met' : 'missed'
    series.push({ date, open, revenue, target: tgt, status })
  }

  const shownDaily = daily === null ? null : ceilMoney(daily)
  return {
    ...base,
    ok: true,
    M,
    price,
    breakeven,
    target,
    baseDaily,
    baseUnits,
    revenueDone: Rc,
    doneDays: E,
    remainingDays,
    remaining,
    daily,
    dailyUnits,
    deltaDaily: shownDaily === null ? null : shownDaily - ceilMoney(baseDaily),
    deltaUnits: dailyUnits === null || baseUnits === null ? null : dailyUnits - baseUnits,
    today: todayPlan,
    contribution,
    toDate,
    elapsedDays: elapsed,
    forecast,
    avgDaily,
    breakevenReached,
    targetReached,
    overProfit: breakevenReached ? contribution - F - A : 0,
    series,
  }
}

// ---------- 試算 ----------
export interface SimInput {
  mode: Profile['mode']
  price: number
  unitCost: number
  costRate: number
  fixed: number
  days: number
  targetProfit: number
}

export type SimResult =
  | { ok: false; reason: string }
  | {
      ok: true
      m: number
      price: number | null
      breakeven: number
      daily: number
      dailyUnits: number | null
      monthlyUnits: number | null
      target: number
      targetDaily: number
      targetDailyUnits: number | null
    }

export function simulate(s: SimInput): SimResult {
  const mg = marginOf(s)
  if (!mg.ok) return { ok: false, reason: mg.reason }
  if (!(s.days > 0)) return { ok: false, reason: '每月營業天數需大於 0' }
  const breakeven = s.fixed / mg.m
  const target = (s.fixed + s.targetProfit) / mg.m
  const daily = breakeven / s.days
  const targetDaily = target / s.days
  return {
    ok: true,
    m: mg.m,
    price: mg.price,
    breakeven,
    daily,
    dailyUnits: unitsFor(daily, mg.price),
    monthlyUnits: unitsFor(breakeven, mg.price),
    target,
    targetDaily,
    targetDailyUnits: unitsFor(targetDaily, mg.price),
  }
}

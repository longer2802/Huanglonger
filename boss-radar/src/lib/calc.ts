// 損益兩平計算（純函式，方便單元測試）

export type CalcMode = 'margin' | 'actual'

export interface MonthSettings {
  rent: number
  utilities: number
  payroll: number
  otherFixed: number
  mode: CalcMode
  /** 預估毛利率（%），margin 模式使用；actual 模式在尚無營收時作為推估 */
  marginPct: number
  avgTicket: number
  openDays: number
}

export interface Entry {
  id: string
  date: string // YYYY-MM-DD
  revenue: number
  purchase: number
  note?: string
}

export type Status = 'red' | 'yellow' | 'green'

export interface DayRow {
  date: string
  revenue: number
  purchase: number
  gross: number
  /** 當日結束時本月累計淨利（從 -固定開銷 起算） */
  cumNet: number
  ids: string[]
}

export interface Radar {
  fixed: number
  revenue: number
  purchase: number
  gross: number
  net: number
  /** 實際（或預估）毛利率 0~1 */
  margin: number
  /** 打平所需營收總額 */
  breakEvenRevenue: number
  /** 還差多少營收才打平（已打平為 0） */
  revenueGap: number
  /** 已打平時的淨賺金額（未打平為 0） */
  surplus: number
  /** 毛利 ÷ 固定開銷，0~∞ */
  progress: number
  status: Status
  hasData: boolean
  ordersNeeded: number | null
  recordedDays: number
  dailyAvg: number
  /** 以目前日均營收還要幾天（未打平時） */
  daysNeeded: number | null
  daysLeft: number
  /** 剩餘營業天數內每天需要的營收 */
  requiredDaily: number | null
  /** 第幾個營業日打平（已打平時） */
  brokeEvenOnDay: number | null
  /** 比預計營業天數提早幾天打平 */
  daysEarly: number | null
  /** 預估本月營業天數內能否打平 */
  onTrack: boolean | null
  rows: DayRow[]
}

export const fixedTotal = (s: MonthSettings) =>
  num(s.rent) + num(s.utilities) + num(s.payroll) + num(s.otherFixed)

function num(n: unknown): number {
  const v = Number(n)
  return Number.isFinite(v) && v > 0 ? v : 0
}

export function computeRadar(s: MonthSettings, entries: Entry[]): Radar {
  const fixed = fixedTotal(s)
  const pctMargin = Math.min(Math.max(num(s.marginPct), 0), 100) / 100
  const byDate = new Map<string, DayRow>()
  for (const e of [...entries].sort((a, b) => a.date.localeCompare(b.date))) {
    const r = byDate.get(e.date) ?? { date: e.date, revenue: 0, purchase: 0, gross: 0, cumNet: 0, ids: [] }
    r.revenue += num(e.revenue)
    r.purchase += num(e.purchase)
    r.ids.push(e.id)
    byDate.set(e.date, r)
  }
  const rows = [...byDate.values()]
  let revenue = 0
  let purchase = 0
  let cum = -fixed
  let brokeEvenOnDay: number | null = null
  rows.forEach((r, i) => {
    r.gross = s.mode === 'margin' ? r.revenue * pctMargin : r.revenue - r.purchase
    revenue += r.revenue
    purchase += r.purchase
    cum += r.gross
    r.cumNet = Math.round(cum)
    if (brokeEvenOnDay === null && cum >= 0 && fixed > 0) brokeEvenOnDay = i + 1
  })
  const gross = s.mode === 'margin' ? revenue * pctMargin : revenue - purchase
  const margin =
    s.mode === 'margin' ? pctMargin : revenue > 0 ? Math.max(0, (revenue - purchase) / revenue) : pctMargin
  const net = gross - fixed
  const hasData = rows.length > 0
  const breakEvenRevenue = margin > 0 ? fixed / margin : Infinity
  const broke = net >= 0 && (hasData || fixed === 0)
  const revenueGap = broke ? 0 : margin > 0 ? Math.max(0, breakEvenRevenue - revenue) : Infinity
  const surplus = broke ? net : 0
  const progress = fixed > 0 ? Math.max(0, gross) / fixed : hasData ? 1 : 0
  const status: Status = broke ? 'green' : progress >= 0.8 ? 'yellow' : 'red'
  const recordedDays = rows.length
  const dailyAvg = recordedDays ? revenue / recordedDays : 0
  const openDays = Math.max(0, Math.round(num(s.openDays)))
  const daysLeft = Math.max(0, openDays - recordedDays)
  const finiteGap = Number.isFinite(revenueGap)
  const ordersNeeded = broke ? 0 : finiteGap && num(s.avgTicket) > 0 ? Math.ceil(revenueGap / num(s.avgTicket)) : null
  const daysNeeded = broke ? 0 : finiteGap && dailyAvg > 0 ? Math.ceil(revenueGap / dailyAvg) : null
  const requiredDaily = broke ? 0 : finiteGap && daysLeft > 0 ? revenueGap / daysLeft : null
  const daysEarly = broke && brokeEvenOnDay !== null ? Math.max(0, openDays - brokeEvenOnDay) : null
  const onTrack = broke ? true : daysNeeded === null ? null : daysNeeded <= daysLeft
  return {
    fixed, revenue, purchase, gross, net, margin, breakEvenRevenue, revenueGap, surplus,
    progress, status, hasData, ordersNeeded, recordedDays, dailyAvg, daysNeeded, daysLeft,
    requiredDaily, brokeEvenOnDay, daysEarly, onTrack, rows,
  }
}

export const fmt = (n: number) =>
  Number.isFinite(n) ? Math.round(n).toLocaleString('zh-TW') : '—'
export const money = (n: number) => (Number.isFinite(n) ? `$${fmt(n)}` : '—')

// 我的店家內帳：純函式（不碰儲存、不碰畫面），全部有單元測試
export type Month = string // 'YYYY-MM'
export type ExpenseCat = 'rent' | 'loan' | 'salary' | 'amort' | 'tax' | 'other'
export type Cat = 'income' | ExpenseCat

export const EXPENSE_CATS: ExpenseCat[] = ['rent', 'loan', 'salary', 'amort', 'tax', 'other']
export const CAT_LABEL: Record<Cat, string> = {
  income: '收入（存入）',
  rent: '租金',
  loan: '貸款',
  salary: '薪水',
  amort: '攤提',
  tax: '稅金',
  other: '其他支出',
}

export interface Entry {
  id: string
  month: Month
  cat: Cat
  /** 新台幣整數，一律為正數 */
  amount: number
  /** 薪水發給誰 */
  payee?: string
  note?: string
  at: number
}

/** 攤提項目：例如設備 36 萬分 24 個月，每月自動列入支出 */
export interface AmortItem {
  id: string
  name: string
  total: number
  months: number
  start: Month
}

export const DENOMS = [1000, 500, 100, 50, 10, 5, 1] as const
export type Denom = (typeof DENOMS)[number]
export type Counts = Record<Denom, number>
export const DENOM_LABEL: Record<Denom, string> = { 1000: '1000 元', 500: '500 元', 100: '100 元', 50: '50 元', 10: '10 元', 5: '5 元', 1: '1 元' }
export const isBill = (d: Denom) => d >= 100

export interface CashCount {
  month: Month
  /** 月底實點數量 */
  counts: Counts
  /** 盤點當下的標準預備金（快照，之後改標準也不影響舊紀錄） */
  standard: Counts
  at: number
  note?: string
}

/** 店家資料：店名與 Logo（Logo 為縮小後的圖片，存在本機） */
export interface Profile {
  name: string
  logo?: string
}

export interface Data {
  v: 1
  profile?: Profile
  entries: Entry[]
  amort: AmortItem[]
  staff: string[]
  /** 收銀台標準預備金：每月 1 號都回到這個數量 */
  float: Counts
  counts: Record<Month, CashCount>
}

export const emptyCounts = (): Counts => ({ 1000: 0, 500: 0, 100: 0, 50: 0, 10: 0, 5: 0, 1: 0 })
export const DEFAULT_FLOAT: Counts = { 1000: 0, 500: 2, 100: 20, 50: 10, 10: 30, 5: 20, 1: 20 }
export const emptyData = (): Data => ({ v: 1, entries: [], amort: [], staff: [], float: { ...DEFAULT_FLOAT }, counts: {} })

// ---------- 月份 ----------
const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/
export const isMonth = (m: unknown): m is Month => typeof m === 'string' && MONTH_RE.test(m)
export function monthOf(d = new Date(), tz = 'Asia/Taipei'): Month {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit' }).formatToParts(d)
  return `${p.find((x) => x.type === 'year')!.value}-${p.find((x) => x.type === 'month')!.value}`
}
export function addMonths(m: Month, n: number): Month {
  const [y, mo] = m.split('-').map(Number)
  const t = y * 12 + (mo - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}
export const monthIndex = (m: Month) => { const [y, mo] = m.split('-').map(Number); return y * 12 + mo - 1 }
export const monthsOfYear = (y: number): Month[] => Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`)
export const monthLabel = (m: Month) => { const [y, mo] = m.split('-').map(Number); return `${y} 年 ${mo} 月` }

// ---------- 攤提 ----------
/** 該月的攤提金額：平均分攤，餘數放最後一期，總和一定等於總額 */
export function amortFor(a: AmortItem, m: Month): number {
  if (!(a.total > 0) || !(a.months >= 1) || !isMonth(a.start)) return 0
  const i = monthIndex(m) - monthIndex(a.start)
  const n = Math.floor(a.months)
  if (i < 0 || i >= n) return 0
  const base = Math.floor(a.total / n)
  return i === n - 1 ? a.total - base * (n - 1) : base
}
export function amortProgress(a: AmortItem, m: Month) {
  const i = monthIndex(m) - monthIndex(a.start)
  const n = Math.floor(a.months)
  const done = Math.max(0, Math.min(n, i + 1))
  let paid = 0
  for (let k = 0; k < done; k++) paid += amortFor(a, addMonths(a.start, k))
  return { period: i + 1, months: n, paid, remaining: a.total - paid, active: i >= 0 && i < n, end: addMonths(a.start, n - 1) }
}

// ---------- 月結 ----------
export interface AutoLine { id: string; name: string; amount: number; period: number; months: number }
export interface MonthSummary {
  month: Month
  income: number
  byCat: Record<ExpenseCat, number>
  expense: number
  /** 稅後淨利 = 收入 − 所有支出（含稅金） */
  surplus: number
  salaryByPayee: { payee: string; amount: number }[]
  autoAmort: AutoLine[]
  entries: Entry[]
  hasData: boolean
}

export function monthSummary(d: Data, m: Month): MonthSummary {
  const entries = d.entries.filter((e) => e.month === m).sort((a, b) => a.at - b.at)
  const byCat: Record<ExpenseCat, number> = { rent: 0, loan: 0, salary: 0, amort: 0, tax: 0, other: 0 }
  let income = 0
  const sal = new Map<string, number>()
  for (const e of entries) {
    if (e.cat === 'income') income += e.amount
    else byCat[e.cat] += e.amount
    if (e.cat === 'salary') { const k = e.payee?.trim() || '未填寫'; sal.set(k, (sal.get(k) ?? 0) + e.amount) }
  }
  const autoAmort: AutoLine[] = []
  for (const a of d.amort) {
    const amt = amortFor(a, m)
    if (amt > 0) { const p = amortProgress(a, m); autoAmort.push({ id: a.id, name: a.name, amount: amt, period: p.period, months: p.months }); byCat.amort += amt }
  }
  const expense = EXPENSE_CATS.reduce((s, c) => s + byCat[c], 0)
  return {
    month: m, income, byCat, expense, surplus: income - expense,
    salaryByPayee: [...sal].map(([payee, amount]) => ({ payee, amount })).sort((a, b) => b.amount - a.amount),
    autoAmort, entries, hasData: entries.length > 0 || autoAmort.length > 0,
  }
}

export interface YearSummary {
  year: number
  months: MonthSummary[]
  income: number
  expense: number
  surplus: number
  byCat: Record<ExpenseCat, number>
  salaryByPayee: { payee: string; amount: number }[]
  /** 有記錄的月份數 */
  activeMonths: number
  avgSurplus: number | null
  cumulative: number[]
}

export function yearSummary(d: Data, year: number): YearSummary {
  const months = monthsOfYear(year).map((m) => monthSummary(d, m))
  const byCat: Record<ExpenseCat, number> = { rent: 0, loan: 0, salary: 0, amort: 0, tax: 0, other: 0 }
  const sal = new Map<string, number>()
  let income = 0, expense = 0, run = 0
  const cumulative: number[] = []
  for (const s of months) {
    income += s.income; expense += s.expense
    for (const c of EXPENSE_CATS) byCat[c] += s.byCat[c]
    for (const p of s.salaryByPayee) sal.set(p.payee, (sal.get(p.payee) ?? 0) + p.amount)
    run += s.surplus; cumulative.push(run)
  }
  const active = months.filter((s) => s.hasData).length
  return {
    year, months, income, expense, surplus: income - expense, byCat,
    salaryByPayee: [...sal].map(([payee, amount]) => ({ payee, amount })).sort((a, b) => b.amount - a.amount),
    activeMonths: active, avgSurplus: active ? Math.round((income - expense) / active) : null, cumulative,
  }
}

/** 從上個月複製固定支出（租金、貸款、薪水、稅金、其他；不含收入與自動攤提） */
export function recurringFrom(d: Data, from: Month, to: Month, newId: () => string, now = Date.now()): Entry[] {
  return d.entries
    .filter((e) => e.month === from && e.cat !== 'income')
    .sort((a, b) => a.at - b.at)
    .map((e, i) => ({ ...e, id: newId(), month: to, at: now + i }))
}

// ---------- 收銀台預備金 ----------
export const countsTotal = (c: Counts) => DENOMS.reduce((s, d) => s + d * (c[d] || 0), 0)
export const countsPieces = (c: Counts) => DENOMS.reduce((s, d) => s + (c[d] || 0), 0)
export interface DenomDiff { denom: Denom; standard: number; counted: number; diff: number; amount: number }
/** diff > 0：比標準多，月底取出；diff < 0：比標準少，1 號前要補 */
export function cashDiff(standard: Counts, counted: Counts) {
  const rows: DenomDiff[] = DENOMS.map((denom) => {
    const diff = (counted[denom] || 0) - (standard[denom] || 0)
    return { denom, standard: standard[denom] || 0, counted: counted[denom] || 0, diff, amount: diff * denom }
  })
  const takeOut = rows.filter((r) => r.diff > 0).reduce((s, r) => s + r.amount, 0)
  const topUp = -rows.filter((r) => r.diff < 0).reduce((s, r) => s + r.amount, 0)
  return { rows, standardTotal: countsTotal(standard), countedTotal: countsTotal(counted), net: countsTotal(counted) - countsTotal(standard), takeOut, topUp, balanced: rows.every((r) => r.diff === 0) }
}

// ---------- 資料驗證（匯入備份用） ----------
const nonNegInt = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0
const posInt = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n > 0
const CATS = new Set<string>(['income', ...EXPENSE_CATS])
function cleanCounts(c: unknown): Counts | null {
  if (!c || typeof c !== 'object') return null
  const out = emptyCounts()
  for (const d of DENOMS) {
    const v = (c as Record<string, unknown>)[d]
    if (v === undefined) continue
    if (!nonNegInt(v) || (v as number) > 100000) return null
    out[d] = v as number
  }
  return out
}
export function cleanProfile(p: unknown): Profile | undefined {
  if (!p || typeof p !== 'object') return undefined
  const r = p as Record<string, unknown>
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 30) : ''
  const logo = typeof r.logo === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(r.logo) && r.logo.length < 400_000 ? r.logo : undefined
  return name || logo ? { name, ...(logo ? { logo } : {}) } : undefined
}
export function parseData(raw: unknown): { ok: true; data: Data } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: '檔案格式不對' }
  const r = raw as Record<string, unknown>
  if (r.app !== undefined && r.app !== 'egg-grove-books') return { ok: false, error: '這不是內帳的備份檔' }
  const src = (r.data && typeof r.data === 'object' ? r.data : r) as Record<string, unknown>
  if (src.v !== 1) return { ok: false, error: '不支援的備份版本' }
  if (!Array.isArray(src.entries) || !Array.isArray(src.amort) || !Array.isArray(src.staff)) return { ok: false, error: '備份缺少必要資料' }
  const entries: Entry[] = []
  for (const e of src.entries as Record<string, unknown>[]) {
    if (!e || typeof e.id !== 'string' || !isMonth(e.month) || !CATS.has(e.cat as string) || !posInt(e.amount) || (e.amount as number) > 1e10) return { ok: false, error: '收支紀錄有錯誤的資料' }
    entries.push({ id: e.id, month: e.month, cat: e.cat as Cat, amount: e.amount as number, at: typeof e.at === 'number' ? e.at : 0, ...(typeof e.payee === 'string' && e.payee ? { payee: e.payee.slice(0, 40) } : {}), ...(typeof e.note === 'string' && e.note ? { note: e.note.slice(0, 200) } : {}) })
  }
  const amort: AmortItem[] = []
  for (const a of src.amort as Record<string, unknown>[]) {
    if (!a || typeof a.id !== 'string' || typeof a.name !== 'string' || !posInt(a.total) || !posInt(a.months) || (a.months as number) > 600 || !isMonth(a.start)) return { ok: false, error: '攤提項目有錯誤的資料' }
    amort.push({ id: a.id, name: a.name.slice(0, 40), total: a.total as number, months: a.months as number, start: a.start })
  }
  const staff = (src.staff as unknown[]).filter((s): s is string => typeof s === 'string' && !!s.trim()).map((s) => s.trim().slice(0, 40))
  const float = cleanCounts(src.float)
  if (!float) return { ok: false, error: '預備金設定有錯誤的資料' }
  const counts: Record<Month, CashCount> = {}
  for (const [m, c] of Object.entries((src.counts ?? {}) as Record<string, Record<string, unknown>>)) {
    const cc = cleanCounts(c?.counts), st = cleanCounts(c?.standard)
    if (!isMonth(m) || !cc || !st) return { ok: false, error: '盤點紀錄有錯誤的資料' }
    counts[m] = { month: m, counts: cc, standard: st, at: typeof c.at === 'number' ? c.at : 0, ...(typeof c.note === 'string' && c.note ? { note: c.note.slice(0, 200) } : {}) }
  }
  const profile = cleanProfile(src.profile)
  return { ok: true, data: { v: 1, ...(profile ? { profile } : {}), entries, amort, staff: [...new Set(staff)], float, counts } }
}

// ---------- 匯出 CSV（Excel 可開） ----------
const csvCell = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s }
export function yearCsv(d: Data, year: number): string {
  const y = yearSummary(d, year)
  const head = ['月份', '收入', '租金', '貸款', '薪水', '攤提', '稅金', '其他支出', '支出合計', '稅後淨利', '累計淨利']
  const rows = y.months.map((s, i) => [`${year}/${i + 1}`, s.income, s.byCat.rent, s.byCat.loan, s.byCat.salary, s.byCat.amort, s.byCat.tax, s.byCat.other, s.expense, s.surplus, y.cumulative[i]])
  rows.push(['全年合計', y.income, y.byCat.rent, y.byCat.loan, y.byCat.salary, y.byCat.amort, y.byCat.tax, y.byCat.other, y.expense, y.surplus, y.surplus])
  const detail: (string | number)[][] = [[], ['明細'], ['月份', '類別', '對象', '金額', '備註']]
  for (const s of y.months) {
    for (const e of s.entries) detail.push([e.month, CAT_LABEL[e.cat], e.payee ?? '', e.cat === 'income' ? e.amount : -e.amount, e.note ?? ''])
    for (const a of s.autoAmort) detail.push([s.month, '攤提（自動）', a.name, -a.amount, `第 ${a.period}/${a.months} 期`])
  }
  return '\ufeff' + [head, ...rows, ...detail].map((r) => r.map(csvCell).join(',')).join('\r\n')
}

// ---------- 本月收入（一個月一筆） ----------
/** 把這個月的收入設成一筆金額：沿用第一筆的編號；原本有多筆會合併成一筆；金額空白就移除 */
export function setMonthIncome(d: Data, m: Month, amount: number | null, newId: () => string, now = Date.now()): Data {
  const olds = d.entries.filter((e) => e.month === m && e.cat === 'income').sort((a, b) => a.at - b.at)
  const rest = d.entries.filter((e) => !(e.month === m && e.cat === 'income'))
  if (!amount || amount <= 0) return { ...d, entries: rest }
  const note = olds.map((e) => e.note).filter(Boolean).join('、').slice(0, 200)
  const one: Entry = { id: olds[0]?.id ?? newId(), month: m, cat: 'income', amount: Math.round(amount), at: olds[0]?.at ?? now, ...(note ? { note } : {}) }
  return { ...d, entries: [...rest, one] }
}

/** 新增或更新一筆支出；金額空白就先移除（畫面上的欄位保留） */
export function upsertExpense(d: Data, e: Entry): Data {
  const has = d.entries.some((x) => x.id === e.id)
  if (!(e.amount > 0)) return has ? { ...d, entries: d.entries.filter((x) => x.id !== e.id) } : d
  return { ...d, entries: has ? d.entries.map((x) => (x.id === e.id ? e : x)) : [...d.entries, e] }
}

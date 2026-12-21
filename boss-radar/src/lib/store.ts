// 資料只存在本機（localStorage）。資料結構＋V1/V2 相容轉換＋JSON/CSV 備份
// V3 只「新增」欄位（profiles、calendar、settled、setupDone、Txn.inModel），不刪除任何既有資料。
import { CATS, METHODS, SUBS, SUB_MAP, catOf, type Cat, type Method } from './categories'
import { addDays, daysInMonth, monthOf, ymd } from './date'
import { DEFAULT_PROFILE, isBaseOpen, sanitizeProfile, type DayOverrides, type Profile } from './breakeven'
import type { DraftTxn, MemoryRule, Vendor } from './ledger-parser'

export type { Vendor, MemoryRule }

export interface Txn {
  id: string
  date: string // YYYY-MM-DD 交易（入帳／進貨）日期
  cat: Cat
  sub: string
  name: string
  vendorId?: string
  amount: number
  method?: Method
  /** 收入＝已入帳；支出＝已付款 */
  paid: boolean
  /** 實際收付款日期（現金流依此計算） */
  paidDate?: string
  note?: string
  batchId?: string
  source?: 'voice' | 'text' | 'manual' | 'import' | 'migrated' | 'sample'
  createdAt: number
  /** 支出／損耗個別覆寫：true＝已含在成本模型，false＝額外費用（未設定時依基本設定） */
  inModel?: boolean
}

export interface MonthSettings {
  rent: number
  utilities: number
  payroll: number
  otherFixed: number
  avgTicket: number
  openDays: number
  /** 期初／期末庫存（選填，兩者都有才計算營業利潤） */
  invStart: number | null
  invEnd: number | null
}

export interface AppData {
  version: 2
  shopName: string
  onboarded: boolean
  sample: boolean
  months: Record<string, MonthSettings>
  txns: Txn[]
  vendors: Vendor[]
  rules: MemoryRule[]
  /** 已完成「損益模型」設定 */
  setupDone: boolean
  /** 各月份的損益模型快照；沒有的月份沿用最近一個較早月份 */
  profiles: Record<string, Profile>
  /** 各月份的臨時公休／增加營業日 */
  calendar: Record<string, DayOverrides>
  /** 已完成「今日結帳」的日期 */
  settled: string[]
  /** 開始使用日（月中開始且未補登先前營收時，該月從這天起算） */
  startDate?: string
}

export const KEY_V2 = 'boss-radar:v2'
export const KEY_V1 = 'boss-radar:v1'

export const DEFAULT_SETTINGS: MonthSettings = {
  rent: 0, utilities: 0, payroll: 0, otherFixed: 0, avgTicket: 120, openDays: 26, invStart: null, invEnd: null,
}

export const emptyData = (): AppData => ({
  version: 2, shopName: '', onboarded: false, sample: false, months: {}, txns: [], vendors: [], rules: [],
  setupDone: false, profiles: {}, calendar: {}, settled: [],
})

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

// ---------- 讀寫 ----------
export function load(storage: Pick<Storage, 'getItem'> = localStorage): AppData {
  try {
    const v2 = storage.getItem(KEY_V2)
    if (v2) return sanitize(JSON.parse(v2))
    const v1 = storage.getItem(KEY_V1)
    if (v1) return migrateV1(JSON.parse(v1))
  } catch {
    /* 損毀資料不覆蓋，回到空白 */
  }
  return emptyData()
}

/** 寫入 V2；舊版 V1 資料保留不刪除，方便回復 */
export function save(d: AppData, storage: Pick<Storage, 'setItem'> = localStorage): boolean {
  try {
    storage.setItem(KEY_V2, JSON.stringify(d))
    return true
  } catch {
    return false
  }
}

// ---------- 清理與相容 ----------
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const n0 = (v: unknown) => {
  const x = Number(v)
  return Number.isFinite(x) && x >= 0 ? Math.round(x) : 0
}
const nOrNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : n0(v))
const str = (v: unknown, max = 80) => (typeof v === 'string' ? v.slice(0, max) : '')
const isMethod = (m: unknown): m is Method => typeof m === 'string' && m in METHODS

export function sanitizeSettings(s: Partial<MonthSettings> | undefined): MonthSettings {
  const b = { ...DEFAULT_SETTINGS, ...(s ?? {}) }
  return {
    rent: n0(b.rent), utilities: n0(b.utilities), payroll: n0(b.payroll), otherFixed: n0(b.otherFixed),
    avgTicket: n0(b.avgTicket), openDays: Math.min(31, n0(b.openDays)),
    invStart: nOrNull(b.invStart), invEnd: nOrNull(b.invEnd),
  }
}

function sanitizeTxn(t: Partial<Txn>): Txn | null {
  if (!t || typeof t.date !== 'string' || !DATE_RE.test(t.date)) return null
  const sub = typeof t.sub === 'string' && SUB_MAP[t.sub] ? t.sub : null
  if (!sub) return null
  return {
    id: str(t.id, 40) || newId(),
    date: t.date,
    cat: catOf(sub)!,
    sub,
    name: str(t.name) || SUB_MAP[sub].label,
    vendorId: str(t.vendorId, 40) || undefined,
    amount: n0(t.amount),
    method: isMethod(t.method) ? t.method : undefined,
    paid: t.paid !== false,
    paidDate: typeof t.paidDate === 'string' && DATE_RE.test(t.paidDate) ? t.paidDate : undefined,
    note: str(t.note, 200) || undefined,
    batchId: str(t.batchId, 40) || undefined,
    source: t.source,
    createdAt: Number.isFinite(Number(t.createdAt)) && t.createdAt !== undefined ? Number(t.createdAt) : Date.now(),
    inModel: typeof t.inModel === 'boolean' ? t.inModel : undefined,
  }
}

function sanitizeVendor(v: Partial<Vendor>): Vendor | null {
  const name = str(v?.name, 40).trim()
  if (!name) return null
  return {
    id: str(v.id, 40) || newId(),
    name,
    aliases: Array.isArray(v.aliases) ? v.aliases.map((a) => str(a, 40).trim()).filter(Boolean).slice(0, 20) : [],
    sub: typeof v.sub === 'string' && catOf(v.sub) ? v.sub : 'otherSupplier',
    method: isMethod(v.method) ? v.method : undefined,
    terms: v.terms === 'monthly' ? 'monthly' : 'cash',
    createdAt: Number.isFinite(Number(v.createdAt)) && v.createdAt !== undefined ? Number(v.createdAt) : Date.now(),
  }
}

export function sanitize(raw: unknown): AppData {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<AppData> & { entries?: unknown }
  if (o.version !== 2 && Array.isArray(o.entries)) return migrateV1(o)
  const months: Record<string, MonthSettings> = {}
  for (const [k, v] of Object.entries(o.months ?? {})) if (/^\d{4}-\d{2}$/.test(k)) months[k] = sanitizeSettings(v)
  const profiles: Record<string, Profile> = {}
  for (const [k, v] of Object.entries(o.profiles ?? {})) if (/^\d{4}-\d{2}$/.test(k)) profiles[k] = sanitizeProfile(v)
  const calendar: Record<string, DayOverrides> = {}
  const dates = (a: unknown) => (Array.isArray(a) ? [...new Set(a.filter((x): x is string => typeof x === 'string' && DATE_RE.test(x)))] : [])
  for (const [k, v] of Object.entries(o.calendar ?? {}))
    if (/^\d{4}-\d{2}$/.test(k)) calendar[k] = { closed: dates((v as DayOverrides)?.closed), extra: dates((v as DayOverrides)?.extra) }
  const out: AppData = {
    version: 2,
    shopName: str(o.shopName, 40),
    onboarded: Boolean(o.onboarded),
    sample: Boolean(o.sample),
    months,
    txns: (Array.isArray(o.txns) ? o.txns : []).map(sanitizeTxn).filter((t): t is Txn => t !== null),
    vendors: (Array.isArray(o.vendors) ? o.vendors : []).map(sanitizeVendor).filter((v): v is Vendor => v !== null),
    rules: (Array.isArray(o.rules) ? o.rules : [])
      .filter((r) => r && typeof r.keyword === 'string' && r.keyword.trim() && catOf(r.sub))
      .map((r) => ({ keyword: r.keyword.trim().slice(0, 40), sub: r.sub })),
    setupDone: Boolean(o.setupDone),
    profiles,
    calendar,
    settled: dates(o.settled),
    startDate: typeof o.startDate === 'string' && DATE_RE.test(o.startDate) ? o.startDate : undefined,
  }
  return withProfile(out)
}

/** 舊資料（V1/V2）沒有損益模型時，用舊的月設定與歷史進貨比例預先帶入，等使用者在設定精靈確認 */
function withProfile(d: AppData): AppData {
  if (Object.keys(d.profiles).length || !Object.keys(d.months).length) return d
  const latest = Object.keys(d.months).sort().pop()!
  const s = d.months[latest]
  const income = d.txns.filter((t) => t.cat === 'income').reduce((a, t) => a + t.amount, 0)
  const purchase = d.txns.filter((t) => t.cat === 'purchase').reduce((a, t) => a + t.amount, 0)
  const rate = income > 0 ? Math.min(90, Math.max(5, Math.round((purchase / income) * 100))) : DEFAULT_PROFILE.costRate
  const open = s.openDays
  const weekdays = open >= 28 ? [true, true, true, true, true, true, true] : open >= 24 ? [...DEFAULT_PROFILE.weekdays] : [false, true, true, true, true, true, false]
  const p: Profile = {
    ...DEFAULT_PROFILE,
    fixed: { ...DEFAULT_PROFILE.fixed, rent: s.rent, payroll: s.payroll, utilities: s.utilities, other: s.otherFixed },
    mode: 'rate',
    price: s.avgTicket,
    costRate: rate,
    weekdays,
  }
  return { ...d, profiles: { [latest]: p } }
}
interface V1Entry {
  id?: string
  date?: string
  revenue?: number
  purchase?: number
  note?: string
}

/** V1（每日營收／進貨兩個數字）→ V2 交易明細；不改動原始 V1 資料 */
export function migrateV1(raw: unknown): AppData {
  const o = (raw && typeof raw === 'object' ? raw : {}) as {
    shopName?: string; onboarded?: boolean; sample?: boolean; months?: Record<string, Partial<MonthSettings>>; entries?: V1Entry[]
  }
  const d = emptyData()
  d.shopName = str(o.shopName, 40)
  d.onboarded = Boolean(o.onboarded)
  d.sample = Boolean(o.sample)
  for (const [k, v] of Object.entries(o.months ?? {})) if (/^\d{4}-\d{2}$/.test(k)) d.months[k] = sanitizeSettings(v)
  for (const e of o.entries ?? []) {
    if (!e || typeof e.date !== 'string' || !DATE_RE.test(e.date)) continue
    const base = { date: e.date, paid: true, paidDate: e.date, source: 'migrated' as const, createdAt: Date.now(), note: str(e.note, 200) || undefined }
    if (n0(e.revenue) > 0)
      d.txns.push({ ...base, id: `${e.id ?? newId()}-r`, cat: 'income', sub: 'sales', name: '營業收入', amount: n0(e.revenue) })
    if (n0(e.purchase) > 0)
      d.txns.push({ ...base, id: `${e.id ?? newId()}-p`, cat: 'purchase', sub: 'otherSupplier', name: '進貨', amount: n0(e.purchase) })
  }
  return withProfile(d)
}

// ---------- 月設定 ----------
/** 沒有設定的月份沿用最近一個較早月份（庫存不沿用） */
export function settingsFor(d: AppData, month: string): MonthSettings {
  if (d.months[month]) return d.months[month]
  const prev = Object.keys(d.months).filter((k) => k < month).sort().pop() ?? Object.keys(d.months).sort()[0]
  return prev ? { ...d.months[prev], invStart: null, invEnd: null } : { ...DEFAULT_SETTINGS }
}

export const txnsIn = (d: AppData, month: string) => d.txns.filter((t) => monthOf(t.date) === month)

// ---------- 損益模型 ----------
/** 這個月使用的損益模型：沒有快照就沿用最近一個較早月份，再沒有就用最早的一份 */
export function profileFor(d: AppData, month: string): Profile {
  if (d.profiles[month]) return d.profiles[month]
  const keys = Object.keys(d.profiles).sort()
  const prev = keys.filter((k) => k < month).pop() ?? keys[0]
  return prev ? d.profiles[prev] : DEFAULT_PROFILE
}

/**
 * 修改某月份的損益模型。更早、已有紀錄卻沒有快照的月份，先凍結成修改前的模型，
 * 避免改了本月設定卻讓歷史月份的結果跟著變動。
 */
export function setProfile(d: AppData, month: string, p: Profile): AppData {
  const before = profileFor(d, month)
  const profiles = { ...d.profiles }
  for (const m of new Set(d.txns.map((t) => monthOf(t.date)))) if (m < month && !profiles[m]) profiles[m] = before
  profiles[month] = p
  return { ...d, sample: false, profiles }
}

export const overridesFor = (d: AppData, month: string): DayOverrides => d.calendar[month] ?? { closed: [], extra: [] }

/** 臨時公休 ↔ 營業：原本營業的日子切換為公休，原本公休的日子切換為加開 */
export function toggleBusinessDay(d: AppData, date: string): AppData {
  const month = monthOf(date)
  const ov = overridesFor(d, month)
  const flip = (a: string[]) => (a.includes(date) ? a.filter((x) => x !== date) : [...a, date].sort())
  const next = isBaseOpen(profileFor(d, month), date) ? { ...ov, closed: flip(ov.closed) } : { ...ov, extra: flip(ov.extra) }
  return { ...d, calendar: { ...d.calendar, [month]: next } }
}

/** 今日結帳／取消結帳 */
export function setSettled(d: AppData, date: string, on: boolean): AppData {
  const settled = d.settled.filter((x) => x !== date)
  return { ...d, settled: on ? [...settled, date].sort() : settled }
}

// ---------- 廠商 ----------
const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase()

export function findVendor(vendors: Vendor[], name: string): Vendor | undefined {
  const k = norm(name)
  if (!k) return undefined
  return vendors.find((v) => norm(v.name) === k || v.aliases.some((a) => norm(a) === k))
}

export function vendorName(d: AppData, t: Txn): string | undefined {
  return t.vendorId ? d.vendors.find((v) => v.id === t.vendorId)?.name : undefined
}

// ---------- 批次記帳 ----------
export class CommitError extends Error {}

/**
 * 把確認頁的草稿一次寫入。同一個 batchId 只會寫一次（避免重複點擊造成重複記帳）。
 * 待確認的草稿會讓整批失敗，不會只存一半。
 */
export function commitDrafts(d: AppData, drafts: DraftTxn[], batchId: string, source: Txn['source'] = 'text'): AppData {
  if (d.txns.some((t) => t.batchId === batchId)) return d
  const bad = drafts.filter((x) => x.pending.length || !x.sub || !x.cat || x.amount === null || x.amount <= 0)
  if (bad.length) throw new CommitError(`還有 ${bad.length} 筆待確認`)
  const vendors = d.vendors.map((v) => ({ ...v, aliases: [...v.aliases] }))
  let rules = [...d.rules]
  const now = Date.now()
  const txns: Txn[] = drafts.map((x, i) => {
    let vendorId: string | undefined
    if (x.cat === 'purchase') {
      const vname = (x.vendor || x.name).trim()
      let v = findVendor(vendors, vname)
      if (!v) {
        v = { id: newId(), name: vname, aliases: [], sub: x.sub!, method: x.method, terms: 'cash', createdAt: now }
        vendors.push(v)
      } else if (x.remember) {
        v.sub = x.sub!
      }
      vendorId = v.id
    } else if (x.remember && x.name.trim()) {
      rules = [...rules.filter((r) => r.keyword !== x.name.trim()), { keyword: x.name.trim(), sub: x.sub! }]
    }
    return {
      id: `${batchId}-${i}`,
      date: x.date,
      cat: x.cat!,
      sub: x.sub!,
      name: x.name.trim() || SUB_MAP[x.sub!].label,
      vendorId,
      amount: x.amount!,
      method: x.method,
      paid: x.paid,
      paidDate: x.paid ? x.date : undefined,
      note: x.note,
      batchId,
      source,
      createdAt: now,
      inModel: x.inModel,
    }
  })
  return { ...d, sample: d.sample && source === 'sample', vendors, rules, txns: [...d.txns, ...txns] }
}

/** 修改單筆交易（明細頁）；remember 時一併更新廠商／分類記憶 */
export function updateTxn(d: AppData, t: Txn, opts: { vendor?: string; remember?: boolean } = {}): AppData {
  let vendors = d.vendors
  let rules = d.rules
  let vendorId = t.cat === 'purchase' ? t.vendorId : undefined
  if (t.cat === 'purchase' && opts.vendor !== undefined) {
    const name = opts.vendor.trim() || t.name
    let v = findVendor(vendors, name)
    if (!v) {
      v = { id: newId(), name, aliases: [], sub: t.sub, method: t.method, terms: 'cash', createdAt: Date.now() }
      vendors = [...vendors, v]
    }
    vendorId = v.id
  }
  if (opts.remember) {
    if (t.cat === 'purchase' && vendorId) vendors = vendors.map((v) => (v.id === vendorId ? { ...v, sub: t.sub } : v))
    else if (t.name.trim()) rules = [...rules.filter((r) => r.keyword !== t.name.trim()), { keyword: t.name.trim(), sub: t.sub }]
  }
  const fixed: Txn = {
    ...t,
    cat: catOf(t.sub)!,
    vendorId,
    paidDate: t.paid ? t.paidDate ?? t.date : undefined,
  }
  return { ...d, vendors, rules, sample: false, txns: d.txns.map((x) => (x.id === t.id ? fixed : x)) }
}

export function deleteTxn(d: AppData, id: string): AppData {
  return { ...d, txns: d.txns.filter((t) => t.id !== id) }
}

/** 付清貨款：只改付款狀態與付款日，不新增支出，避免重複計入進貨成本 */
export function markPaid(d: AppData, ids: string[], paidDate: string): AppData {
  const set = new Set(ids)
  return { ...d, txns: d.txns.map((t) => (set.has(t.id) && !t.paid ? { ...t, paid: true, paidDate } : t)) }
}

export function upsertVendor(d: AppData, v: Vendor): AppData {
  const exists = d.vendors.some((x) => x.id === v.id)
  return { ...d, vendors: exists ? d.vendors.map((x) => (x.id === v.id ? v : x)) : [...d.vendors, v] }
}

// ---------- 備份 ----------
export const toJSON = (d: AppData) => JSON.stringify(d, null, 2)

export function fromJSON(text: string): AppData {
  const parsed = JSON.parse(text)
  if (!parsed || typeof parsed !== 'object' || !('txns' in parsed || 'entries' in parsed)) throw new Error('不是月底雷達的備份檔')
  return { ...sanitize(parsed), onboarded: true, sample: false }
}

const CSV_HEAD = ['日期', '大類', '分類', '名稱', '廠商', '金額', '付款方式', '已收付', '收付日期', '備註']

export function toCSV(d: AppData): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  const lines = [...d.txns]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) =>
      [t.date, CATS[t.cat].label, SUB_MAP[t.sub].label, t.name, vendorName(d, t) ?? '', String(t.amount),
        t.method ? METHODS[t.method] : '', t.paid ? '是' : '否', t.paidDate ?? '', t.note ?? '']
        .map(esc).join(','),
    )
  return '\ufeff' + [CSV_HEAD.join(','), ...lines].join('\n')
}

function csvRows(text: string): string[][] {
  const rows: string[][] = []
  for (const line of text.replace(/^\ufeff/, '').split(/\r?\n/)) {
    if (!line.trim()) continue
    const cells: string[] = []
    let cur = ''
    let q = false
    for (let i = 0; i < line.length; i++) {
      const c = line[i]
      if (q) {
        if (c === '"' && line[i + 1] === '"') {
          cur += '"'
          i++
        } else if (c === '"') q = false
        else cur += c
      } else if (c === '"') q = true
      else if (c === ',') {
        cells.push(cur)
        cur = ''
      } else cur += c
    }
    cells.push(cur)
    rows.push(cells.map((s) => s.trim()))
  }
  return rows
}

export interface CsvImport {
  txns: Txn[]
  vendorNames: Record<string, string> // txn id → 廠商名稱
}

/** 匯入 CSV：支援 V2 格式（日期,大類,分類…）與 V1 格式（date,revenue,purchase,note） */
export function fromCSV(text: string): CsvImport {
  const rows = csvRows(text)
  const head = rows[0]?.join(',') ?? ''
  const out: CsvImport = { txns: [], vendorNames: {} }
  const now = Date.now()
  if (/^date,revenue/i.test(head)) {
    const m = migrateV1({ entries: rows.slice(1).map((r) => ({ date: r[0]?.replace(/\//g, '-'), revenue: Number(r[1]), purchase: Number(r[2]), note: r[3] })) })
    out.txns = m.txns.map((t) => ({ ...t, source: 'import' }))
  } else {
    const subByLabel = Object.fromEntries(SUBS.map((s) => [s.label, s.key]))
    const methodByLabel = Object.fromEntries(Object.entries(METHODS).map(([k, v]) => [v, k as Method]))
    for (const r of rows.slice(1)) {
      const date = r[0]?.replace(/\//g, '-')
      const sub = subByLabel[r[2]] ?? (SUB_MAP[r[2]] ? r[2] : undefined)
      if (!date || !DATE_RE.test(date) || !sub) continue
      const t: Txn = {
        id: newId(), date, cat: catOf(sub)!, sub, name: r[3] || SUB_MAP[sub].label, amount: n0(r[5]),
        method: methodByLabel[r[6]], paid: r[7] !== '否', paidDate: DATE_RE.test(r[8] ?? '') ? r[8] : undefined,
        note: r[9] || undefined, source: 'import', createdAt: now,
      }
      if (t.paid && !t.paidDate) t.paidDate = t.date
      out.txns.push(t)
      if (r[4]) out.vendorNames[t.id] = r[4]
    }
  }
  if (!out.txns.length) throw new Error('CSV 沒有可匯入的資料')
  return out
}

/** CSV 匯入後合併：建立廠商並附上 vendorId */
export function mergeImport(d: AppData, imp: CsvImport): AppData {
  let vendors = [...d.vendors]
  const txns = imp.txns.map((t) => {
    const name = imp.vendorNames[t.id]
    if (t.cat !== 'purchase' || !name) return t
    let v = findVendor(vendors, name)
    if (!v) {
      v = { id: newId(), name, aliases: [], sub: t.sub, method: t.method, terms: 'cash', createdAt: Date.now() }
      vendors = [...vendors, v]
    }
    return { ...t, vendorId: v.id }
  })
  return { ...d, sample: false, vendors, txns: [...d.txns, ...txns] }
}

// ---------- 範例小店（虛構、匿名） ----------
const rnd = (seed: number) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}
const round10 = (n: number) => Math.round(n / 10) * 10

export function sampleData(today = new Date()): AppData {
  const d = emptyData()
  d.shopName = '示範早餐店'
  d.onboarded = true
  d.sample = true
  d.setupDone = true
  const todayS = ymd(today)
  const cur = monthOf(todayS)
  const prev = ymd(new Date(today.getFullYear(), today.getMonth() - 1, 1)).slice(0, 7)
  const settings: MonthSettings = { ...DEFAULT_SETTINGS, rent: 28000, utilities: 5500, payroll: 32000, otherFixed: 3000, avgTicket: 120, openDays: 26 }
  d.months[prev] = { ...settings }
  d.months[cur] = { ...settings }
  // 範例損益模型：固定成本 15 萬、每份 100 元、變動成本 40 元、週日公休
  const profile: Profile = {
    ...DEFAULT_PROFILE,
    fixed: { rent: 45000, payroll: 60000, ownerSalary: 30000, utilities: 8000, depreciation: 4000, insurance: 1000, other: 2000 },
    mode: 'unit',
    price: 100,
    unitCost: 40,
    weekdays: [false, true, true, true, true, true, true],
  }
  d.profiles[prev] = profile
  d.profiles[cur] = profile
  const V = (id: string, name: string, sub: string, terms: Vendor['terms'], method?: Method): Vendor => ({
    id, name, aliases: [], sub, terms, method, createdAt: 0,
  })
  d.vendors = [
    { ...V('v-egg', '示範蛋行', 'egg', 'cash', 'cash'), aliases: ['雞蛋', '蛋行'] },
    { ...V('v-meat', '示範肉品行', 'meat', 'monthly', 'transfer'), aliases: ['肉品', '豬肉'] },
    { ...V('v-veg', '示範菜行', 'veg', 'cash', 'cash'), aliases: ['蔬菜', '菜行'] },
    { ...V('v-pack', '示範包材行', 'packaging', 'monthly', 'transfer'), aliases: ['包材'] },
  ]
  let k = 0
  const add = (date: string, sub: string, name: string, amount: number, extra: Partial<Txn> = {}) => {
    const paid = extra.paid ?? true
    d.txns.push({
      id: `s${k++}`, date, cat: catOf(sub)!, sub, name, amount, paid, paidDate: paid ? extra.paidDate ?? date : undefined,
      source: 'sample', createdAt: 0, ...extra, ...(paid ? {} : { paidDate: undefined }),
    })
  }
  const fill = (month: string, lastDay: number) => {
    const isPrev = month === prev
    for (let day = 1; day <= lastDay; day++) {
      const date = `${month}-${String(day).padStart(2, '0')}`
      const s = day + (isPrev ? 100 : 0)
      const dow = new Date(date + 'T00:00:00').getDay()
      if (day === 1) add(date, 'rent', '店面租金', 45000, { method: 'transfer' })
      if (day === 5) add(date, 'payroll', '員工薪資', 60000, { method: 'transfer' })
      if (day === 15) add(date, 'utilities', '水電費', 4800, { method: 'transfer' })
      if (dow === 0) continue // 週日公休
      add(date, 'cash', '現金', round10(5200 + rnd(s) * 3400), { method: 'cash' })
      add(date, 'linepay', 'LINE Pay', round10(1500 + rnd(s + 7) * 1800), { method: 'linepay' })
      if (day % 3 === 0) {
        const settled = addDays(date, 7) <= todayS
        add(date, 'delivery', 'Uber Eats', round10(1200 + rnd(s + 3) * 900), {
          method: 'delivery', paid: settled, paidDate: settled ? addDays(date, 7) : undefined,
        })
      }
      add(date, 'egg', '雞蛋', round10(1300 + rnd(s + 11) * 500), { vendorId: 'v-egg', method: 'cash' })
      add(date, 'veg', '蔬菜', round10(800 + rnd(s + 13) * 400), { vendorId: 'v-veg', method: 'cash' })
      if (day % 2 === 0) {
        // 肉品月結：上個月的貨款在本月 5 號付清
        const payDay = `${cur}-05`
        const paid = isPrev && payDay <= todayS
        add(date, 'meat', '豬肉', round10(2100 + rnd(s + 17) * 600), { vendorId: 'v-meat', method: 'transfer', paid, paidDate: paid ? payDay : undefined })
      }
      if (dow === 3) {
        const payDay = `${cur}-05`
        const paid = isPrev && payDay <= todayS
        add(date, 'packaging', '餐盒紙袋', 1650, { vendorId: 'v-pack', method: 'transfer', paid, paidDate: paid ? payDay : undefined })
        add(date, 'gas', '瓦斯', 900, { method: 'cash' })
      }
      if (day % 6 === 0) add(date, 'cleaning', '清潔用品', 350, { method: 'cash' })
      if (day % 4 === 0) add(date, 'scrap', '蛋餅皮報廢', round10(80 + rnd(s + 19) * 120))
      if (day % 9 === 0) add(date, 'expired', '過期鮮奶', 180)
    }
  }
  fill(prev, daysInMonth(prev))
  fill(cur, Math.max(0, today.getDate() - 1))
  return d
}

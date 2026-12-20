// 資料只存在本機（localStorage），附 JSON / CSV 匯出匯入
import type { Entry, MonthSettings } from './calc'
import { ymd } from './parse'

export interface AppData {
  version: 1
  shopName: string
  onboarded: boolean
  /** 目前是否為範例資料 */
  sample?: boolean
  months: Record<string, MonthSettings>
  entries: Entry[]
}

const KEY = 'boss-radar:v1'

export const DEFAULT_SETTINGS: MonthSettings = {
  rent: 0, utilities: 0, payroll: 0, otherFixed: 0,
  mode: 'margin', marginPct: 60, avgTicket: 150, openDays: 26,
}

export const emptyData = (): AppData => ({ version: 1, shopName: '', onboarded: false, months: {}, entries: [] })

export function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return emptyData()
    return sanitize(JSON.parse(raw))
  } catch {
    return emptyData()
  }
}

export function save(d: AppData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(d))
    return true
  } catch {
    return false
  }
}

export const monthKey = (date: string) => date.slice(0, 7)

/** 取得某月設定；沒有就沿用最近一個較早月份，再沒有就用預設值 */
export function settingsFor(d: AppData, month: string): MonthSettings {
  if (d.months[month]) return d.months[month]
  const prev = Object.keys(d.months).filter((k) => k < month).sort().pop()
  const any = prev ?? Object.keys(d.months).sort()[0]
  return any ? { ...d.months[any] } : { ...DEFAULT_SETTINGS }
}

export const entriesIn = (d: AppData, month: string) => d.entries.filter((e) => monthKey(e.date) === month)

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

function n(v: unknown): number {
  const x = Number(v)
  return Number.isFinite(x) && x >= 0 ? Math.round(x) : 0
}

function sanitizeSettings(s: Partial<MonthSettings> | undefined): MonthSettings {
  const b = { ...DEFAULT_SETTINGS, ...(s ?? {}) }
  return {
    rent: n(b.rent), utilities: n(b.utilities), payroll: n(b.payroll), otherFixed: n(b.otherFixed),
    mode: b.mode === 'actual' ? 'actual' : 'margin',
    marginPct: Math.min(100, Math.max(0, Number(b.marginPct) || 0)),
    avgTicket: n(b.avgTicket), openDays: Math.min(31, n(b.openDays)),
  }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function sanitize(raw: unknown): AppData {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<AppData>
  const months: Record<string, MonthSettings> = {}
  for (const [k, v] of Object.entries(o.months ?? {})) {
    if (/^\d{4}-\d{2}$/.test(k)) months[k] = sanitizeSettings(v)
  }
  const entries: Entry[] = Array.isArray(o.entries)
    ? o.entries
        .filter((e) => e && typeof e.date === 'string' && DATE_RE.test(e.date))
        .map((e) => ({
          id: typeof e.id === 'string' && e.id ? e.id : newId(),
          date: e.date, revenue: n(e.revenue), purchase: n(e.purchase),
          note: typeof e.note === 'string' ? e.note.slice(0, 200) : undefined,
        }))
    : []
  return {
    version: 1,
    shopName: typeof o.shopName === 'string' ? o.shopName.slice(0, 40) : '',
    onboarded: Boolean(o.onboarded),
    sample: Boolean(o.sample),
    months, entries,
  }
}

// ---------- 匯出／匯入 ----------
export const toJSON = (d: AppData) => JSON.stringify(d, null, 2)

export function fromJSON(text: string): AppData {
  const parsed = JSON.parse(text)
  if (!parsed || typeof parsed !== 'object' || !('entries' in parsed)) throw new Error('不是月底雷達的備份檔')
  return { ...sanitize(parsed), onboarded: true, sample: false }
}

const CSV_HEAD = 'date,revenue,purchase,note'

export function toCSV(d: AppData): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  const lines = [...d.entries]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => [e.date, e.revenue, e.purchase, esc(e.note ?? '')].join(','))
  return '\ufeff' + [CSV_HEAD, ...lines].join('\n')
}

/** 匯入 CSV（date,revenue,purchase[,note]），回傳每日紀錄 */
export function fromCSV(text: string): Entry[] {
  const rows = text.replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => l.trim())
  const out: Entry[] = []
  for (const line of rows) {
    const cells: string[] = []
    let cur = '', q = false
    for (let i = 0; i < line.length; i++) {
      const c = line[i]
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++ }
        else if (c === '"') q = false
        else cur += c
      } else if (c === '"') q = true
      else if (c === ',') { cells.push(cur); cur = '' }
      else cur += c
    }
    cells.push(cur)
    const date = cells[0]?.trim().replace(/\//g, '-')
    if (!date || !DATE_RE.test(date)) continue // 跳過標題列或無效列
    out.push({ id: newId(), date, revenue: n(cells[1]), purchase: n(cells[2]), note: cells[3]?.trim() || undefined })
  }
  if (!out.length) throw new Error('CSV 沒有可匯入的資料（需要 date,revenue,purchase 欄位）')
  return out
}

// ---------- 範例小店 ----------
/** 產生本月到「今天」為止的範例資料（匿名、虛構） */
export function sampleData(today = new Date()): AppData {
  const month = ymd(today).slice(0, 7)
  const settings: MonthSettings = {
    rent: 28000, utilities: 6500, payroll: 32000, otherFixed: 3500,
    mode: 'actual', marginPct: 62, avgTicket: 135, openDays: 26,
  }
  const entries: Entry[] = []
  const pattern = [11800, 13200, 9600, 15400, 17800, 0, 12400, 10900, 14100, 16900, 18600, 0]
  const fill = (m: string, from: number, to: number, boost: number) => {
    for (let d = from; d <= to; d++) {
      const base = pattern[(d - 1) % pattern.length]
      if (!base) continue // 公休
      const rev = base + boost
      const date = `${m}-${String(d).padStart(2, '0')}`
      entries.push({ id: newId(), date, revenue: rev, purchase: Math.round((rev * (0.34 + ((d * 7) % 5) / 100)) / 10) * 10 })
    }
  }
  // 上個月：完整一個月（已打平），方便體驗月份切換
  const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1)
  const prevMonth = ymd(prev).slice(0, 7)
  const prevDays = new Date(today.getFullYear(), today.getMonth(), 0).getDate()
  fill(prevMonth, 1, prevDays, 1200)
  // 本月：到昨天為止
  fill(month, 1, Math.max(1, today.getDate() - 1), 0)
  return { version: 1, shopName: '範例早午餐店', onboarded: true, sample: true, months: { [prevMonth]: { ...settings }, [month]: settings }, entries }
}

// 損益試算快捷鍵：內建＋自行新增；套用前先跳窗說明與確認，並保留上一步可回復
import type { SimInput } from './breakeven'
import { fmt } from './format'

export type ShortcutKind = 'price' | 'costPct' | 'fixed' | 'days' | 'profit'

export interface Shortcut {
  id: string
  label: string
  kind: ShortcutKind
  /** 有正負號：price 元/份、costPct 百分比（相對）、fixed 元/月、days 天、profit 元/月 */
  amount: number
  custom?: boolean
}

export const KIND_META: Record<ShortcutKind, { name: string; unit: string; money: boolean }> = {
  price: { name: '售價', unit: '元', money: true },
  costPct: { name: '食材成本', unit: '%', money: false },
  fixed: { name: '每月固定成本', unit: '元', money: true },
  days: { name: '每月營業天數', unit: '天', money: false },
  profit: { name: '每月目標利潤', unit: '元', money: true },
}

export const PRESETS: Shortcut[] = [
  { id: 'p-price', label: '售價 +5 元', kind: 'price', amount: 5 },
  { id: 'p-cost', label: '食材成本 −5%', kind: 'costPct', amount: -5 },
  { id: 'p-hire', label: '多聘一位員工', kind: 'fixed', amount: 30000 },
  { id: 'p-days', label: '每月少營業 2 天', kind: 'days', amount: -2 },
  { id: 'p-profit', label: '每月多賺 3 萬', kind: 'profit', amount: 30000 },
]

const r2 = (x: number) => Math.round(x * 100) / 100

/** 自動產生快捷鍵名稱，例如「售價 +10 元」「食材成本 −3%」 */
export function autoLabel(kind: ShortcutKind, amount: number): string {
  const sign = amount < 0 ? '−' : '+'
  const a = Math.abs(amount)
  switch (kind) {
    case 'price':
      return `售價 ${sign}${fmt(a)} 元`
    case 'costPct':
      return `食材成本 ${sign}${a}%`
    case 'fixed':
      return `固定成本 ${sign}${fmt(a)}`
    case 'days':
      return `營業天數 ${sign}${a} 天`
    case 'profit':
      return `目標利潤 ${sign}${fmt(a)}`
  }
}

/** 套用一個快捷鍵到試算數字（純函式，不改正式設定） */
export function applyShortcut(s: SimInput, kind: ShortcutKind, amount: number): SimInput {
  switch (kind) {
    case 'price': {
      const price = Math.max(0, r2(s.price + amount))
      // 變動成本率模式：調售價時每份食材成本不變，所以成本率要跟著換算
      if (s.mode === 'rate' && s.price > 0 && price > 0) return { ...s, price, costRate: r2((s.costRate * s.price) / price) }
      return { ...s, price }
    }
    case 'costPct': {
      const f = 1 + amount / 100
      return s.mode === 'unit' ? { ...s, unitCost: Math.max(0, r2(s.unitCost * f)) } : { ...s, costRate: Math.max(0, r2(s.costRate * f)) }
    }
    case 'fixed':
      return { ...s, fixed: Math.max(0, s.fixed + amount) }
    case 'days':
      return { ...s, days: Math.min(31, Math.max(1, s.days + amount)) }
    case 'profit':
      return { ...s, targetProfit: Math.max(0, s.targetProfit + amount) }
  }
}

/** 跳窗中的功能說明 */
export function explain(kind: ShortcutKind, amount: number, mode: SimInput['mode']): string {
  const up = amount >= 0
  const a = Math.abs(amount)
  switch (kind) {
    case 'price':
      return `把平均每份售價${up ? '提高' : '降低'} ${fmt(a)} 元，看損益兩平與每天要賣的份數怎麼變。${
        mode === 'rate' ? '每份食材成本維持不變，變動成本率會自動換算。' : '每份變動成本維持不變。'
      }`
    case 'costPct':
      return `把食材（變動）成本${up ? '提高' : '降低'} ${a}%，例如換供應商、調整份量或漲價。${
        mode === 'rate' ? '變動成本率會乘上這個比例。' : '每份變動成本會乘上這個比例。'
      }`
    case 'fixed':
      return `每月固定成本${up ? '增加' : '減少'} $${fmt(a)}（例如多聘一位員工的月薪、加租倉庫）。固定成本越高，每天需要的營業額越高。`
    case 'days':
      return `每月營業天數${up ? '增加' : '減少'} ${a} 天。總目標不變，天數越少，每天要做的營業額越高。`
    case 'profit':
      return `每月目標利潤${up ? '增加' : '減少'} $${fmt(a)}。會多算出「達成目標利潤所需營收」與每天需要的營業額。`
  }
}

// ---- 本機保存：自訂快捷鍵、目前試算數字、上一步紀錄 ----
export const SIM_KEY = 'boss-radar:sim'
const MAX_HISTORY = 30
const KINDS = Object.keys(KIND_META) as ShortcutKind[]

export interface SimState {
  custom: Shortcut[]
  /** 試算數字是根據哪一份正式設定（JSON）；正式設定改變就重新開始 */
  base: string
  s: SimInput | null
  history: SimInput[]
}

function cleanSim(x: unknown): SimInput | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  const n = (k: string) => (typeof o[k] === 'number' && Number.isFinite(o[k]) ? (o[k] as number) : NaN)
  const s: SimInput = {
    mode: o.mode === 'rate' ? 'rate' : 'unit',
    price: n('price'),
    unitCost: n('unitCost'),
    costRate: n('costRate'),
    fixed: n('fixed'),
    days: n('days'),
    targetProfit: n('targetProfit'),
  }
  return Object.values(s).some((v) => typeof v === 'number' && Number.isNaN(v)) ? null : s
}

export function cleanShortcut(x: unknown): Shortcut | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  if (typeof o.id !== 'string' || !KINDS.includes(o.kind as ShortcutKind)) return null
  if (typeof o.amount !== 'number' || !Number.isFinite(o.amount) || o.amount === 0) return null
  const kind = o.kind as ShortcutKind
  const label = typeof o.label === 'string' && o.label.trim() ? o.label.trim().slice(0, 20) : autoLabel(kind, o.amount)
  return { id: o.id, label, kind, amount: o.amount, custom: true }
}

export function loadSim(base: string, storage: Pick<Storage, 'getItem'> | null = safeStorage()): SimState {
  const empty: SimState = { custom: [], base, s: null, history: [] }
  try {
    const raw = storage?.getItem(SIM_KEY)
    if (!raw) return empty
    const o = JSON.parse(raw) as Record<string, unknown>
    const custom = Array.isArray(o.custom) ? o.custom.map(cleanShortcut).filter((x): x is Shortcut => !!x).slice(0, 30) : []
    if (o.base !== base) return { ...empty, custom }
    const history = Array.isArray(o.history) ? o.history.map(cleanSim).filter((x): x is SimInput => !!x).slice(-MAX_HISTORY) : []
    return { custom, base, s: cleanSim(o.s), history }
  } catch {
    return empty
  }
}

export function saveSim(st: SimState, storage: Pick<Storage, 'setItem'> | null = safeStorage()) {
  try {
    storage?.setItem(SIM_KEY, JSON.stringify({ ...st, history: st.history.slice(-MAX_HISTORY) }))
  } catch {
    /* 私密瀏覽等情況寫不進去：試算仍可使用，只是不會保存 */
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

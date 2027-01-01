import { THEMES, type ThemeChoice } from './screenText'

/** 顧客「現在叫號」頁（/now）的排版與文字：放在連結參數裡，顧客不用讀店內資料 */
export interface NowLayout {
  store: number
  label: number
  number: number
  waiting: number
  showStore: boolean
  showWaiting: boolean
  showTime: boolean
  /** 叫號標題，多個時每次叫號隨機換一個 */
  labels: string[]
  closed: string
  waitingLabel: string
  /** 輪播訊息 */
  messages: string[]
  theme: ThemeChoice
}

export const NOW_DEFAULT: NowLayout = {
  store: 100, label: 100, number: 100, waiting: 100, showStore: true, showWaiting: true, showTime: true,
  labels: ['現在叫號'], closed: '目前未營業', waitingLabel: '也可以取餐', messages: [], theme: 'forest',
}
export const NOW_RANGE = { store: [60, 300], label: [60, 300], number: [40, 170], waiting: [60, 250] } as const

type SizeKey = keyof typeof NOW_RANGE
const SIZE_KEYS: SizeKey[] = ['store', 'label', 'number', 'waiting']
const SHORT: Record<SizeKey, string> = { store: 's', label: 'l', number: 'n', waiting: 'w' }

const clamp = (k: SizeKey, v: number) => Math.round(Math.min(NOW_RANGE[k][1], Math.max(NOW_RANGE[k][0], v)))
const clean = (s: unknown, len: number) => String(s ?? '').replace(/[|\n\r]/g, ' ').trim().slice(0, len)
const list = (a: unknown, len: number) => (Array.isArray(a) ? a.map((x) => clean(x, len)).filter(Boolean).slice(0, 10) : [])
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

export function normalizeLayout(x: Partial<NowLayout> | null | undefined): NowLayout {
  const v = { ...NOW_DEFAULT, ...(x ?? {}) }
  for (const k of SIZE_KEYS) v[k] = clamp(k, Number(v[k]) || NOW_DEFAULT[k])
  const labels = list(v.labels, 20)
  return {
    ...v,
    labels: labels.length ? labels : NOW_DEFAULT.labels,
    closed: clean(v.closed, 20) || NOW_DEFAULT.closed,
    waitingLabel: clean(v.waitingLabel, 12) || NOW_DEFAULT.waitingLabel,
    messages: list(v.messages, 40),
    theme: v.theme === 'random' || v.theme in THEMES ? v.theme : 'forest',
  }
}

/** 只寫入和預設不同的值，連結保持短 */
export function layoutQuery(x: NowLayout): string {
  const p = new URLSearchParams()
  for (const k of SIZE_KEYS) if (x[k] !== NOW_DEFAULT[k]) p.set(SHORT[k], String(x[k]))
  if (!x.showStore) p.set('hs', '1')
  if (!x.showWaiting) p.set('hw', '1')
  if (!x.showTime) p.set('ht', '1')
  if (!same(x.labels, NOW_DEFAULT.labels)) p.set('t', x.labels.join('|'))
  if (x.closed !== NOW_DEFAULT.closed) p.set('c', x.closed)
  if (x.waitingLabel !== NOW_DEFAULT.waitingLabel) p.set('wl', x.waitingLabel)
  if (x.messages.length) p.set('m', x.messages.join('|'))
  if (x.theme !== NOW_DEFAULT.theme) p.set('th', x.theme)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export function layoutFromQuery(q: URLSearchParams): NowLayout {
  const v: Partial<NowLayout> = {}
  for (const k of SIZE_KEYS) { const r = q.get(SHORT[k]); if (r !== null && r !== '' && !Number.isNaN(Number(r))) v[k] = Number(r) }
  v.showStore = q.get('hs') !== '1'
  v.showWaiting = q.get('hw') !== '1'
  v.showTime = q.get('ht') !== '1'
  if (q.get('t')) v.labels = q.get('t')!.split('|')
  if (q.get('c')) v.closed = q.get('c')!
  if (q.get('wl')) v.waitingLabel = q.get('wl')!
  if (q.get('m')) v.messages = q.get('m')!.split('|')
  if (q.get('th')) v.theme = q.get('th') as ThemeChoice
  return normalizeLayout(v)
}

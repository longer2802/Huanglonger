/** 顧客「現在叫號」頁（/now）的排版：各區字體大小（百分比）與顯示開關，放在連結參數裡，顧客不用讀店內資料 */
export interface NowLayout {
  store: number
  label: number
  number: number
  waiting: number
  showStore: boolean
  showWaiting: boolean
  showTime: boolean
}

export const NOW_DEFAULT: NowLayout = { store: 100, label: 100, number: 100, waiting: 100, showStore: true, showWaiting: true, showTime: true }
export const NOW_RANGE = { store: [60, 300], label: [60, 300], number: [40, 170], waiting: [60, 250] } as const

type SizeKey = keyof typeof NOW_RANGE
const SIZE_KEYS: SizeKey[] = ['store', 'label', 'number', 'waiting']
const SHORT: Record<SizeKey, string> = { store: 's', label: 'l', number: 'n', waiting: 'w' }

const clamp = (k: SizeKey, v: number) => Math.round(Math.min(NOW_RANGE[k][1], Math.max(NOW_RANGE[k][0], v)))

export function normalizeLayout(x: Partial<NowLayout> | null | undefined): NowLayout {
  const v = { ...NOW_DEFAULT, ...(x ?? {}) }
  for (const k of SIZE_KEYS) v[k] = clamp(k, Number(v[k]) || NOW_DEFAULT[k])
  return v
}

/** 只寫入和預設不同的值，連結保持短 */
export function layoutQuery(x: NowLayout): string {
  const p = new URLSearchParams()
  for (const k of SIZE_KEYS) if (x[k] !== NOW_DEFAULT[k]) p.set(SHORT[k], String(x[k]))
  if (!x.showStore) p.set('hs', '1')
  if (!x.showWaiting) p.set('hw', '1')
  if (!x.showTime) p.set('ht', '1')
  const s = p.toString()
  return s ? `?${s}` : ''
}

export function layoutFromQuery(q: URLSearchParams): NowLayout {
  const v: Partial<NowLayout> = {}
  for (const k of SIZE_KEYS) { const r = q.get(SHORT[k]); if (r !== null && r !== '' && !Number.isNaN(Number(r))) v[k] = Number(r) }
  v.showStore = q.get('hs') !== '1'
  v.showWaiting = q.get('hw') !== '1'
  v.showTime = q.get('ht') !== '1'
  return normalizeLayout(v)
}

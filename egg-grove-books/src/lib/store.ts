// 本機儲存：資料只存在這台裝置的瀏覽器（localStorage），不上傳任何伺服器
import { useSyncExternalStore } from 'react'
import { emptyData, parseData, type Data } from './books'

export const KEY = 'egb:data:v1'
const PREV = 'egb:data:v1:prev'

let state: Data = load()
let saveError: string | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return emptyData()
    const r = parseData(JSON.parse(raw))
    if (r.ok) return r.data
    // 主資料損毀時改讀上一版，不直接覆蓋
    const prev = localStorage.getItem(PREV)
    const p = prev ? parseData(JSON.parse(prev)) : null
    if (p?.ok) return p.data
  } catch { /* 讀不到就用空白資料，但不寫回，避免蓋掉原檔 */ }
  return emptyData()
}

function persist(): boolean {
  try {
    const cur = localStorage.getItem(KEY)
    if (cur) localStorage.setItem(PREV, cur)
    localStorage.setItem(KEY, JSON.stringify(state))
    saveError = null
    return true
  } catch {
    saveError = '儲存失敗：瀏覽器空間不足或處於私密模式。資料暫時保留在畫面上，請先匯出備份。'
    return false
  }
}

export function update(f: (d: Data) => Data): boolean {
  state = f(state)
  const ok = persist()
  emit()
  return ok
}
export function replaceAll(d: Data) { return update(() => d) }
export const retrySave = () => { const ok = persist(); emit(); return ok }

const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f) }
export const useData = () => useSyncExternalStore(subscribe, () => state)
export const useSaveError = () => useSyncExternalStore(subscribe, () => saveError)

export const uid = () => (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`)

/** 跨分頁同步（同一台裝置開兩個分頁時） */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === KEY) { state = load(); emit() } })
  navigator.storage?.persist?.().catch(() => {})
}

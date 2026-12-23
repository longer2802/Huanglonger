// 建立損益模型填到一半的資料：每次修改就存在手機，切到別的 App 再回來（網頁被系統重新載入）也不會不見
import type { Profile } from './breakeven'

const KEY = 'boss-radar:setup-draft'

export interface SetupDraft {
  month: string
  step: number
  p: Profile
  name: string
  backfill: number | null
  savedAt: number
}

export function loadSetupDraft(month: string): SetupDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null') as SetupDraft | null
    if (!d || d.month !== month || !d.p || typeof d.step !== 'number') return null
    return d
  } catch {
    return null
  }
}

export function saveSetupDraft(d: Omit<SetupDraft, 'savedAt'>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...d, savedAt: Date.now() }))
  } catch {
    /* 私密模式等無法寫入時略過 */
  }
}

export function clearSetupDraft() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* 略過 */
  }
}

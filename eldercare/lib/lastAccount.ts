// 記住上次登入的 Google 帳號（只存在這支手機），下次登入頁可以一鍵「以 ○○ 繼續」
const KEY = 'eldercare:last-account'

export interface LastAccount {
  email: string
  name: string
  photo?: string
}

export function loadLastAccount(): LastAccount | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null')
    return v && typeof v.email === 'string' && v.email ? { email: v.email, name: String(v.name || v.email), photo: typeof v.photo === 'string' ? v.photo : undefined } : null
  } catch {
    return null
  }
}

export function saveLastAccount(a: LastAccount) {
  try {
    localStorage.setItem(KEY, JSON.stringify(a))
  } catch {
    /* 私密瀏覽等無法寫入時略過 */
  }
}

export function forgetLastAccount() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* 略過 */
  }
}

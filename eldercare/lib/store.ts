import type { ColName, ColTypes, Family, Profile, Guest, Stamp } from './types'

export interface AppUser {
  uid: string
  name: string
  photo?: string
}

export type Unsub = () => void
export type NewDoc<C extends ColName> = Omit<ColTypes[C], 'id' | 'updatedBy' | 'updatedAt'>

/** 雲端（Firebase）與本機預覽共用同一組介面，畫面不用分兩套 */
export interface Store {
  mode: 'firebase' | 'local'
  onAuth(cb: (u: AppUser | null) => void): Unsub
  /** hint：上次登入的 Email，直接用這個帳號登入、不再顯示選擇帳號 */
  signIn(opts?: { hint?: string }): Promise<void>
  signOut(): Promise<void>
  watchMyFamilies(uid: string, cb: (list: Family[]) => void, onError?: (e: Error) => void): Unsub
  createFamily(user: AppUser, name: string, profile: Profile): Promise<string>
  /** 回傳家庭 ID；碼錯誤會丟出 Error('找不到…') */
  joinFamily(user: AppUser, code: string): Promise<string>
  watchFamily(fid: string, cb: (f: Family | null) => void, onError?: (e: Error) => void): Unsub
  updateFamily(fid: string, user: AppUser, patch: { name?: string; profile?: Profile; guests?: Guest[] }): Promise<void>
  watchCol<C extends ColName>(fid: string, col: C, cb: (items: ColTypes[C][]) => void, onError?: (e: Error) => void): Unsub
  saveDoc<C extends ColName>(fid: string, col: C, user: AppUser, data: NewDoc<C>, id?: string): Promise<string>
  removeDoc(fid: string, col: ColName, id: string): Promise<void>
}

export const stampOf = (u: AppUser): Stamp => ({ uid: u.uid, name: u.name })

let store: Promise<Store> | null = null
/** 依是否有 Firebase 金鑰載入對應的實作（Firebase SDK 只在需要時才下載） */
export function getStore(): Promise<Store> {
  if (!store) {
    store = import('./firebaseConfig').then(async ({ firebaseConfigured }) =>
      firebaseConfigured ? (await import('./storeFirebase')).createFirebaseStore() : (await import('./storeLocal')).createLocalStore(),
    )
  }
  return store
}

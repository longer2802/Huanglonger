export interface AppUser {
  uid: string
  name: string
  anonymous: boolean
}

export interface TxResult<T> { committed: boolean; value: T | null }

/** 雲端（Firebase Realtime Database）與本機 Demo 共用的最小資料介面 */
export interface Db {
  kind: 'firebase' | 'local'
  on<T = unknown>(path: string, cb: (v: T | null) => void, opt?: { limitToLast?: number }): () => void
  get<T = unknown>(path: string): Promise<T | null>
  set(path: string, v: unknown): Promise<void>
  /** 多路徑更新（路徑相對於 root） */
  update(root: string, patch: Record<string, unknown>): Promise<void>
  remove(path: string): Promise<void>
  transaction<T>(path: string, fn: (cur: T | null) => T | undefined): Promise<TxResult<T>>
  /** 以伺服器時間校正後的現在時間 */
  now(): number
  onConnected(cb: (ok: boolean) => void): () => void
  /** 斷線時由伺服器自動寫入（在線狀態） */
  onDisconnectUpdate(path: string, v: Record<string, unknown>): void
}

export interface AuthApi {
  onUser(cb: (u: AppUser | null) => void): () => void
  current(): AppUser | null
  signInGoogle(): Promise<void>
  signInAnon(): Promise<void>
  signOut(): Promise<void>
}

export interface Backend {
  db: Db
  auth: AuthApi
  /** 雲端設定是否存在；local = 本機 Demo（只在同一瀏覽器的分頁間同步） */
  mode: 'firebase' | 'local'
  emulator: boolean
}

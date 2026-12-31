import { initializeApp, type FirebaseOptions } from 'firebase/app'
import {
  connectDatabaseEmulator, get, getDatabase, limitToLast, onDisconnect, onValue, query, ref, remove, runTransaction, set, update,
} from 'firebase/database'
import {
  connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, getRedirectResult, signInAnonymously, signInWithPopup, signInWithRedirect, signOut,
  type User,
} from 'firebase/auth'
import type { AppUser, AuthApi, Backend, Db } from './types'

const toUser = (u: User | null): AppUser | null =>
  u ? { uid: u.uid, name: u.displayName || (u.isAnonymous ? '未命名裝置' : u.email?.split('@')[0] || '使用者'), anonymous: u.isAnonymous } : null

/** iPhone／iPad「加入主畫面」的 App 模式 */
const standalone = () => typeof window !== 'undefined' &&
  ((navigator as { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches)

/**
 * 網站自己的伺服器（server.mjs）會把 /__/auth/* 轉給 Firebase，登入就能在同一個網域完成。
 * 不同網域時，iPhone Safari 會擋掉跨網站儲存，重新導向登入回來後會變成「沒登入」，一直要求重新登入。
 */
// 需要先在 Google Cloud 的 OAuth 用戶端加上 https://<網域>/__/auth/handler，所以預設關閉，設 VITE_AUTH_SAME_ORIGIN=1 才啟用
export function sameOriginAuth(_host: string, flag?: string) {
  return flag === '1'
}

export function firebaseBackend(config: FirebaseOptions, emulator: boolean): Backend {
  if (!emulator && typeof location !== 'undefined' && sameOriginAuth(location.hostname, import.meta.env.VITE_AUTH_SAME_ORIGIN)) {
    config = { ...config, authDomain: location.host }
  }
  const app = initializeApp(config)
  const rtdb = getDatabase(app)
  const fa = getAuth(app)
  if (emulator) {
    connectDatabaseEmulator(rtdb, '127.0.0.1', 9000)
    connectAuthEmulator(fa, 'http://127.0.0.1:9099', { disableWarnings: true })
  }
  let offset = 0
  onValue(ref(rtdb, '.info/serverTimeOffset'), (s) => { offset = Number(s.val()) || 0 })

  const db: Db = {
    kind: 'firebase',
    on(path, cb, opt) {
      const r = opt?.limitToLast ? query(ref(rtdb, path), limitToLast(opt.limitToLast)) : ref(rtdb, path)
      return onValue(r, (s) => cb(s.val()), () => cb(null))
    },
    async get(path) { return (await get(ref(rtdb, path))).val() },
    async set(path, v) { await set(ref(rtdb, path), v) },
    async update(root, patch) { await update(ref(rtdb, root), patch) },
    async remove(path) { await remove(ref(rtdb, path)) },
    async transaction(path, fn) {
      // Transaction 第一次執行時若本機沒有快取會拿到 null，「存在才更新」的寫入會被直接放棄。
      // 先掛著監聽讓快取保持最新，再執行 Transaction。
      const r0 = ref(rtdb, path)
      let off = () => {}
      await new Promise<void>((ok) => { off = onValue(r0, () => ok(), () => ok()) })
      try {
        const r = await runTransaction(r0, (cur) => fn(cur), { applyLocally: false })
        return { committed: r.committed, value: r.snapshot.val() }
      } finally { off() }
    },
    now: () => Date.now() + offset,
    onConnected(cb) { return onValue(ref(rtdb, '.info/connected'), (s) => cb(s.val() === true)) },
    onDisconnectUpdate(path, v) { void onDisconnect(ref(rtdb, path)).update(v) },
  }

  // 重新導向登入回來時，把錯誤顯示出來（成功時 onAuthStateChanged 會自動更新）
  getRedirectResult(fa).catch((e) => console.warn('redirect sign-in failed', (e as { code?: string }).code))

  const auth: AuthApi = {
    onUser(cb) { return onAuthStateChanged(fa, (u) => cb(toUser(u))) },
    current: () => toUser(fa.currentUser),
    async signInGoogle() {
      const p = new GoogleAuthProvider()
      // 主畫面 App 模式：同網域登入時改用重新導向（跨網域的重新導向在 iPhone 會失敗，所以仍先試彈出視窗）
      if (standalone() && sameOriginAuth(location.hostname, import.meta.env.VITE_AUTH_SAME_ORIGIN)) { await signInWithRedirect(fa, p); return }
      try { await signInWithPopup(fa, p) } catch (e) {
        // iOS 主畫面 App 或封鎖彈出視窗時改用重新導向
        if ((e as { code?: string }).code === 'auth/popup-blocked') await signInWithRedirect(fa, p)
        else throw e
      }
    },
    async signInAnon() { await signInAnonymously(fa) },
    async signOut() { await signOut(fa) },
  }
  return { db, auth, mode: 'firebase', emulator }
}

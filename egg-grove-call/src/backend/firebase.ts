import { initializeApp, type FirebaseOptions } from 'firebase/app'
import {
  connectDatabaseEmulator, get, getDatabase, limitToLast, onDisconnect, onValue, query, ref, remove, runTransaction, set, update,
} from 'firebase/database'
import {
  connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, signInAnonymously, signInWithPopup, signInWithRedirect, signOut,
  type User,
} from 'firebase/auth'
import type { AppUser, AuthApi, Backend, Db } from './types'

const toUser = (u: User | null): AppUser | null =>
  u ? { uid: u.uid, name: u.displayName || (u.isAnonymous ? '未命名裝置' : u.email?.split('@')[0] || '使用者'), anonymous: u.isAnonymous } : null

export function firebaseBackend(config: FirebaseOptions, emulator: boolean): Backend {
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

  const auth: AuthApi = {
    onUser(cb) { return onAuthStateChanged(fa, (u) => cb(toUser(u))) },
    current: () => toUser(fa.currentUser),
    async signInGoogle() {
      const p = new GoogleAuthProvider()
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

import { useApp } from '../store/app'
import { db, openDB, space, useSpace, type Coll } from './db'
import { firebase, firebaseConfigured } from './firebase'
import { setSyncKick } from './repo'
import { sanitizeDesign } from '../flags/model'

/**
 * 雲端同步（Firestore）：
 * - 寫入：outbox 佇列 → 上線且登入時逐筆上傳；失敗保留並重試（指數退避）
 * - 讀取：登入時拉取 users/{uid}/ 各集合，依 updatedAt「新的覆蓋舊的」合併
 * - 只同步使用者自己的資料；路徑都在 users/{uid}/ 下，由安全規則保護
 */
const COLLS: Coll[] = ['flags', 'flagAssets', 'visits', 'favorites', 'guideHistory']
let uid: string | null = null
let running = false
let timer: ReturnType<typeof setTimeout> | undefined

export function kick(delay = 800) {
  clearTimeout(timer)
  timer = setTimeout(() => void flush(), delay)
}
setSyncKick(() => kick())

/** 清掉 undefined（Firestore 不接受） */
function clean<T extends object>(o: T): T {
  return JSON.parse(JSON.stringify(o)) as T
}

async function flush() {
  if (!uid || running || space() !== `u_${uid}`) return
  if (!navigator.onLine) return useApp.getState().set({ syncState: 'offline' })
  running = true
  useApp.getState().set({ syncState: 'syncing' })
  try {
    const { fs } = await firebase()
    const { doc, setDoc } = await import('firebase/firestore')
    const items = await db().outbox.orderBy('at').toArray()
    let failed = 0
    for (const it of items) {
      const row = await db()[it.coll].get(it.docId)
      try {
        if (row) {
          if (it.coll === 'flagAssets' && (row as { localOnly?: boolean }).localOnly) {
            await db().outbox.delete(it.key)
            continue
          }
          const data = clean(row as object) as Record<string, unknown>
          delete data.localOnly
          await setDoc(doc(fs, 'users', uid, it.coll, it.docId), data)
        }
        await db().outbox.delete(it.key)
      } catch (e) {
        failed++
        await db().outbox.update(it.key, { tries: it.tries + 1, error: (e as Error).message.slice(0, 200) })
        // 權限錯誤（資料格式不符規則）不會因為重試而成功：超過 5 次就停止重試這筆
        if (it.tries + 1 >= 5) await db().outbox.delete(it.key)
      }
    }
    useApp.getState().set({ syncState: failed ? 'error' : 'idle', syncError: failed ? `${failed} 筆資料同步失敗，稍後會再試` : undefined })
    if (failed) kick(30000)
  } catch (e) {
    useApp.getState().set({ syncState: 'error', syncError: (e as Error).message })
    kick(60000)
  } finally {
    running = false
  }
}

async function pull() {
  if (!uid || space() !== `u_${uid}`) return
  const { fs } = await firebase()
  const { collection, getDocs } = await import('firebase/firestore')
  for (const c of COLLS) {
    const snap = await getDocs(collection(fs, 'users', uid, c))
    const table = db()[c]
    for (const d of snap.docs) {
      const remote = d.data() as { id: string; updatedAt: number; design?: unknown }
      if (c === 'flags') remote.design = sanitizeDesign(remote.design)
      const local = (await table.get(d.id)) as { updatedAt: number } | undefined
      const pending = await db().outbox.get(`${c}/${d.id}`)
      if (!local || (!pending && remote.updatedAt >= local.updatedAt)) await (table as unknown as { put: (x: unknown) => Promise<unknown> }).put(remote)
    }
  }
}

/** 把訪客模式的資料搬進登入帳號（使用者同意後才呼叫） */
export async function migrateGuest(): Promise<number> {
  const guest = openDB('guest')
  let n = 0
  for (const c of COLLS) {
    const rows = await guest[c].toArray()
    for (const r of rows) {
      await (db()[c] as unknown as { put: (x: unknown) => Promise<unknown> }).put({ ...r, updatedAt: Date.now() })
      await db().outbox.put({ key: `${c}/${(r as { id: string }).id}`, coll: c, docId: (r as { id: string }).id, op: 'put', at: Date.now(), tries: 0 })
      n++
    }
  }
  await guest.delete()
  kick(100)
  return n
}

export async function guestCount(): Promise<number> {
  const g = openDB('guest')
  return (await g.visits.count()) + (await g.flags.count())
}

/** 監聽登入狀態，切換本機資料空間 */
export async function initAuth(onUser?: () => void) {
  if (!firebaseConfigured) return
  try {
    const { auth } = await firebase()
    const { onAuthStateChanged, getRedirectResult } = await import('firebase/auth')
    getRedirectResult(auth).catch(() => undefined)
    onAuthStateChanged(auth, async (u) => {
      uid = u?.uid ?? null
      if (!useApp.getState().simSpot) useSpace(u ? `u_${u.uid}` : 'guest')
      useApp.getState().set({ user: u ? { uid: u.uid, email: u.email, name: u.displayName, photo: u.photoURL } : null, syncState: u ? 'idle' : 'off' })
      if (u) {
        try {
          await pull()
        } catch (e) {
          useApp.getState().set({ syncState: 'error', syncError: (e as Error).message })
        }
        kick(100)
      }
      onUser?.()
    })
    addEventListener('online', () => kick(200))
    addEventListener('offline', () => uid && useApp.getState().set({ syncState: 'offline' }))
  } catch (e) {
    console.warn('Firebase 初始化失敗', e)
  }
}

export const pendingCount = () => db().outbox.count()

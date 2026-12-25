// 雲端模式：Firebase Authentication（Google 登入）＋ Cloud Firestore 即時同步
import { initializeApp, getApps } from 'firebase/app'
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
} from 'firebase/auth'
import { saveLastAccount } from './lastAccount'
import {
  arrayUnion,
  connectFirestoreEmulator,
  collection,
  deleteDoc,
  doc,
  getDoc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore'
import { firebaseConfig } from './firebaseConfig'
import { isValidCode, newInviteCode, normalizeCode } from './invite'
import type { AppUser, NewDoc, Store } from './store'
import { stampOf } from './store'
import type { ColName, ColTypes, Family } from './types'

/** Firestore 的 Timestamp 轉成毫秒；寫入中（尚未拿到伺服器時間）先用現在時間 */
function fromDoc<T>(id: string, d: DocumentData): T {
  const at = d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : Date.now()
  return { ...d, id, updatedAt: at } as T
}

function friendly(e: unknown): Error {
  const code = (e as { code?: string })?.code ?? ''
  if (code === 'permission-denied') return new Error('沒有權限：你可能不是這個家庭的成員，或邀請碼不正確')
  if (code === 'unavailable') return new Error('目前連不上網路，恢復連線後會自動同步')
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return new Error('已取消登入')
  if (code === 'auth/unauthorized-domain') return new Error('這個網址還沒加入 Firebase「授權網域」，請依設定說明加入')
  return e instanceof Error ? e : new Error(String(e))
}

/**
 * 寫入時：被拒絕（沒權限）要馬上告訴使用者；但離線時 Firestore 會等到連線才回應，
 * 所以最多等 2 秒，沒有錯誤就當作已存在手機、稍後自動上傳。
 */
async function settle(p: Promise<unknown>): Promise<void> {
  let failed: unknown = null
  const watched = p.catch((e) => {
    failed = e
  })
  await Promise.race([watched, new Promise((r) => setTimeout(r, 2000))])
  if (failed) throw friendly(failed)
}

/**
 * 即時訂閱遇到「沒有權限」時自動重試：剛建立或剛加入家庭的那幾秒，
 * 雲端還沒確認成員名單，第一次訂閱可能被安全規則擋下，稍後就會通過。
 * 重試 5 次仍被拒絕才回報錯誤（真的不是成員）。
 */
function resilient(start: (onErr: (e: unknown) => void) => () => void, onError?: (e: Error) => void): () => void {
  let stop = () => {}
  let timer: ReturnType<typeof setTimeout> | undefined
  let tries = 0
  let closed = false
  const run = () => {
    stop = start((e) => {
      const code = (e as { code?: string })?.code
      if (!closed && code === 'permission-denied' && tries < 5) {
        tries++
        timer = setTimeout(run, 600 * tries)
      } else onError?.(friendly(e))
    })
  }
  run()
  return () => {
    closed = true
    clearTimeout(timer)
    stop()
  }
}

export function createFirebaseStore(): Store {
  const app = getApps()[0] ?? initializeApp(firebaseConfig)
  let auth: Auth
  try {
    // 登入狀態存在手機（IndexedDB，不行時改用 localStorage），關掉 App 再打開不用重新登入
    auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence], popupRedirectResolver: browserPopupRedirectResolver })
  } catch {
    auth = getAuth(app) // 已初始化過（例如開發時熱更新）
  }
  let db: Firestore
  try {
    // 離線快取：沒網路也能看到上次的資料，恢復連線自動同步
    db = initializeFirestore(app, {
      // 選填欄位沒填（undefined）時直接略過，不要整筆存檔失敗
      ignoreUndefinedProperties: true,
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    })
  } catch {
    db = initializeFirestore(app, { ignoreUndefinedProperties: true })
  }
  // 只給自動化測試用：連到本機的 Firebase 模擬器，不碰真的雲端資料
  if (process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === '1') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8085)
  }

  const famRef = (fid: string) => doc(db, 'families', fid)
  const stamp = (u: AppUser) => ({ updatedBy: stampOf(u), updatedAt: serverTimestamp() })

  return {
    mode: 'firebase',
    onAuth(cb) {
      return onAuthStateChanged(auth, (u) => {
        if (u?.email) saveLastAccount({ email: u.email, name: u.displayName || u.email.split('@')[0], photo: u.photoURL || undefined })
        cb(u ? { uid: u.uid, name: u.displayName || u.email?.split('@')[0] || '家人', photo: u.photoURL || undefined } : null)
      })
    },
    async signIn(opts) {
      // 只在模擬器測試 build 存在：模擬器接受未簽章的假 Google 帳號（正式 build 會整段移除）
      if (process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === '1') {
        const fake = (window as unknown as { __emuUser?: { sub: string; email: string; name: string } }).__emuUser
        if (fake) {
          await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ ...fake, email_verified: true })))
          return
        }
      }
      const provider = new GoogleAuthProvider()
      // 記得上次的帳號就直接用它（不跳選擇帳號）；按「使用其他帳號」才讓使用者選
      provider.setCustomParameters(opts?.hint ? { login_hint: opts.hint } : { prompt: 'select_account' })
      try {
        await signInWithPopup(auth, provider)
      } catch (e) {
        const code = (e as { code?: string })?.code
        // 加到主畫面的 App 模式有時擋彈出視窗，改用整頁跳轉
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, provider)
        else throw friendly(e)
      }
    },
    async signOut() {
      await signOut(auth)
    },
    watchMyFamilies(uid, cb, onError) {
      const q = query(collection(db, 'families'), where('memberUids', 'array-contains', uid))
      return onSnapshot(q, (s) => cb(s.docs.map((d) => fromDoc<Family>(d.id, d.data()))), (e) => onError?.(friendly(e)))
    },
    async createFamily(user, name, profile) {
      const ref = doc(collection(db, 'families'))
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = newInviteCode()
        if ((await getDoc(doc(db, 'invites', code))).exists()) continue
        try {
          await setDoc(ref, {
            name,
            inviteCode: code,
            memberUids: [user.uid],
            members: { [user.uid]: { name: user.name, ...(user.photo ? { photo: user.photo } : {}) } },
            guests: [],
            profile,
            ...stamp(user),
          })
          await setDoc(doc(db, 'invites', code), { familyId: ref.id })
          return ref.id
        } catch (e) {
          throw friendly(e)
        }
      }
      throw new Error('產生邀請碼失敗，請再試一次')
    },
    async joinFamily(user, raw) {
      const code = normalizeCode(raw)
      if (!isValidCode(code)) throw new Error('邀請碼是 6 碼英文與數字，請再確認一次')
      try {
        const inv = await getDoc(doc(db, 'invites', code))
        if (!inv.exists()) throw new Error('找不到這個邀請碼，請確認 6 碼是否正確')
        const fid = inv.data().familyId as string
        // 已經是成員就直接進去
        const mine = await getDoc(famRef(fid)).then(
          (d) => d.exists(),
          () => false,
        )
        if (mine) return fid
        await updateDoc(famRef(fid), {
          memberUids: arrayUnion(user.uid),
          [`members.${user.uid}`]: { name: user.name, ...(user.photo ? { photo: user.photo } : {}) },
          joinCode: code,
          ...stamp(user),
        })
        return fid
      } catch (e) {
        throw friendly(e)
      }
    },
    watchFamily(fid, cb, onError) {
      return resilient((err) => onSnapshot(famRef(fid), (d) => cb(d.exists() ? fromDoc<Family>(d.id, d.data()) : null), err), onError)
    },
    async updateFamily(fid, user, patch) {
      try {
        await updateDoc(famRef(fid), { ...patch, ...stamp(user) })
      } catch (e) {
        throw friendly(e)
      }
    },
    watchCol<C extends ColName>(fid: string, col: C, cb: (items: ColTypes[C][]) => void, onError?: (e: Error) => void) {
      return resilient((err) => onSnapshot(collection(db, 'families', fid, col), (s) => cb(s.docs.map((d) => fromDoc<ColTypes[C]>(d.id, d.data()))), err), onError)
    },
    async saveDoc<C extends ColName>(fid: string, col: C, user: AppUser, data: NewDoc<C>, id?: string) {
      const ref = id ? doc(db, 'families', fid, col, id) : doc(collection(db, 'families', fid, col))
      const clean = Object.fromEntries(Object.entries(data as Record<string, unknown>).filter(([, v]) => v !== undefined))
      await settle(setDoc(ref, { ...clean, ...stamp(user) }))
      return ref.id
    },
    async removeDoc(fid, col, id) {
      await settle(deleteDoc(doc(db, 'families', fid, col, id)))
    },
  }
}

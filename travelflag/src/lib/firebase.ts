import type { FirebaseApp } from 'firebase/app'
import type { Auth } from 'firebase/auth'
import type { Firestore } from 'firebase/firestore'

/**
 * Firebase（延遲載入）。沒有設定環境變數時 App 以「本機模式」運作：資料只存在這台裝置。
 * Firebase Web API Key 是公開識別碼，不是密碼；安全性由 Auth 與 Firestore 規則保證。
 */
const env = import.meta.env
/** 雲端功能開關：必須 VITE_ENABLE_FIREBASE=1 且設定完整；否則一律本機模式（不載入 Firebase SDK） */
export const firebaseEnabledFlag = env.VITE_ENABLE_FIREBASE === '1'
export const firebaseConfigured = firebaseEnabledFlag && !!(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID)

let ready: Promise<{ app: FirebaseApp; auth: Auth; fs: Firestore }> | null = null

export function firebase() {
  if (!firebaseConfigured) return Promise.reject(new Error('尚未設定 Firebase（本機模式）'))
  ready ??= (async () => {
    const [{ initializeApp }, authMod, fsMod] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')])
    const app = initializeApp({
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    })
    const auth = authMod.getAuth(app)
    await authMod.setPersistence(auth, authMod.browserLocalPersistence)
    const fs = fsMod.getFirestore(app)
    if (env.VITE_USE_EMULATORS === '1') {
      authMod.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
      fsMod.connectFirestoreEmulator(fs, '127.0.0.1', 8080)
    }
    return { app, auth, fs }
  })()
  return ready
}

export async function signInGoogle() {
  const { auth } = await firebase()
  const { GoogleAuthProvider, signInWithPopup, signInWithRedirect } = await import('firebase/auth')
  const provider = new GoogleAuthProvider()
  // iOS 主畫面 PWA 不支援彈出視窗，改用轉址
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone
  if (standalone) return signInWithRedirect(auth, provider)
  try {
    return await signInWithPopup(auth, provider)
  } catch (e) {
    if ((e as { code?: string }).code === 'auth/popup-blocked') return signInWithRedirect(auth, provider)
    throw e
  }
}

export async function signInEmail(email: string, password: string, create: boolean) {
  const { auth } = await firebase()
  const m = await import('firebase/auth')
  return create ? m.createUserWithEmailAndPassword(auth, email, password) : m.signInWithEmailAndPassword(auth, email, password)
}

export async function resetPassword(email: string) {
  const { auth } = await firebase()
  const m = await import('firebase/auth')
  return m.sendPasswordResetEmail(auth, email)
}

export async function signOutUser() {
  const { auth } = await firebase()
  const m = await import('firebase/auth')
  return m.signOut(auth)
}

export function authErrorText(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  const map: Record<string, string> = {
    'auth/invalid-email': 'Email 格式不正確',
    'auth/missing-password': '請輸入密碼',
    'auth/weak-password': '密碼至少需要 6 個字元',
    'auth/email-already-in-use': '這個 Email 已經註冊過，請直接登入',
    'auth/invalid-credential': 'Email 或密碼不正確',
    'auth/wrong-password': 'Email 或密碼不正確',
    'auth/user-not-found': 'Email 或密碼不正確',
    'auth/too-many-requests': '嘗試次數太多，請稍後再試',
    'auth/network-request-failed': '網路連線失敗',
    'auth/popup-closed-by-user': '登入視窗已關閉',
    'auth/unauthorized-domain': '這個網域尚未加入 Firebase 授權網域',
    'auth/operation-not-allowed': 'Firebase 尚未啟用這個登入方式',
  }
  return map[code] ?? (e instanceof Error ? e.message : '登入失敗')
}

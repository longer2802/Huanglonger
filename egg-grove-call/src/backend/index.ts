import type { Backend } from './types'
import { localBackend } from './local'

export type { Backend } from './types'

const env = import.meta.env
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
}
export const hasCloudConfig = !!(firebaseConfig.apiKey && firebaseConfig.databaseURL && firebaseConfig.projectId)

let cached: Promise<Backend> | null = null
/** 有 Firebase 設定就用雲端；沒有（或網址帶 ?demo=1）就用本機 Demo */
export function backend(): Promise<Backend> {
  if (cached) return cached
  const forceDemo = new URLSearchParams(location.search).get('demo') === '1' || sessionStorage.getItem('egc-demo') === '1'
  if (forceDemo) sessionStorage.setItem('egc-demo', '1')
  const emulator = env.VITE_USE_EMULATOR === '1'
  cached = !forceDemo && (hasCloudConfig || emulator)
    ? import('./firebase').then((m) => m.firebaseBackend(
      emulator ? { apiKey: 'demo-key', projectId: 'demo-egg-grove', databaseURL: 'http://127.0.0.1:9000?ns=demo-egg-grove' } : (firebaseConfig as never),
      emulator,
    ))
    : Promise.resolve(localBackend())
  return cached
}

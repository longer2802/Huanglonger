// 六個 NEXT_PUBLIC_FIREBASE_* 都有填才啟用雲端同步；否則用本機預覽模式
export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
}

export const REQUIRED_KEYS = ['apiKey', 'authDomain', 'projectId', 'appId'] as const

export const firebaseConfigured = REQUIRED_KEYS.every((k) => firebaseConfig[k].trim() !== '')

export const missingKeys = () =>
  Object.entries(firebaseConfig)
    .filter(([, v]) => !v.trim())
    .map(([k]) => 'NEXT_PUBLIC_FIREBASE_' + k.replace(/[A-Z]/g, (c) => '_' + c).toUpperCase())

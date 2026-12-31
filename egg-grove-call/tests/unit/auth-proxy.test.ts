import { describe, expect, it } from 'vitest'
import { sameOriginAuth } from '../../src/backend/firebase'
// @ts-expect-error 純 JS 伺服器
import { authTarget } from '../../server.mjs'

describe('同網域登入（iPhone 一直要求登入的修正）', () => {
  it('預設維持 firebaseapp.com；設定 VITE_AUTH_SAME_ORIGIN=1 才改用自己網域', () => {
    expect(sameOriginAuth('egg-grove-call--studio-1.asia-east1.hosted.app')).toBe(false)
    expect(sameOriginAuth('egg-grove-call.vercel.app')).toBe(false)
    expect(sameOriginAuth('localhost')).toBe(false)
    expect(sameOriginAuth('call.example.com', '1')).toBe(true)
  })
  it('伺服器找得到要轉送的 Firebase 登入網域', () => {
    expect(authTarget({ VITE_FIREBASE_AUTH_DOMAIN: 'p.firebaseapp.com' })).toBe('https://p.firebaseapp.com')
    expect(authTarget({ FIREBASE_WEBAPP_CONFIG: JSON.stringify({ authDomain: 'q.firebaseapp.com' }) })).toBe('https://q.firebaseapp.com')
    expect(authTarget({ FIREBASE_CONFIG: JSON.stringify({ projectId: 'r' }) })).toBe('https://r.firebaseapp.com')
    expect(authTarget({ AUTH_PROXY_TARGET: 'http://127.0.0.1:9/' })).toBe('http://127.0.0.1:9')
  })
})

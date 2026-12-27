import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, getDocs, collection, setDoc, updateDoc } from 'firebase/firestore'

/** 安全規則測試（Firestore Emulator，匿名測試帳號 alice / bob，不含真實資料） */
let env: RulesTestEnvironment
const now = Date.now()
const stamps = { createdAt: now, updatedAt: now, schemaVersion: 1 }
const visit = (id: string, extra: Record<string, unknown> = {}) => ({
  id, attractionId: 'Q1', attractionName: '測試景點', latitude: 25.03, longitude: 121.56, flagId: 'f_test',
  visitedAt: now, localDate: '2026-01-01', timeZone: 'Asia/Taipei', visitType: 'gps', ...stamps, ...extra,
})
const flag = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: '測試旗', design: { shape: 'rect', bg: 'solid', colors: ['#102D46'], layers: [], pole: 'gold' }, ...stamps, ...extra })

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-travelflag', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

const alice = () => env.authenticatedContext('alice').firestore()
const bob = () => env.authenticatedContext('bob').firestore()
const anon = () => env.unauthenticatedContext().firestore()

describe('本人存取', () => {
  it('本人可以建立、讀取、更新、刪除自己的插旗紀錄', async () => {
    const ref = doc(alice(), 'users/alice/visits/v_abcd1')
    await assertSucceeds(setDoc(ref, visit('v_abcd1')))
    await assertSucceeds(getDoc(ref))
    await assertSucceeds(updateDoc(ref, { note: '好玩', updatedAt: now + 1 }))
    await assertSucceeds(deleteDoc(ref))
  })
  it('本人可以存旗幟、收藏、成就、偏好設定、導覽紀錄', async () => {
    const db = alice()
    await assertSucceeds(setDoc(doc(db, 'users/alice/flags/f_abcd1'), flag('f_abcd1')))
    await assertSucceeds(setDoc(doc(db, 'users/alice/favorites/fav_Q1'), { id: 'fav_Q1', attractionId: 'Q1', title: 't', latitude: 1, longitude: 2, ...stamps }))
    await assertSucceeds(setDoc(doc(db, 'users/alice/achievements/first-flag'), { id: 'first-flag', unlockedAt: now, ...stamps }))
    await assertSucceeds(setDoc(doc(db, 'users/alice/settings/preferences'), { radius: 200, guideLang: 'zh-TW', ...stamps }))
    await assertSucceeds(setDoc(doc(db, 'users/alice/guideHistory/h_abcd1'), { id: 'h_abcd1', attractionId: 'Q1', title: 't', lang: 'zh-TW', listenedAt: now, ...stamps }))
    await assertSucceeds(setDoc(doc(db, 'users/alice'), { nickname: '旅人', ...stamps }))
  })
})

describe('跨帳號與未登入', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'users/alice/visits/v_abcd1'), visit('v_abcd1'))
      await setDoc(doc(c.firestore(), 'users/alice/flags/f_abcd1'), flag('f_abcd1'))
    })
  })
  it('其他使用者不能讀取他人的紀錄', async () => {
    await assertFails(getDoc(doc(bob(), 'users/alice/visits/v_abcd1')))
    await assertFails(getDocs(collection(bob(), 'users/alice/visits')))
    await assertFails(getDoc(doc(bob(), 'users/alice/flags/f_abcd1')))
  })
  it('其他使用者不能修改或刪除他人的紀錄', async () => {
    await assertFails(updateDoc(doc(bob(), 'users/alice/visits/v_abcd1'), { note: 'x', updatedAt: now }))
    await assertFails(deleteDoc(doc(bob(), 'users/alice/visits/v_abcd1')))
    await assertFails(setDoc(doc(bob(), 'users/alice/visits/v_new01'), visit('v_new01')))
  })
  it('未登入不能讀寫任何資料', async () => {
    await assertFails(getDoc(doc(anon(), 'users/alice/visits/v_abcd1')))
    await assertFails(setDoc(doc(anon(), 'users/alice/visits/v_x0001'), visit('v_x0001')))
  })
  it('未定義的集合一律拒絕', async () => {
    await assertFails(setDoc(doc(alice(), 'public/x'), { a: 1 }))
    await assertFails(setDoc(doc(alice(), 'users/alice/secrets/x'), { a: 1 }))
    await assertFails(getDocs(collection(alice(), 'users')))
  })
})

describe('資料驗證', () => {
  const ref = (id = 'v_abcd1') => doc(alice(), `users/alice/visits/${id}`)
  it('座標超出範圍被拒絕', async () => {
    await assertFails(setDoc(ref(), visit('v_abcd1', { latitude: 91 })))
    await assertFails(setDoc(ref(), visit('v_abcd1', { longitude: -181 })))
    await assertFails(setDoc(ref(), visit('v_abcd1', { latitude: '25' })))
  })
  it('文件 id 必須與 id 欄位一致、不能有多餘欄位', async () => {
    await assertFails(setDoc(ref(), visit('v_other')))
    await assertFails(setDoc(ref(), visit('v_abcd1', { isAdmin: true })))
  })
  it('visitType 只能是 gps / manual / custom', async () => {
    await assertFails(setDoc(ref(), visit('v_abcd1', { visitType: 'verified' })))
    await assertSucceeds(setDoc(ref(), visit('v_abcd1', { visitType: 'manual' })))
  })
  it('筆記長度上限 4000 字', async () => {
    await assertSucceeds(setDoc(ref(), visit('v_abcd1', { note: 'a'.repeat(4000) })))
    await assertFails(setDoc(ref('v_abcd2'), visit('v_abcd2', { note: 'a'.repeat(4001) })))
  })
  it('日期格式必須是 YYYY-MM-DD', async () => {
    await assertFails(setDoc(ref(), visit('v_abcd1', { localDate: '2026/01/01' })))
  })
  it('自訂圖案：只接受 PNG／WebP data URL，且 ≤ 64KB', async () => {
    const a = (extra: Record<string, unknown>) => ({ id: 'a_abcd1', mime: 'image/webp', dataUrl: 'data:image/webp;base64,AAAA', bytes: 3, ...stamps, ...extra })
    const r = doc(alice(), 'users/alice/flagAssets/a_abcd1')
    await assertSucceeds(setDoc(r, a({})))
    await assertFails(setDoc(r, a({ bytes: 65537 })))
    await assertFails(setDoc(r, a({ mime: 'image/svg+xml', dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=' })))
    await assertFails(setDoc(r, a({ dataUrl: 'https://example.com/a.png' })))
  })
  it('偏好設定只能寫在 settings/preferences', async () => {
    await assertFails(setDoc(doc(alice(), 'users/alice/settings/other'), { radius: 200, ...stamps }))
  })
  it('旗幟名稱長度上限 40', async () => {
    await assertFails(setDoc(doc(alice(), 'users/alice/flags/f_abcd1'), flag('f_abcd1', { name: 'x'.repeat(41) })))
  })
})

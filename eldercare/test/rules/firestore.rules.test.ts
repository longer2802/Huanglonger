// Firestore 安全規則測試：npm run test:rules（會自動啟動本機 Firestore 模擬器，不連到真的 Firebase）
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore'

let env: RulesTestEnvironment
const CODE = 'K7MP3Q'
const FID = 'fam1'

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-eldercare', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(() => env.cleanup())

const db = (uid: string | null) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore())
const stamp = (uid: string) => ({ updatedBy: { uid, name: uid }, updatedAt: serverTimestamp() })

/** 建立一個家庭：大哥（alice）建立、二姊（bob）已加入；陌生人 mallory 不是成員 */
beforeEach(async () => {
  await env.clearFirestore()
  const a = db('alice')
  await setDoc(doc(a, 'families', FID), {
    name: '阿嬤的照護空間',
    inviteCode: CODE,
    memberUids: ['alice'],
    members: { alice: { name: '大哥' } },
    guests: [],
    profile: { name: '測試', title: '阿嬤' },
    ...stamp('alice'),
  })
  await setDoc(doc(a, 'invites', CODE), { familyId: FID })
  await updateDoc(doc(db('bob'), 'families', FID), { memberUids: arrayUnion('bob'), 'members.bob': { name: '二姊' }, joinCode: CODE, ...stamp('bob') })
  await setDoc(doc(a, 'families', FID, 'meds', 'm1'), { name: '降壓藥', ...stamp('alice') })
})

describe('家庭資料只有成員看得到', () => {
  it('成員可以讀家庭與子資料', async () => {
    await assertSucceeds(getDoc(doc(db('alice'), 'families', FID)))
    await assertSucceeds(getDoc(doc(db('bob'), 'families', FID, 'meds', 'm1')))
  })
  it('成員可以查詢「我的家庭」', async () => {
    await assertSucceeds(getDocs(query(collection(db('bob'), 'families'), where('memberUids', 'array-contains', 'bob'))))
  })
  it('陌生人讀不到家庭、讀不到用藥', async () => {
    await assertFails(getDoc(doc(db('mallory'), 'families', FID)))
    await assertFails(getDoc(doc(db('mallory'), 'families', FID, 'meds', 'm1')))
    await assertFails(getDocs(collection(db('mallory'), 'families', FID, 'meds')))
  })
  it('陌生人不能列出所有家庭', async () => {
    await assertFails(getDocs(collection(db('mallory'), 'families')))
  })
  it('沒登入的人什麼都讀不到', async () => {
    await assertFails(getDoc(doc(db(null), 'families', FID)))
    await assertFails(getDoc(doc(db(null), 'invites', CODE)))
  })
  it('陌生人不能寫入子資料', async () => {
    await assertFails(setDoc(doc(db('mallory'), 'families', FID, 'meds', 'x'), { name: '假藥', ...stamp('mallory') }))
    await assertFails(deleteDoc(doc(db('mallory'), 'families', FID, 'meds', 'm1')))
  })
})

describe('邀請碼加入', () => {
  it('拿到正確邀請碼可以加入（只加自己）', async () => {
    const c = db('carol')
    await assertSucceeds(getDoc(doc(c, 'invites', CODE)))
    await assertSucceeds(updateDoc(doc(c, 'families', FID), { memberUids: arrayUnion('carol'), 'members.carol': { name: '小弟' }, joinCode: CODE, ...stamp('carol') }))
    await assertSucceeds(getDoc(doc(c, 'families', FID, 'meds', 'm1')))
  })
  it('邀請碼錯誤不能加入', async () => {
    await assertFails(updateDoc(doc(db('mallory'), 'families', FID), { memberUids: arrayUnion('mallory'), 'members.mallory': { name: 'x' }, joinCode: 'ZZZZZZ', ...stamp('mallory') }))
  })
  it('加入時不能順便把別人加進來', async () => {
    await assertFails(updateDoc(doc(db('mallory'), 'families', FID), { memberUids: arrayUnion('mallory', 'eve'), 'members.mallory': { name: 'x' }, joinCode: CODE, ...stamp('mallory') }))
  })
  it('加入時不能偷改長輩資料或邀請碼', async () => {
    await assertFails(updateDoc(doc(db('mallory'), 'families', FID), { memberUids: arrayUnion('mallory'), 'members.mallory': { name: 'x' }, joinCode: CODE, 'profile.notes': '竄改', ...stamp('mallory') }))
  })
  it('不能列出所有邀請碼', async () => {
    await assertFails(getDocs(collection(db('mallory'), 'invites')))
  })
  it('陌生人不能替別人的家庭建立邀請碼', async () => {
    await assertFails(setDoc(doc(db('mallory'), 'invites', 'AAAAAA'), { familyId: FID }))
  })
  it('邀請碼不能被改指到別的家庭', async () => {
    await assertFails(setDoc(doc(db('alice'), 'invites', CODE), { familyId: 'other' }))
  })
})

describe('成員的權限邊界', () => {
  it('成員可以更新長輩資料', async () => {
    await assertSucceeds(updateDoc(doc(db('bob'), 'families', FID), { 'profile.notes': '血壓偏高', ...stamp('bob') }))
  })
  it('成員不能把陌生人加進名單', async () => {
    await assertFails(updateDoc(doc(db('bob'), 'families', FID), { memberUids: arrayUnion('mallory'), ...stamp('bob') }))
  })
  it('成員不能踢掉其他人', async () => {
    await assertFails(updateDoc(doc(db('bob'), 'families', FID), { memberUids: ['bob'], ...stamp('bob') }))
  })
  it('成員不能改別人的名字', async () => {
    await assertFails(updateDoc(doc(db('bob'), 'families', FID), { 'members.alice': { name: '亂改' }, ...stamp('bob') }))
  })
  it('不能刪除整個家庭', async () => {
    await assertFails(deleteDoc(doc(db('alice'), 'families', FID)))
  })
})

describe('每筆資料都記錄是誰、何時更新', () => {
  it('正確蓋上自己的名字與伺服器時間才能寫入', async () => {
    await assertSucceeds(setDoc(doc(db('bob'), 'families', FID, 'visits', 'v1'), { date: '2027-01-02', ...stamp('bob') }))
  })
  it('冒用其他家人的名義寫入會被拒絕', async () => {
    await assertFails(setDoc(doc(db('bob'), 'families', FID, 'visits', 'v1'), { date: '2027-01-02', updatedBy: { uid: 'alice', name: '大哥' }, updatedAt: serverTimestamp() }))
  })
  it('自己填的假時間會被拒絕', async () => {
    await assertFails(setDoc(doc(db('bob'), 'families', FID, 'visits', 'v1'), { date: '2027-01-02', updatedBy: { uid: 'bob', name: '二姊' }, updatedAt: new Date('2020-01-01') }))
  })
  it('沒有記錄更新者會被拒絕', async () => {
    await assertFails(setDoc(doc(db('bob'), 'families', FID, 'visits', 'v1'), { date: '2027-01-02' }))
  })
  it('成員可以新增行事曆（請家人協助）', async () => {
    await assertSucceeds(setDoc(doc(db('bob'), 'families', FID, 'events', 'e1'), { date: '2027-01-02', kind: 'help', helpType: '接送', assignee: '', ...stamp('bob') }))
  })
  it('陌生人不能寫入或讀取行事曆', async () => {
    await assertFails(setDoc(doc(db('mallory'), 'families', FID, 'events', 'e2'), { date: '2027-01-02', ...stamp('mallory') }))
    await assertFails(getDoc(doc(db('mallory'), 'families', FID, 'events', 'e1')))
  })
  it('只能寫入允許的資料類別', async () => {
    await assertFails(setDoc(doc(db('bob'), 'families', FID, 'secrets', 'x'), { a: 1, ...stamp('bob') }))
  })
})

describe('建立家庭', () => {
  it('建立者必須是唯一成員', async () => {
    const base = { name: 'x', inviteCode: 'ABCDEF', members: { dave: { name: 'd' } }, guests: [], profile: {}, ...stamp('dave') }
    await assertSucceeds(setDoc(doc(db('dave'), 'families', 'f2'), { ...base, memberUids: ['dave'] }))
    await assertFails(setDoc(doc(db('dave'), 'families', 'f3'), { ...base, memberUids: ['dave', 'alice'] }))
  })
})

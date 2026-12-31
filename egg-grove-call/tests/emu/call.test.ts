import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { anon, asDb, env, google, sleep, until } from './helpers'
import { createService } from '../../src/lib/service'
import { QueueRunner } from '../../src/lib/runner'
import { boardView, sortEvents } from '../../src/lib/queue'
import { businessDate } from '../../src/lib/time'
import type { CallEvent, PendingPickup } from '../../src/lib/types'

const S = 'egg-grove'
const opt = { startNumber: 1, specificUpdatesCounter: false }
let T: RulesTestEnvironment

/** 建立店主、店員、看板帳號 */
async function seed() {
  await T.withSecurityRulesDisabled(async (c) => {
    await c.database().ref(`egc/stores/${S}`).set({
      meta: { owner: 'owner' },
      members: {
        owner: { role: 'admin', name: '店主', addedAt: 1 },
        staff1: { role: 'staff', name: '店員1', addedAt: 1 },
        staff2: { role: 'staff', name: '店員2', addedAt: 1 },
        staff3: { role: 'staff', name: '店員3', addedAt: 1 },
        tv1: { role: 'display', name: '電視', addedAt: 1 },
        tv2: { role: 'display', name: '平板', addedAt: 1 },
      },
    })
    await c.database().ref(`egc/stores/other-shop/members/x`).set({ role: 'admin', name: 'x', addedAt: 1 })
  })
}
const dbOf = (uid: string, tok: Record<string, unknown> = google) => asDb(T.authenticatedContext(uid, tok).database())
const today = () => businessDate(Date.now())

beforeAll(async () => { T = await env() })
afterAll(async () => { await T.cleanup() })
beforeEach(async () => { await T.clearDatabase(); await seed() })

describe('叫號與同步', () => {
  it('多支手機同時按下一號：號碼不重複、流水序號連續', async () => {
    const svcs = ['staff1', 'staff2', 'staff3'].map((u) => [u, createService(dbOf(u), S)] as const)
    const res = await Promise.all(svcs.flatMap(([u, s]) => Array.from({ length: 5 }, () => s.call('next', null, u, opt))))
    const nums = res.map((r) => r.number).sort((a, b) => a - b)
    expect(nums).toEqual(Array.from({ length: 15 }, (_, i) => i + 1))
    expect(new Set(res.map((r) => r.sequence)).size).toBe(15)
    const ev = sortEvents(await dbOf('owner').get(`egc/stores/${S}/events/${today()}`))
    expect(ev).toHaveLength(15)
  })

  it('跳號、指定叫號不擾亂連續計數器；重新叫號不新增待取餐', async () => {
    const s = createService(dbOf('staff1'), S)
    for (let i = 0; i < 51; i++) await s.call('next', null, 'staff1', opt)
    await s.call('specific', 53, 'staff1', opt)
    await s.call('specific', 55, 'staff1', opt)
    const back = await s.call('specific', 52, 'staff1', opt)
    expect(back.recall).toBe(false)
    expect((await s.call('next', null, 'staff1', opt)).number).toBe(54) // 跳過已叫的 52、53
    const again = await s.call('recall', 53, 'staff1', opt)
    expect(again.recall).toBe(true)
    const ps = (await dbOf('owner').get<Record<string, PendingPickup>>(`egc/stores/${S}/pickups/${today()}`))!
    expect(Object.keys(ps)).toHaveLength(55)
    expect(ps['c1_053'].recallCount).toBe(1)
    expect((await s.call('next', null, 'staff1', opt)).number).toBe(56)
  })

  it('連續快速叫 10 次：看板依序播報，不漏號、不重疊；重新整理不重播', async () => {
    const tv = dbOf('tv1', anon)
    const played: number[] = []
    let concurrent = 0, maxConcurrent = 0
    const mk = (id: string) => new QueueRunner({
      db: tv, svc: createService(tv, S), deviceId: id, uid: 'tv1', staleMs: () => 180000, wantPrimary: () => true,
      canPlay: () => ({ ok: true }), heartbeatMs: 500,
      announce: async (ev) => { concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent); played.push(ev.number); await sleep(60); concurrent--; return { ok: true } },
    })
    const r = mk('tv-a')
    r.start()
    await until(() => r.state().isPrimary)
    const s = createService(dbOf('staff1'), S)
    for (let i = 0; i < 10; i++) void s.call('next', null, 'staff1', opt)
    await until(() => played.length === 10)
    expect(played).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(maxConcurrent).toBe(1)
    await until(() => r.state().events.every((e) => e.status === 'completed'))
    const ev = r.state().events
    expect(ev.every((e) => e.receivedAt && e.startedAt && e.completedAt && e.playedBy === 'tv-a')).toBe(true)
    // 重新整理（同一台裝置重新啟動）：歷史事件不重播
    r.stop()
    const r2 = mk('tv-a')
    r2.start()
    await sleep(1500)
    expect(played).toHaveLength(10)
    const b = boardView(r2.state().events, await tv.get(`egc/stores/${S}/pickups/${today()}`), 1, true)
    expect(b.current).toBe(10)
    r2.stop()
  })

  it('兩台看板只有主要裝置發出聲音；主裝置離線後另一台接手', async () => {
    const heard: Record<string, number[]> = { a: [], b: [] }
    const mk = (id: 'a' | 'b', uid: string) => {
      const db = dbOf(uid, anon)
      return new QueueRunner({ db, svc: createService(db, S), deviceId: id, uid, staleMs: () => 180000, wantPrimary: () => true, canPlay: () => ({ ok: true }), heartbeatMs: 300,
        announce: async (ev) => { heard[id].push(ev.number); await sleep(20); return { ok: true } } })
    }
    const a = mk('a', 'tv1'); a.start()
    await until(() => a.state().isPrimary)
    const b = mk('b', 'tv2'); b.start()
    await sleep(800)
    expect(b.state().isPrimary).toBe(false)
    const s = createService(dbOf('staff1'), S)
    for (let i = 0; i < 3; i++) await s.call('next', null, 'staff1', opt)
    await until(() => heard.a.length === 3)
    await sleep(500)
    expect(heard.b).toEqual([])
    // a 離線：租約 20 秒後過期 → b 接手（這裡直接把心跳改舊來模擬）
    a.stop()
    await T.withSecurityRulesDisabled(async (c) => { await c.database().ref(`egc/stores/${S}/primary/heartbeatAt`).set(Date.now() - 60000) })
    await until(() => b.state().isPrimary, 5000)
    await s.call('next', null, 'staff1', opt)
    await until(() => heard.b.length === 1)
    expect(heard.b).toEqual([4])
    b.stop()
  })

  it('看板音訊被封鎖：不出聲但畫面照常更新，事件標為失敗讓遙控器提醒', async () => {
    const tv = dbOf('tv1', anon)
    const r = new QueueRunner({ db: tv, svc: createService(tv, S), deviceId: 'a', uid: 'tv1', staleMs: () => 180000, wantPrimary: () => true,
      canPlay: () => ({ ok: false, reason: 'audio-locked' }), announce: async () => { throw new Error('不應播放') }, heartbeatMs: 300 })
    r.start()
    await until(() => r.state().isPrimary)
    await createService(dbOf('staff1'), S).call('next', null, 'staff1', opt)
    await until(() => r.state().events[0]?.status === 'failed')
    expect(r.state().events[0].reason).toBe('audio-locked')
    expect(boardView(r.state().events, null, 1, true).current).toBe(1)
    r.stop()
  })

  it('斷線恢復後才送達的舊叫號不突然補播，標成過期', async () => {
    const s = createService(dbOf('staff1'), S)
    const old = await s.call('next', null, 'staff1', opt)
    // 模擬 5 分鐘前送出、看板當時離線
    await T.withSecurityRulesDisabled(async (c) => { await c.database().ref(`egc/stores/${S}/events/${old.date}/${old.eventKey}/createdAt`).set(Date.now() - 300000) })
    await s.call('next', null, 'staff1', opt)
    const tv = dbOf('tv1', anon)
    const played: number[] = []
    const r = new QueueRunner({ db: tv, svc: createService(tv, S), deviceId: 'a', uid: 'tv1', staleMs: () => 180000, wantPrimary: () => true,
      canPlay: () => ({ ok: true }), announce: async (e) => { played.push(e.number); return { ok: true } }, heartbeatMs: 300 })
    r.start()
    await until(() => played.length === 1)
    await sleep(500)
    expect(played).toEqual([2])
    expect(r.state().events.find((e) => e.number === 1)!.reason).toBe('expired')
    r.stop()
  })

  it('暫停播報時不播，恢復後依序播出；取消尚未播放的叫號', async () => {
    const s = createService(dbOf('staff1'), S)
    await s.pause(1)
    const tv = dbOf('tv1', anon)
    const played: number[] = []
    const r = new QueueRunner({ db: tv, svc: createService(tv, S), deviceId: 'a', uid: 'tv1', staleMs: () => 180000, wantPrimary: () => true,
      canPlay: () => ({ ok: true }), announce: async (e) => { played.push(e.number); return { ok: true } }, heartbeatMs: 300 })
    r.start()
    await until(() => r.state().isPrimary)
    const a = await s.call('next', null, 'staff1', opt)
    await s.call('next', null, 'staff1', opt)
    await sleep(800)
    expect(played).toEqual([])
    await s.cancel(a.date, a.eventKey)
    await s.resume(1)
    await until(() => played.length === 1)
    await sleep(400)
    expect(played).toEqual([2])
    r.stop()
  })

  it('每日重新開始：號碼從頭，歷史事件與待取餐全部保留', async () => {
    const s = createService(dbOf('owner'), S)
    for (let i = 0; i < 3; i++) await s.call('next', null, 'owner', opt)
    await s.restart(1)
    expect((await s.call('next', null, 'owner', opt)).number).toBe(1)
    const ev = sortEvents(await dbOf('owner').get<Record<string, CallEvent>>(`egc/stores/${S}/events/${today()}`))
    expect(ev.map((e) => `${e.cycle}:${e.number}`)).toEqual(['1:1', '1:2', '1:3', '2:1'])
    // 店員不能重置
    await expect(createService(dbOf('staff1'), S).restart(1)).rejects.toThrow()
  })
})

describe('安全規則', () => {
  const base = `egc/stores/${S}`
  it('未授權使用者與一般顧客不能叫號、不能讀內部資料，只能看公開看板', async () => {
    const guest = T.unauthenticatedContext().database()
    const stranger = T.authenticatedContext('stranger', anon).database()
    await assertFails(guest.ref(`${base}/counter`).once('value'))
    await assertFails(stranger.ref(`${base}/events`).once('value'))
    await assertFails(stranger.ref(`${base}/settings`).once('value'))
    await expect(createService(asDb(stranger), S).call('next', null, 'stranger', opt)).rejects.toThrow()
    await assertSucceeds(guest.ref(`egc/public/${S}`).once('value'))
    await assertFails(guest.ref(`egc/public/${S}`).set({ storeName: 'x', updatedAt: 1, open: true }))
    await assertFails(stranger.ref(`${base}/members/stranger`).set({ role: 'admin', name: 'x', addedAt: 1 }))
  })

  it('看板只能回報播放狀態，不能叫號、改號碼或改設定', async () => {
    const tv = T.authenticatedContext('tv1', anon).database()
    await expect(createService(asDb(tv), S).call('next', null, 'tv1', opt)).rejects.toThrow()
    const s = createService(dbOf('staff1'), S)
    const r = await s.call('next', null, 'staff1', opt)
    const p = `${base}/events/${r.date}/${r.eventKey}`
    await assertFails(tv.ref(`${p}/number`).set(99))
    await assertSucceeds(tv.ref(p).update({ status: 'playing', startedAt: Date.now() }))
    await assertSucceeds(tv.ref(p).update({ status: 'completed', completedAt: Date.now() }))
    await assertFails(tv.ref(p).update({ status: 'pending' }))
    await assertFails(tv.ref(`${base}/settings`).set({ storeName: 'x' }))
    await assertFails(tv.ref(p).remove())
  })

  it('店員不能改設定、不能新增成員；店主可以', async () => {
    const st = T.authenticatedContext('staff1', google).database()
    await assertFails(st.ref(`${base}/settings/storeName`).set('x'))
    await assertFails(st.ref(`${base}/members/evil`).set({ role: 'staff', name: 'x', addedAt: 1 }))
    const ow = T.authenticatedContext('owner', google).database()
    await assertSucceeds(ow.ref(`${base}/settings/storeName`).set('艾格森蛋餅'))
    await assertSucceeds(ow.ref(`${base}/members/new`).set({ role: 'staff', name: '新店員', addedAt: 1 }))
  })

  it('店主認領只能一次，匿名帳號不能認領', async () => {
    await T.withSecurityRulesDisabled(async (c) => { await c.database().ref('egc/stores/new-shop').remove() })
    await assertFails(T.authenticatedContext('a', anon).database().ref('egc/stores/new-shop/meta/owner').set('a'))
    await assertSucceeds(T.authenticatedContext('b', google).database().ref('egc/stores/new-shop/meta/owner').set('b'))
    await assertFails(T.authenticatedContext('c', google).database().ref('egc/stores/new-shop/meta/owner').set('c'))
  })

  it('配對碼：任何裝置可申請、不能覆蓋別人的、有效期限最多 10 分鐘；只有管理者能核准', async () => {
    const dev = T.authenticatedContext('newtv', anon).database()
    const other = T.authenticatedContext('othertv', anon).database()
    const now = Date.now()
    await assertSucceeds(dev.ref(`${base}/pairing/123456`).set({ uid: 'newtv', deviceName: '櫃台電視', createdAt: now, expiresAt: now + 600000 }))
    await assertFails(other.ref(`${base}/pairing/123456`).set({ uid: 'othertv', deviceName: 'x', createdAt: now, expiresAt: now + 600000 }))
    await assertFails(other.ref(`${base}/pairing/654321`).set({ uid: 'othertv', deviceName: 'x', createdAt: now, expiresAt: now + 3600000 }))
    await assertFails(other.ref(`${base}/pairing/12ab`).set({ uid: 'othertv', deviceName: 'x', createdAt: now, expiresAt: now + 60000 }))
    await assertFails(other.ref(`${base}/pairing`).once('value'))
    await assertFails(dev.ref(`${base}/members/newtv`).set({ role: 'display', name: '櫃台電視', addedAt: now }))
    await assertSucceeds(T.authenticatedContext('owner', google).database().ref(`${base}/members/newtv`).set({ role: 'display', name: '櫃台電視', addedAt: now }))
  })

  it('跨店資料隔離：別家店的管理者讀寫不到這家店', async () => {
    const x = T.authenticatedContext('x', google).database()
    await assertFails(x.ref(`${base}/counter`).once('value'))
    await assertFails(x.ref(`${base}/settings`).set({}))
    await expect(createService(asDb(x), S).call('next', null, 'x', opt)).rejects.toThrow()
    await assertSucceeds(x.ref(`egc/stores/other-shop/settings/storeName`).set('別家'))
    const own = T.authenticatedContext('owner', google).database()
    await assertFails(own.ref(`egc/stores/other-shop/settings`).once('value'))
  })

  it('整個資料庫不公開讀寫', async () => {
    const g = T.unauthenticatedContext().database()
    await assertFails(g.ref('/').once('value'))
    await assertFails(g.ref('/anything').set(1))
    await assertFails(T.authenticatedContext('u', google).database().ref('/').once('value'))
  })
})

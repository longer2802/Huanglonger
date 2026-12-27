import { beforeEach, describe, expect, it } from 'vitest'
import { addVisit, defaultFlag, deleteVisit, listVisits, toggleFavorite, visitedToday } from '../../src/lib/repo'
import { db, deleteSpace, openDB, useSpace } from '../../src/lib/db'

const base = { attractionId: 'Q1', attractionName: '測試景點', latitude: 25, longitude: 121, flagId: 'f', visitedAt: 1, localDate: '2026-01-01', timeZone: 'Asia/Taipei', visitType: 'manual' as const }

describe('本機資料與資料空間', () => {
  beforeEach(async () => {
    for (const s of ['guest', 'sim', 'u_test']) await deleteSpace(s)
    useSpace('guest')
  })
  it('第一次使用會自動建立預設旗幟', async () => {
    const f = await defaultFlag()
    expect(f.isDefault).toBe(true)
    expect((await defaultFlag()).id).toBe(f.id)
  })
  it('插旗、軟刪除、同日重複偵測', async () => {
    const v = await addVisit(base)
    expect(await visitedToday('Q1', '2026-01-01')).toBe(true)
    expect(await visitedToday('Q1', '2026-01-02')).toBe(false)
    await deleteVisit(v.id)
    expect(await listVisits()).toHaveLength(0)
    expect((await db().visits.get(v.id))?.deleted).toBe(true)
  })
  it('模擬模式資料在獨立空間，不會出現在正式紀錄', async () => {
    useSpace('sim')
    await addVisit(base)
    expect(await listVisits()).toHaveLength(1)
    useSpace('guest')
    expect(await listVisits()).toHaveLength(0)
  })
  it('訪客與模擬模式不排入雲端同步佇列；登入空間才會', async () => {
    await addVisit(base)
    expect(await db().outbox.count()).toBe(0)
    useSpace('sim')
    await addVisit(base)
    expect(await db().outbox.count()).toBe(0)
    useSpace('u_test')
    await addVisit(base)
    expect(await openDB('u_test').outbox.count()).toBe(1)
  })
  it('收藏切換', async () => {
    const f = { attractionId: 'Q9', title: 't', latitude: 0, longitude: 0 }
    expect(await toggleFavorite(f)).toBe(true)
    expect(await toggleFavorite(f)).toBe(false)
  })
})

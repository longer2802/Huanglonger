import { beforeEach, describe, expect, it } from 'vitest'
import { addPhoto, addVisit, defaultFlag, deleteVisit, listPhotos, listVisits } from '../../src/lib/repo'
import { db, deleteSpace, useSpace } from '../../src/lib/db'
import { applyImport, makeBackup, parseBackup, planImport } from '../../src/data/backup'
import { travelRepository, syncService } from '../../src/data'

const base = { attractionId: 'Q1', attractionName: '台北101', latitude: 25.03, longitude: 121.56, flagId: 'f', visitedAt: 1, localDate: '2026-01-01', timeZone: 'Asia/Taipei', visitType: 'manual' as const }
const img = { dataUrl: 'data:image/jpeg;base64,/9j/AAAA', width: 10, height: 10, bytes: 6 }

describe('本機備份匯出與還原', () => {
  beforeEach(async () => {
    for (const s of ['guest', 'sim']) await deleteSpace(s)
    useSpace('guest')
  })
  it('沒有 Firebase 設定時使用本機資料層，同步關閉', () => {
    expect(travelRepository.kind).toBe('local')
    expect(syncService.enabled).toBe(false)
  })
  it('匯出包含旅行紀錄、旗幟與照片，清空後可完整還原', async () => {
    await defaultFlag()
    const v = await addVisit(base)
    await addPhoto(v.id, img)
    const text = JSON.stringify(await makeBackup())
    await deleteSpace('guest')
    useSpace('guest')
    expect(await listVisits()).toHaveLength(0)
    const plan = await planImport(parseBackup(text))
    expect(plan.add.visits).toHaveLength(1)
    expect(await applyImport(plan)).toBe(1)
    expect((await listVisits())[0].attractionName).toBe('台北101')
    expect(await listPhotos(v.id)).toHaveLength(1)
    expect((await db().flags.toArray()).filter((f) => f.isDefault)).toHaveLength(1)
  })
  it('重複匯入同一份備份不會產生重複資料', async () => {
    await addVisit(base)
    const b = parseBackup(JSON.stringify(await makeBackup()))
    const plan = await planImport(b)
    expect(plan.add.visits).toHaveLength(0)
    expect(plan.unchanged).toBeGreaterThan(0)
  })
  it('不同 id 但同一天同一景點視為重複；不同天則新增', async () => {
    await addVisit(base)
    const b = parseBackup(JSON.stringify(await makeBackup()))
    b.visits = [{ ...b.visits[0], id: 'v_other' }, { ...b.visits[0], id: 'v_day2', localDate: '2026-02-01' }]
    const plan = await planImport(b)
    expect(plan.duplicates).toBe(1)
    expect(plan.add.visits.map((v) => v.id)).toEqual(['v_day2'])
  })
  it('較新的版本會覆蓋較舊的', async () => {
    const v = await addVisit(base)
    const b = parseBackup(JSON.stringify(await makeBackup()))
    b.visits[0] = { ...b.visits[0], note: '新筆記', updatedAt: v.updatedAt + 1000 }
    const plan = await planImport(b)
    expect(plan.updated).toBe(1)
    await applyImport(plan)
    expect((await listVisits())[0].note).toBe('新筆記')
  })
  it('拒絕非備份檔、過濾不合法資料與非圖片內容', () => {
    expect(() => parseBackup('not json')).toThrow('JSON')
    expect(() => parseBackup('{"app":"Other"}')).toThrow('TravelFlag')
    const b = parseBackup(JSON.stringify({ app: 'TravelFlag', visits: [{ ...base, id: 'ok' }, { ...base, id: 'bad', latitude: 999 }], photos: [{ id: 'p', visitId: 'ok', dataUrl: 'javascript:alert(1)' }] }))
    expect(b.visits.map((v) => v.id)).toEqual(['ok'])
    expect(b.photos).toHaveLength(0)
  })
  it('刪除紀錄會一併刪除照片', async () => {
    const v = await addVisit(base)
    await addPhoto(v.id, img)
    await deleteVisit(v.id)
    expect(await db().photos.count()).toBe(0)
  })
})

import { addPlace, deletePlace, listPlaces, placeToAttraction } from '../../src/lib/repo'
describe('自建地標', () => {
  beforeEach(async () => {
    await deleteSpace('guest')
    useSpace('guest')
  })
  it('建立、轉成景點、備份還原、刪除', async () => {
    const p = await addPlace({ name: '  阿嬤家的老榕樹 ', lat: 23.1, lon: 120.2, kind: 'nature', countryCode: 'TW', countryName: '臺灣', photo: img.dataUrl })
    expect(p.name).toBe('阿嬤家的老榕樹')
    const a = placeToAttraction(p)
    expect(a.id).toBe('custom:' + p.id)
    expect(a.custom?.countryCode).toBe('TW')
    expect(a.thumbnail).toBe(img.dataUrl)
    const text = JSON.stringify(await makeBackup())
    await deleteSpace('guest')
    useSpace('guest')
    const plan = await planImport(parseBackup(text))
    expect(plan.add.places).toHaveLength(1)
    await applyImport(plan)
    expect((await listPlaces())[0].name).toBe('阿嬤家的老榕樹')
    await deletePlace(p.id)
    expect(await listPlaces()).toHaveLength(0)
  })
  it('備份裡座標不合法或照片不是圖片的地標會被清掉', () => {
    const b = parseBackup(JSON.stringify({ app: 'TravelFlag', visits: [], places: [{ id: 'a', name: 'x', lat: 999, lon: 0 }, { id: 'b', name: 'y', lat: 1, lon: 1, photo: 'javascript:alert(1)' }] }))
    expect(b.places).toHaveLength(1)
    expect(b.places![0].photo).toBeUndefined()
  })
})

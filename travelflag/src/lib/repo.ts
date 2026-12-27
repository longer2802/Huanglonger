import { newFlag, type Flag, type FlagAsset } from '../flags/model'
import { db, space, type Coll } from './db'
import { SCHEMA_VERSION, type Attraction, type CustomPlace, type Favorite, type GuideHistory, type Visit, type VisitPhoto } from './types'
import { rid } from '../flags/model'

/**
 * 資料存取：一律先寫本機（IndexedDB），再把變更排入 outbox，登入且上線時同步到 Firestore。
 * 刪除採「軟刪除」（deleted=true），讓其他裝置也能同步到刪除。
 */
let onChange: (() => void) | null = null
export const setSyncKick = (f: () => void) => (onChange = f)

async function enqueue(coll: Coll, docId: string, op: 'put' | 'delete' = 'put') {
  // 模擬模式與訪客模式的資料不會上傳
  if (!space().startsWith('u_')) return
  await db().outbox.put({ key: `${coll}/${docId}`, coll, docId, op, at: Date.now(), tries: 0 })
  onChange?.()
}

// ── 旗幟 ──
export async function listFlags(): Promise<Flag[]> {
  const all = await db().flags.toArray()
  return all.filter((f) => !f.deleted).sort((a, b) => Number(!!b.isDefault) - Number(!!a.isDefault) || b.updatedAt - a.updatedAt)
}
export async function getFlag(id: string) {
  const f = await db().flags.get(id)
  return f && !f.deleted ? f : undefined
}
export async function saveFlag(f: Flag) {
  const v = { ...f, updatedAt: Date.now() }
  await db().flags.put(v)
  await enqueue('flags', v.id)
  return v
}
export async function setDefaultFlag(id: string) {
  const all = await db().flags.toArray()
  for (const f of all) {
    const want = f.id === id
    if (!!f.isDefault !== want) await saveFlag({ ...f, isDefault: want })
  }
}
export async function deleteFlag(id: string) {
  const f = await db().flags.get(id)
  if (!f) return
  await saveFlag({ ...f, deleted: true, isDefault: false })
}
export async function defaultFlag(): Promise<Flag> {
  const list = await listFlags()
  if (list.length) return list.find((f) => f.isDefault) ?? list[0]
  const f = { ...newFlag('我的第一面旗'), isDefault: true }
  return saveFlag(f)
}

// ── 自訂圖案 ──
export async function saveAsset(a: FlagAsset) {
  await db().flagAssets.put(a)
  if (!a.localOnly) await enqueue('flagAssets', a.id)
}
export async function assetMap(ids?: string[]): Promise<Record<string, string>> {
  const rows = ids ? await db().flagAssets.bulkGet(ids) : await db().flagAssets.toArray()
  const out: Record<string, string> = {}
  for (const r of rows) if (r && !r.deleted) out[r.id] = r.dataUrl
  return out
}

// ── 旅行紀錄 ──
export async function listVisits(): Promise<Visit[]> {
  const all = await db().visits.orderBy('visitedAt').reverse().toArray()
  return all.filter((v) => !v.deleted)
}
export async function getVisit(id: string) {
  const v = await db().visits.get(id)
  return v && !v.deleted ? v : undefined
}
export async function addVisit(v: Omit<Visit, 'id' | 'createdAt' | 'updatedAt' | 'schemaVersion'>): Promise<Visit> {
  const now = Date.now()
  const visit: Visit = { ...v, id: 'v_' + rid(), createdAt: now, updatedAt: now, schemaVersion: SCHEMA_VERSION }
  await db().visits.put(visit)
  await enqueue('visits', visit.id)
  return visit
}
export type VisitPatch = Partial<Pick<Visit, 'note' | 'mood' | 'flagId' | 'photoLocal' | 'rating' | 'visitedAt' | 'localDate'>>
export async function updateVisit(id: string, patch: VisitPatch) {
  const v = await db().visits.get(id)
  if (!v) return
  await db().visits.put({ ...v, ...patch, updatedAt: Date.now() })
  await enqueue('visits', id)
}
export async function deleteVisit(id: string) {
  const v = await db().visits.get(id)
  if (!v) return
  await db().visits.put({ ...v, deleted: true, updatedAt: Date.now() })
  await enqueue('visits', id)
  // 照片一併刪除（本機）
  const ps = await db().photos.where('visitId').equals(id).toArray()
  await db().photos.bulkDelete(ps.map((p) => p.id))
}

// ── 旅行照片（第一階段只存本機，不上傳雲端） ──
export async function listPhotos(visitId: string): Promise<VisitPhoto[]> {
  return (await db().photos.where('visitId').equals(visitId).toArray()).filter((p) => !p.deleted).sort((a, b) => a.createdAt - b.createdAt)
}
export async function allPhotos(): Promise<VisitPhoto[]> {
  return (await db().photos.orderBy('updatedAt').reverse().toArray()).filter((p) => !p.deleted)
}
export async function addPhoto(visitId: string, img: { dataUrl: string; width: number; height: number; bytes: number }): Promise<VisitPhoto> {
  const now = Date.now()
  const p: VisitPhoto = { id: 'p_' + rid(), visitId, ...img, createdAt: now, updatedAt: now, schemaVersion: SCHEMA_VERSION }
  await db().photos.put(p)
  await updateVisit(visitId, { photoLocal: true })
  return p
}
export async function deletePhoto(id: string) {
  const p = await db().photos.get(id)
  if (!p) return
  await db().photos.delete(id)
  const left = await listPhotos(p.visitId)
  if (!left.length) await updateVisit(p.visitId, { photoLocal: false })
}
/** 今天是否已在這個景點插過旗（避免重複） */
export async function visitedToday(attractionId: string, localDate: string) {
  const list = await db().visits.where('attractionId').equals(attractionId).toArray()
  return list.some((v) => !v.deleted && v.localDate === localDate)
}

// ── 收藏 ──
export async function listFavorites(): Promise<Favorite[]> {
  return (await db().favorites.toArray()).filter((f) => !f.deleted).sort((a, b) => b.updatedAt - a.updatedAt)
}
export async function toggleFavorite(f: Omit<Favorite, 'id' | 'createdAt' | 'updatedAt' | 'schemaVersion'>): Promise<boolean> {
  const id = 'fav_' + f.attractionId.replace(/[^A-Za-z0-9]/g, '_').slice(0, 56)
  const old = await db().favorites.get(id)
  const now = Date.now()
  const on = !old || !!old.deleted
  await db().favorites.put({ ...(old ?? { createdAt: now }), ...f, id, updatedAt: now, schemaVersion: SCHEMA_VERSION, deleted: !on })
  await enqueue('favorites', id)
  return on
}
export async function isFavorite(attractionId: string) {
  const id = 'fav_' + attractionId.replace(/[^A-Za-z0-9]/g, '_').slice(0, 56)
  const f = await db().favorites.get(id)
  return !!f && !f.deleted
}

// ── 導覽紀錄 ──
export async function addHistory(h: Omit<GuideHistory, 'id' | 'createdAt' | 'updatedAt' | 'schemaVersion' | 'listenedAt'>) {
  const now = Date.now()
  const id = 'h_' + rid()
  await db().guideHistory.put({ ...h, id, listenedAt: now, createdAt: now, updatedAt: now, schemaVersion: SCHEMA_VERSION })
  // 只保留最近 100 筆
  const n = await db().guideHistory.count()
  if (n > 100) await db().guideHistory.bulkDelete(await db().guideHistory.orderBy('listenedAt').limit(n - 100).primaryKeys())
  await enqueue('guideHistory', id)
}
export const listHistory = () => db().guideHistory.orderBy('listenedAt').reverse().limit(30).toArray()

/** 匯出全部本機資料（JSON） */
export async function exportAll() {
  const d = db()
  return {
    app: 'TravelFlag',
    exportedAt: new Date().toISOString(),
    schemaVersion: SCHEMA_VERSION,
    flags: await d.flags.toArray(),
    flagAssets: (await d.flagAssets.toArray()).map((a) => ({ ...a })),
    visits: await d.visits.toArray(),
    favorites: await d.favorites.toArray(),
    guideHistory: await d.guideHistory.toArray(),
    photos: await d.photos.toArray(),
    places: await d.places.toArray(),
  }
}

// ── 自建地標（本機） ──
export const PLACE_PREFIX = 'custom:'
export async function listPlaces(): Promise<CustomPlace[]> {
  return (await db().places.toArray()).filter((p) => !p.deleted).sort((a, b) => b.updatedAt - a.updatedAt)
}
export async function getPlace(id: string) {
  const p = await db().places.get(id)
  return p && !p.deleted ? p : undefined
}
export async function addPlace(p: Omit<CustomPlace, 'id' | 'createdAt' | 'updatedAt' | 'schemaVersion'>): Promise<CustomPlace> {
  const now = Date.now()
  const place: CustomPlace = { ...p, name: p.name.trim().slice(0, 80), note: p.note?.trim().slice(0, 1000) || undefined, id: 'pl_' + rid(), createdAt: now, updatedAt: now, schemaVersion: SCHEMA_VERSION }
  await db().places.put(place)
  return place
}
/** 刪除地標（軟刪除）；已插旗的紀錄保留 */
export async function deletePlace(id: string) {
  const p = await db().places.get(id)
  if (p) await db().places.put({ ...p, deleted: true, photo: undefined, updatedAt: Date.now() })
}
export function placeToAttraction(p: CustomPlace): Attraction {
  return {
    id: PLACE_PREFIX + p.id,
    title: p.name,
    titles: {},
    lat: p.lat,
    lon: p.lon,
    kinds: [p.kind],
    score: 0,
    sitelinkCount: 0,
    description: p.note,
    address: p.address,
    thumbnail: p.photo,
    radius: 150,
    source: { lang: 'custom', pageid: 0, url: '' },
    custom: { placeId: p.id, countryCode: p.countryCode, countryName: p.countryName, city: p.city },
  }
}

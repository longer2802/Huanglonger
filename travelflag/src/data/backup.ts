import { db } from '../lib/db'
import { exportAll } from '../lib/repo'
import { sanitizeDesign, type Flag, type FlagAsset } from '../flags/model'
import type { CustomPlace, Favorite, GuideHistory, Visit, VisitPhoto } from '../lib/types'
import { validLatLon } from '../lib/geo'

/**
 * 本機備份：完整 JSON 匯出／匯入（含旗幟、自訂圖案、旅行紀錄、照片、收藏、導覽紀錄）。
 * 匯入採「合併」：同一筆（相同 id）保留較新的版本；不同 id 但同一天同一景點視為重複，不再新增。
 */
export const BACKUP_FORMAT = 'travelflag-backup'
export const BACKUP_VERSION = 3

export interface Backup {
  app: 'TravelFlag'
  format?: string
  backupVersion?: number
  exportedAt: string
  schemaVersion: number
  flags: Flag[]
  flagAssets: FlagAsset[]
  visits: Visit[]
  favorites: Favorite[]
  guideHistory: GuideHistory[]
  photos?: VisitPhoto[]
  places?: CustomPlace[]
}

export async function makeBackup(): Promise<Backup> {
  const d = await exportAll()
  return { ...d, app: 'TravelFlag', format: BACKUP_FORMAT, backupVersion: BACKUP_VERSION }
}

export const backupFileName = (d = new Date()) => `travelflag-backup-${d.toISOString().slice(0, 10)}.json`

const arr = (x: unknown) => (Array.isArray(x) ? x : [])
const isStr = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length < 200
const isImg = (x: unknown) => typeof x === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(x)

/** 驗證並清理備份檔內容；格式錯誤時丟出中文錯誤訊息 */
export function parseBackup(text: string): Backup {
  let raw: Record<string, unknown>
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('這不是有效的 JSON 檔案')
  }
  if (!raw || raw.app !== 'TravelFlag' || !Array.isArray(raw.visits)) throw new Error('這不是 TravelFlag 的備份檔')
  const visits = arr(raw.visits).filter(
    (v): v is Visit => !!v && isStr(v.id) && isStr(v.attractionName ?? 'x') && typeof v.visitedAt === 'number' && validLatLon(v.latitude, v.longitude) && isStr(v.localDate),
  )
  const flags = arr(raw.flags)
    .filter((f): f is Flag => !!f && isStr(f.id) && !!f.design)
    .map((f) => ({ ...f, design: sanitizeDesign(f.design) }))
  const flagAssets = arr(raw.flagAssets).filter((a): a is FlagAsset => !!a && isStr(a.id) && isImg(a.dataUrl))
  const photos = arr(raw.photos).filter((p): p is VisitPhoto => !!p && isStr(p.id) && isStr(p.visitId) && isImg(p.dataUrl))
  const places = arr(raw.places)
    .filter((p): p is CustomPlace => !!p && isStr(p.id) && typeof p.name === 'string' && validLatLon(p.lat, p.lon))
    .map((p) => ({ ...p, name: p.name.slice(0, 80), address: typeof p.address === 'string' ? p.address.slice(0, 300) : undefined, photo: isImg(p.photo) ? p.photo : undefined }))
  const favorites = arr(raw.favorites).filter((f): f is Favorite => !!f && isStr(f.id) && isStr(f.attractionId))
  const guideHistory = arr(raw.guideHistory).filter((h): h is GuideHistory => !!h && isStr(h.id))
  return {
    app: 'TravelFlag',
    format: BACKUP_FORMAT,
    backupVersion: Number(raw.backupVersion) || 1,
    exportedAt: String(raw.exportedAt ?? ''),
    schemaVersion: Number(raw.schemaVersion) || 1,
    flags,
    flagAssets,
    visits,
    favorites,
    guideHistory,
    photos,
    places,
  }
}

export interface ImportPlan {
  add: { visits: Visit[]; flags: Flag[]; flagAssets: FlagAsset[]; photos: VisitPhoto[]; favorites: Favorite[]; guideHistory: GuideHistory[]; places: CustomPlace[] }
  updated: number
  duplicates: number
  unchanged: number
}

type Row = { id: string; updatedAt?: number }
async function splitRows<T extends Row>(incoming: T[], getExisting: (ids: string[]) => Promise<(T | undefined)[]>) {
  const existing = await getExisting(incoming.map((r) => r.id))
  const add: T[] = []
  let updated = 0
  let unchanged = 0
  incoming.forEach((r, i) => {
    const e = existing[i]
    if (!e) add.push(r)
    else if ((r.updatedAt ?? 0) > (e.updatedAt ?? 0)) {
      add.push(r)
      updated++
    } else unchanged++
  })
  return { add, updated, unchanged }
}

/** 比對備份與目前資料，算出要新增／更新／略過哪些（不寫入） */
export async function planImport(b: Backup): Promise<ImportPlan> {
  const d = db()
  const v = await splitRows(b.visits, (ids) => d.visits.bulkGet(ids))
  // 不同 id、但同一天同一景點的有效紀錄＝重複
  const live = (await d.visits.toArray()).filter((x) => !x.deleted)
  const seen = new Set(live.map((x) => `${x.attractionId}|${x.localDate}`))
  const liveIds = new Set(live.map((x) => x.id))
  let duplicates = 0
  const visits: Visit[] = []
  for (const x of v.add) {
    const key = `${x.attractionId}|${x.localDate}`
    if (!liveIds.has(x.id) && !x.deleted && seen.has(key)) {
      duplicates++
      continue
    }
    seen.add(key)
    visits.push(x)
  }
  const dupIds = new Set(v.add.filter((x) => !visits.includes(x)).map((x) => x.id))
  const f = await splitRows(b.flags, (ids) => d.flags.bulkGet(ids))
  const a = await splitRows(b.flagAssets, (ids) => d.flagAssets.bulkGet(ids))
  const p = await splitRows(
    (b.photos ?? []).filter((x) => !dupIds.has(x.visitId)),
    (ids) => d.photos.bulkGet(ids),
  )
  const fav = await splitRows(b.favorites, (ids) => d.favorites.bulkGet(ids))
  const pl = await splitRows(b.places ?? [], (ids) => d.places.bulkGet(ids))
  const h = await splitRows(b.guideHistory as (GuideHistory & Row)[], (ids) => d.guideHistory.bulkGet(ids))
  return {
    add: { visits, flags: f.add, flagAssets: a.add, photos: p.add, favorites: fav.add, guideHistory: h.add, places: pl.add },
    updated: v.updated + f.updated + a.updated + p.updated + fav.updated + pl.updated,
    duplicates,
    unchanged: v.unchanged + f.unchanged + a.unchanged + p.unchanged + fav.unchanged + h.unchanged + pl.unchanged,
  }
}

/** 寫入匯入計畫（單一交易；失敗時全部不寫入） */
export async function applyImport(plan: ImportPlan) {
  const d = db()
  await d.transaction('rw', [d.visits, d.flags, d.flagAssets, d.photos, d.favorites, d.guideHistory, d.places], async () => {
    await d.flags.bulkPut(plan.add.flags)
    await d.flagAssets.bulkPut(plan.add.flagAssets)
    await d.visits.bulkPut(plan.add.visits)
    await d.photos.bulkPut(plan.add.photos)
    await d.favorites.bulkPut(plan.add.favorites)
    await d.guideHistory.bulkPut(plan.add.guideHistory)
    await d.places.bulkPut(plan.add.places)
  })
  // 確保只有一面預設旗
  const defs = (await d.flags.toArray()).filter((x) => x.isDefault && !x.deleted).sort((a, b) => b.updatedAt - a.updatedAt)
  for (const x of defs.slice(1)) await d.flags.put({ ...x, isDefault: false })
  return plan.add.visits.filter((x) => !x.deleted).length
}

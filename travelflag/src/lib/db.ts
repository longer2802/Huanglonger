import Dexie, { type EntityTable } from 'dexie'
import type { Flag, FlagAsset } from '../flags/model'
import type { CustomPlace, Favorite, GuideHistory, Visit, VisitPhoto } from './types'

export type Coll = 'flags' | 'flagAssets' | 'visits' | 'favorites' | 'guideHistory'

export interface OutboxItem {
  key: string // `${coll}/${id}`
  coll: Coll
  docId: string
  op: 'put' | 'delete'
  at: number
  tries: number
  error?: string
}

export interface CacheEntry {
  key: string
  value: unknown
  at: number
}

export interface KV {
  key: string
  value: unknown
}

export class TravelDB extends Dexie {
  flags!: EntityTable<Flag, 'id'>
  flagAssets!: EntityTable<FlagAsset, 'id'>
  visits!: EntityTable<Visit, 'id'>
  favorites!: EntityTable<Favorite, 'id'>
  guideHistory!: EntityTable<GuideHistory, 'id'>
  photos!: EntityTable<VisitPhoto, 'id'>
  places!: EntityTable<CustomPlace, 'id'>
  outbox!: EntityTable<OutboxItem, 'key'>
  cache!: EntityTable<CacheEntry, 'key'>
  kv!: EntityTable<KV, 'key'>

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      flags: 'id, updatedAt',
      flagAssets: 'id, updatedAt',
      visits: 'id, attractionId, visitedAt, updatedAt, countryCode',
      favorites: 'id, attractionId, updatedAt',
      guideHistory: 'id, listenedAt',
      outbox: 'key, at',
      cache: 'key, at',
      kv: 'key',
    })
    // v2：旅行照片（本機）
    this.version(2).stores({ photos: 'id, visitId, updatedAt' })
    // v3：自建地標（本機）
    this.version(3).stores({ places: 'id, updatedAt' })
  }
}

/**
 * 每個「資料空間」一個資料庫：
 * - guest：未登入（本機）
 * - u_<uid>：登入帳號的本機副本
 * - sim：開發者模擬模式，獨立，不會污染正式紀錄
 */
const dbs = new Map<string, TravelDB>()
export function openDB(space: string): TravelDB {
  let d = dbs.get(space)
  if (!d) {
    d = new TravelDB(`travelflag-${space}`)
    dbs.set(space, d)
  }
  return d
}

/** 公開資料快取（景點、文章），所有空間共用，不含私人資料 */
export const publicCache = new TravelDB('travelflag-public')

let current = openDB('guest')
let currentSpace = 'guest'
const listeners = new Set<() => void>()
export const db = () => current
export const space = () => currentSpace
export function useSpace(s: string) {
  if (s === currentSpace) return
  currentSpace = s
  current = openDB(s)
  listeners.forEach((f) => f())
}
export function onSpaceChange(f: () => void) {
  listeners.add(f)
  return () => listeners.delete(f)
}

export async function deleteSpace(s: string) {
  const d = openDB(s)
  await d.delete()
  dbs.delete(s)
  if (s === currentSpace) {
    current = openDB(s)
  }
}

export async function getKV<T>(key: string, d = current): Promise<T | undefined> {
  return (await d.kv.get(key))?.value as T | undefined
}
export async function setKV<T>(key: string, value: T, d = current) {
  await d.kv.put({ key, value })
}

/** 公開快取：讀取（maxAge 毫秒內） */
export async function cacheGet<T>(key: string, maxAge: number): Promise<T | undefined> {
  try {
    const e = await publicCache.cache.get(key)
    if (e && Date.now() - e.at < maxAge) return e.value as T
  } catch {
    /* IndexedDB 不可用（無痕模式）時略過 */
  }
  return undefined
}
export async function cachePut(key: string, value: unknown) {
  try {
    await publicCache.cache.put({ key, value, at: Date.now() })
    // 控制大小：超過 800 筆刪掉最舊的
    const n = await publicCache.cache.count()
    if (n > 800) {
      const old = await publicCache.cache.orderBy('at').limit(n - 700).primaryKeys()
      await publicCache.cache.bulkDelete(old)
    }
  } catch {
    /* 略過 */
  }
}

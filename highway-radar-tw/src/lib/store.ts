'use client'
/**
 * 個人資料只存在這台裝置的 IndexedDB（不上傳）：常用地點、常用行程、查詢紀錄、最近一次分析結果。
 * 不儲存 GPS 軌跡。
 */
import { openDB, type IDBPDatabase } from 'idb'
import type { PlanResult } from './types'

export interface NamedPlace {
  name: string
  lat: number
  lon: number
}
export interface SavedTrip {
  id: string
  title: string
  origin: NamedPlace
  dest: NamedPlace
  createdAt: number
}
export interface HistoryItem {
  id: string
  origin: NamedPlace
  dest: NamedPlace
  at: number
}

let dbp: Promise<IDBPDatabase> | undefined
const db = () =>
  (dbp ??= openDB('highway-radar', 1, {
    upgrade(d) {
      d.createObjectStore('trips', { keyPath: 'id' })
      d.createObjectStore('history', { keyPath: 'id' })
      d.createObjectStore('kv')
    },
  }))

export const listTrips = async () => ((await (await db()).getAll('trips')) as SavedTrip[]).sort((a, b) => b.createdAt - a.createdAt)
export const saveTrip = async (t: SavedTrip) => void (await (await db()).put('trips', t))
export const deleteTrip = async (id: string) => void (await (await db()).delete('trips', id))

export async function addHistory(origin: NamedPlace, dest: NamedPlace) {
  const d = await db()
  const id = `${origin.name}→${dest.name}`
  await d.put('history', { id, origin, dest, at: Date.now() } satisfies HistoryItem)
  const all = (await d.getAll('history')) as HistoryItem[]
  for (const h of all.sort((a, b) => b.at - a.at).slice(20)) await d.delete('history', h.id)
}
export const listHistory = async () => ((await (await db()).getAll('history')) as HistoryItem[]).sort((a, b) => b.at - a.at)

export const getKV = async <T,>(k: string) => (await (await db()).get('kv', k)) as T | undefined
export const setKV = async (k: string, v: unknown) => void (await (await db()).put('kv', v, k))

export const savePlan = (p: PlanResult & { originName: string; destName: string }) => setKV('lastPlan', p)
export const loadPlan = () => getKV<PlanResult & { originName: string; destName: string }>('lastPlan')

/** 清除所有個人資料（常用地點、行程、紀錄、最近分析） */
export async function clearAll() {
  const d = await db()
  await Promise.all(['trips', 'history', 'kv'].map((s) => d.clear(s)))
}

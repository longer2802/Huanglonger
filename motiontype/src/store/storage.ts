import { createStore, del, get, keys, set, delMany, getMany } from 'idb-keyval'
import type { Project } from '../engine/types'

/** 所有作品只存在這台裝置的 IndexedDB，不會上傳 */
const db = typeof indexedDB !== 'undefined' ? createStore('motiontype', 'kv') : undefined

export interface WorkMeta {
  id: string
  name: string
  updatedAt: number
  createdAt: number
  favorite?: boolean
  templateId?: string
  width: number
  height: number
}

const INDEX = 'meta:index'

export async function listWorks(): Promise<WorkMeta[]> {
  const list = ((await get<WorkMeta[]>(INDEX, db)) ?? []).slice()
  return list.sort((a, b) => b.updatedAt - a.updatedAt)
}

let queue: Promise<unknown> = Promise.resolve()
/** 寫入索引要排隊，避免同時存兩個作品時互相覆蓋 */
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const p = queue.then(fn, fn)
  queue = p.catch(() => undefined)
  return p
}

export function metaOf(p: Project): WorkMeta {
  return { id: p.id, name: p.name, updatedAt: p.updatedAt, createdAt: p.createdAt, favorite: p.favorite, templateId: p.templateId, width: p.width, height: p.height }
}

export function saveProject(p: Project, thumb?: string) {
  return serial(async () => {
    await set(`p:${p.id}`, p, db)
    if (thumb) await set(`t:${p.id}`, thumb, db)
    const list = (await get<WorkMeta[]>(INDEX, db)) ?? []
    const i = list.findIndex((x) => x.id === p.id)
    if (i >= 0) list[i] = metaOf(p)
    else list.push(metaOf(p))
    await set(INDEX, list, db)
  })
}

export const loadProject = (id: string) => get<Project>(`p:${id}`, db)
export const loadThumb = (id: string) => get<string>(`t:${id}`, db)
export async function loadThumbs(ids: string[]) {
  const vals = await getMany<string | undefined>(ids.map((i) => `t:${i}`), db)
  return new Map(ids.map((id, i) => [id, vals[i]]))
}

export function deleteProject(id: string) {
  return serial(async () => {
    await delMany([`p:${id}`, `t:${id}`], db)
    const list = ((await get<WorkMeta[]>(INDEX, db)) ?? []).filter((x) => x.id !== id)
    await set(INDEX, list, db)
  })
}

// 素材（圖片、Logo、影片、字型）
export const saveAsset = (id: string, blob: Blob) => set(`asset:${id}`, blob, db)
export const loadAsset = (id: string) => get<Blob>(`asset:${id}`, db)
export const deleteAsset = (id: string) => del(`asset:${id}`, db)

// 偏好設定
export const getPref = <T,>(k: string) => get<T>(`pref:${k}`, db)
export const setPref = <T,>(k: string, v: T) => set(`pref:${k}`, v, db)

/** 備份：全部作品＋素材 → 一個 JSON（素材轉 base64） */
export async function exportBackup(): Promise<Blob> {
  const all = (await keys(db)) as string[]
  const out: Record<string, unknown> = {}
  for (const k of all) {
    const v = await get(k, db)
    if (v instanceof Blob) out[k] = { __blob: true, type: v.type, data: await blobToBase64(v) }
    else if (v instanceof ArrayBuffer) out[k] = { __buf: true, data: await blobToBase64(new Blob([v])) }
    else out[k] = v
  }
  return new Blob([JSON.stringify({ app: 'motiontype', version: 1, exportedAt: new Date().toISOString(), data: out })], { type: 'application/json' })
}

export async function importBackup(file: Blob): Promise<number> {
  const json = JSON.parse(await file.text())
  if (json?.app !== 'motiontype' || typeof json.data !== 'object') throw new Error('這不是字動聲的備份檔')
  const data = json.data as Record<string, any>
  const existing = (await get<WorkMeta[]>(INDEX, db)) ?? []
  let count = 0
  for (const [k, v] of Object.entries(data)) {
    if (k === INDEX) continue
    if (v && v.__blob) await set(k, base64ToBlob(v.data, v.type), db)
    else if (v && v.__buf) await set(k, await base64ToBlob(v.data, '').arrayBuffer(), db)
    else await set(k, v, db)
    if (k.startsWith('p:')) count++
  }
  const merged = new Map(existing.map((m) => [m.id, m]))
  for (const m of (data[INDEX] as WorkMeta[]) ?? []) merged.set(m.id, m)
  await set(INDEX, [...merged.values()], db)
  return count
}

/** 清除快取（不刪作品）：縮圖會在下次開啟時重建 */
export async function clearCache() {
  const all = ((await keys(db)) as string[]).filter((k) => k.startsWith('t:'))
  await delMany(all, db)
  if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k)
}

export async function storageEstimate() {
  try {
    const e = await navigator.storage?.estimate?.()
    return e ? { usage: e.usage ?? 0, quota: e.quota ?? 0 } : null
  } catch {
    return null
  }
}

export async function requestPersist() {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}

function blobToBase64(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result).split(',')[1] ?? '')
    r.onerror = () => rej(r.error)
    r.readAsDataURL(b)
  })
}
function base64ToBlob(s: string, type: string) {
  const bin = atob(s)
  const u = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
  return new Blob([u], { type })
}

/** 使用者上傳過的字型（啟動時重新註冊） */
export async function listFontAssets(): Promise<{ name: string; blob: Blob }[]> {
  const all = ((await keys(db)) as string[]).filter((k) => k.startsWith('asset:font:'))
  const blobs = await getMany<Blob>(all, db)
  return all.flatMap((k, i) => (blobs[i] ? [{ name: k.slice(11), blob: blobs[i] as Blob }] : []))
}

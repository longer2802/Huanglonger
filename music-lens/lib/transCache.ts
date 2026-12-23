// 翻譯結果只存在使用者手機（獨立的 IndexedDB 資料庫，不動到收藏資料庫的結構，也不存到伺服器）
import Dexie, { type Table } from 'dexie'
import { songId } from './db'

interface Entry {
  key: string // 歌曲（歌名＋歌手）＋語言
  map: Record<string, string> // 原文 → 中文（'' 表示這句翻不好，不顯示）
  updatedAt: number
}
class TransDB extends Dexie {
  entries!: Table<Entry, string>
  constructor() {
    super('music-lens-translations')
    this.version(1).stores({ entries: 'key, updatedAt' })
  }
}
let db: TransDB | null = null
const get = () => (db ??= new TransDB())
const MAX_SONGS = 300

export const transKey = (title: string, artist: string, lang: string) => `${songId(title, artist)}|${lang}|zh-TW`

export async function loadTrans(key: string): Promise<Record<string, string>> {
  try {
    return (await get().entries.get(key))?.map ?? {}
  } catch {
    return {}
  }
}

export async function saveTrans(key: string, add: Record<string, string>): Promise<void> {
  try {
    const d = get()
    await d.transaction('rw', d.entries, async () => {
      const prev = await d.entries.get(key)
      await d.entries.put({ key, map: { ...prev?.map, ...add }, updatedAt: Date.now() })
    })
    const n = await d.entries.count()
    if (n > MAX_SONGS) {
      const old = await d.entries.orderBy('updatedAt').limit(n - MAX_SONGS).primaryKeys()
      await d.entries.bulkDelete(old)
    }
  } catch {
    /* 無痕模式等無法寫入時，只是下次要重翻 */
  }
}

export async function dropTrans(key?: string): Promise<void> {
  try {
    if (key) await get().entries.delete(key)
    else await get().entries.clear()
  } catch {
    /* ignore */
  }
}

// 本機資料庫（IndexedDB / Dexie）：收藏、最近辨識、個人時間校正、已授權的歌詞快取
import Dexie, { type Table } from 'dexie'
import type { LyricLine } from './lrc'

export type LyricsLicense = 'demo' | 'imported' | 'lrclib' | 'none'

export interface Song {
  id: string
  title: string
  artist: string
  album?: string
  durationSec?: number
  lang?: string
  link?: string
  mbid?: string
  releaseMbid?: string
  source: 'recognition' | 'search' | 'demo' | 'import'
  recognizedAt?: string
  createdAt: number
  updatedAt: number
  favorite: boolean
  /** 個人時間校正（秒）：正數 = 歌詞延後 */
  offsetSec: number
  /** 只有授權允許時才保存歌詞（示範歌曲、使用者自行匯入）；LRCLIB 歌詞不快取 */
  lyrics?: LyricLine[]
  lyricsLicense?: LyricsLicense
  hasWordTiming?: boolean
}

class MusicLensDB extends Dexie {
  songs!: Table<Song, string>
  constructor() {
    super('music-lens')
    this.version(1).stores({ songs: 'id, updatedAt, favorite, title, artist' })
  }
}

let db: MusicLensDB | null = null
export function getDB(): MusicLensDB {
  if (!db) db = new MusicLensDB()
  return db
}

export const songId = (title: string, artist: string) =>
  'song-' +
  (title + '|' + artist)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .split('')
    .reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7)
    .toString(36)

export async function upsertSong(s: Partial<Song> & Pick<Song, 'title' | 'artist' | 'source'>): Promise<Song> {
  const d = getDB()
  const id = s.id ?? songId(s.title, s.artist)
  const prev = await d.songs.get(id)
  const now = Date.now()
  const next: Song = {
    favorite: false,
    offsetSec: 0,
    createdAt: now,
    ...prev,
    ...Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)),
    id,
    updatedAt: now,
  } as Song
  if (next.lyricsLicense === 'lrclib') delete next.lyrics // 未確認授權的歌詞不保存
  await d.songs.put(next)
  return next
}

export async function exportAll(): Promise<string> {
  const songs = await getDB().songs.toArray()
  return JSON.stringify({ app: 'music-lens', exportedAt: new Date().toISOString(), songs }, null, 2)
}

// 把各種來源（辨識、搜尋、匯入、示範、收藏）轉成播放器要用的資料
import { DEMO_ARTIST, DEMO_DURATION, DEMO_LRC, DEMO_TITLE } from './demo'
import { type LyricsLicense, type Song, songId } from './db'
import { type LyricLine, parseLrc, parsePlain } from './lrc'
import { type LrcRecord, pickBest } from './match'
import type { RecognitionResult } from './recognition'
import { lrclibGet, lrclibSearch } from './services'
import { type ClockState } from './sync'

export interface Current {
  song: Song
  lines: LyricLine[]
  synced: boolean
  license: LyricsLicense
  sourceLabel: string
  hasWordTiming: boolean
  startClock?: ClockState
  message?: string
  /** 從 Shazam 捷徑回來時的對準結果，顯示在播放器上方 */
  syncInfo?: SyncInfo
}

export interface SyncInfo {
  kind: 'matched' | 'nomatch' | 'nosnippet'
  resync?: boolean
  heard?: string // 捷徑傳回的歌名歌手
  snippet?: string
  lineIndex?: number
  lineTime?: number
  /** 捷徑的標題／藝人／歌詞片段是打字的，不是從變數選 */
  badShortcut?: boolean
}

// favorite / offsetSec 不預設，存檔時才會保留使用者之前的收藏與校正
const baseSong = (p: Partial<Song> & Pick<Song, 'title' | 'artist' | 'source'>): Song => ({
  id: songId(p.title, p.artist),
  createdAt: Date.now(),
  updatedAt: Date.now(),
  ...p,
}) as Song

export function fromLyricsText(text: string, song: Song, license: LyricsLicense, sourceLabel: string): Current {
  const parsed = parseLrc(text)
  if (parsed.lines.length) return { song, lines: parsed.lines, synced: true, license, sourceLabel, hasWordTiming: parsed.hasWordTiming }
  return { song, lines: parsePlain(text), synced: false, license, sourceLabel, hasWordTiming: false }
}

export function fromRecord(rec: LrcRecord, extra: Partial<Song> = {}): Current {
  const song = baseSong({ title: rec.trackName, artist: rec.artistName, album: rec.albumName ?? undefined, durationSec: rec.duration ?? undefined, source: 'search', ...extra })
  if (rec.instrumental) return { song, lines: [], synced: false, license: 'lrclib', sourceLabel: 'LRCLIB', hasWordTiming: false, message: '這是純音樂，沒有歌詞。' }
  if (rec.syncedLyrics) return fromLyricsText(rec.syncedLyrics, song, 'lrclib', 'LRCLIB 社群歌詞')
  if (rec.plainLyrics) return { song, lines: parsePlain(rec.plainLyrics), synced: false, license: 'lrclib', sourceLabel: 'LRCLIB 社群歌詞（無時間軸）', hasWordTiming: false }
  return { song, lines: [], synced: false, license: 'none', sourceLabel: '', hasWordTiming: false, message: '找不到這首歌的歌詞。' }
}

export async function fromRecognition(r: RecognitionResult): Promise<Current> {
  const extra: Partial<Song> = { source: 'recognition', recognizedAt: r.recognizedAt, link: r.link }
  let rec: LrcRecord | null = null
  try {
    rec = await lrclibGet({ title: r.title, artist: r.artist, album: r.album, duration: r.durationSec })
    if (!rec || (!rec.syncedLyrics && !rec.plainLyrics && !rec.instrumental)) {
      const list = await lrclibSearch({ title: r.title, artist: r.artist })
      rec = pickBest(list, { title: r.title, artist: r.artist, album: r.album, duration: r.durationSec }) ?? rec
    }
  } catch {
    rec = null
  }
  if (rec) {
    const c = fromRecord(rec, { ...extra, title: r.title, artist: r.artist, album: r.album ?? rec.albumName ?? undefined, durationSec: rec.duration ?? r.durationSec })
    return c
  }
  const song = baseSong({ title: r.title, artist: r.artist, album: r.album, durationSec: r.durationSec, ...extra, source: 'recognition' })
  return { song, lines: [], synced: false, license: 'none', sourceLabel: '', hasWordTiming: false, message: '已辨識歌曲，但找不到可用的歌詞。你可以匯入自己的 LRC 檔。' }
}

export function demo(): Current {
  const song = baseSong({ title: DEMO_TITLE, artist: DEMO_ARTIST, durationSec: DEMO_DURATION, source: 'demo', lang: 'en' })
  return fromLyricsText(DEMO_LRC, song, 'demo', '本 App 原創示範歌詞')
}

export function fromImport(text: string, fallbackTitle: string): Current {
  const parsed = parseLrc(text)
  const title = parsed.meta.title || fallbackTitle.replace(/\.(lrc|txt)$/i, '') || '匯入的歌詞'
  const artist = parsed.meta.artist || '未知歌手'
  const song = baseSong({ title, artist, album: parsed.meta.album, durationSec: parsed.meta.length || undefined, source: 'import' })
  return fromLyricsText(text, song, 'imported', '你匯入的歌詞')
}

/** 從收藏開啟：已保存歌詞（示範／匯入）直接用；LRCLIB 歌詞重新即時取得 */
export async function fromSaved(s: Song): Promise<Current> {
  if (s.lyrics?.length) {
    const synced = s.lyrics.some((l) => Number.isFinite(l.time))
    return { song: s, lines: s.lyrics, synced, license: s.lyricsLicense ?? 'imported', sourceLabel: s.lyricsLicense === 'demo' ? '本 App 原創示範歌詞' : '你匯入的歌詞', hasWordTiming: !!s.hasWordTiming }
  }
  if (s.source === 'demo') return { ...demo(), song: s }
  try {
    const rec = await lrclibGet({ title: s.title, artist: s.artist, album: s.album, duration: s.durationSec })
    if (rec) {
      const c = fromRecord(rec)
      return { ...c, song: s }
    }
  } catch {
    /* 離線或服務不可用 */
  }
  return { song: s, lines: [], synced: false, license: 'none', sourceLabel: '', hasWordTiming: false, message: '目前無法取得歌詞（可能離線）。收藏只保存歌曲資訊，線上歌詞不會存在手機裡。' }
}

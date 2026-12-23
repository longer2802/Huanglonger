// 外部免費服務：LRCLIB（歌詞）、MusicBrainz（歌曲資訊）、Cover Art Archive（封面）
import type { LrcRecord } from './match'

export const APP_CLIENT = 'MusicLens/0.1 (https://github.com/longer2802/Huanglonger)'
export const LRCLIB_ENABLED = process.env.NEXT_PUBLIC_ENABLE_LRCLIB !== 'false'

async function getJson<T>(url: string, headers: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const r = await fetch(url, { headers, signal })
  if (r.status === 404) throw Object.assign(new Error('not_found'), { status: 404 })
  if (r.status === 429 || r.status === 503) throw Object.assign(new Error('rate_limited'), { status: r.status })
  if (!r.ok) throw Object.assign(new Error('http_' + r.status), { status: r.status })
  return (await r.json()) as T
}

// LRCLIB 要求識別用戶端；瀏覽器不能改 User-Agent，官方允許改用 Lrclib-Client 標頭
const lrcHeaders = { 'Lrclib-Client': APP_CLIENT }

export async function lrclibSearch(q: { title: string; artist?: string; free?: string }, signal?: AbortSignal): Promise<LrcRecord[]> {
  if (!LRCLIB_ENABLED) return []
  const p = new URLSearchParams()
  if (q.free) p.set('q', q.free)
  else {
    p.set('track_name', q.title)
    if (q.artist) p.set('artist_name', q.artist)
  }
  return getJson<LrcRecord[]>('https://lrclib.net/api/search?' + p, lrcHeaders, signal)
}

export async function lrclibGet(q: { title: string; artist: string; album?: string; duration?: number }, signal?: AbortSignal): Promise<LrcRecord | null> {
  if (!LRCLIB_ENABLED) return null
  const p = new URLSearchParams({ track_name: q.title, artist_name: q.artist })
  if (q.album) p.set('album_name', q.album)
  if (q.duration) p.set('duration', String(Math.round(q.duration)))
  try {
    return await getJson<LrcRecord>('https://lrclib.net/api/get?' + p, lrcHeaders, signal)
  } catch (e) {
    if ((e as { status?: number }).status === 404) return null
    throw e
  }
}

// MusicBrainz：每個 IP 平均每秒 1 次；本 App 在瀏覽器端排隊，確保間隔 ≥ 1.1 秒
let mbLast = 0
async function mbThrottle() {
  const wait = mbLast + 1100 - Date.now()
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  mbLast = Date.now()
}

export interface MbRecording {
  id: string
  title: string
  length?: number
  'artist-credit'?: { name: string }[]
  releases?: { id: string; title: string; date?: string }[]
}

export async function mbSearchRecording(title: string, artist?: string, signal?: AbortSignal): Promise<MbRecording[]> {
  await mbThrottle()
  const esc = (s: string) => s.replace(/(["\\])/g, '\\$1')
  const query = `recording:"${esc(title)}"` + (artist ? ` AND artist:"${esc(artist)}"` : '')
  const url = 'https://musicbrainz.org/ws/2/recording?' + new URLSearchParams({ query, fmt: 'json', limit: '5' })
  const d = await getJson<{ recordings?: MbRecording[] }>(url, { Accept: 'application/json' }, signal)
  return d.recordings ?? []
}

export const coverUrl = (releaseMbid: string) => `https://coverartarchive.org/release/${releaseMbid}/front-250`

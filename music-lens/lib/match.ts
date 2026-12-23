// 從 LRCLIB 搜尋結果挑出最符合的版本（歌名、歌手、專輯、長度）
export interface LrcRecord {
  id: number
  trackName: string
  artistName: string
  albumName?: string | null
  duration?: number | null
  instrumental?: boolean
  plainLyrics?: string | null
  syncedLyrics?: string | null
}

export const norm = (s: string | null | undefined) =>
  (s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)|\[.*?\]|feat\..*$|ft\..*$/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

function similar(a: string, b: string): number {
  const x = norm(a)
  const y = norm(b)
  if (!x || !y) return 0
  if (x === y) return 1
  if (x.includes(y) || y.includes(x)) return 0.8
  const xs = new Set(x.split(' '))
  const ys = y.split(' ')
  const hit = ys.filter((w) => xs.has(w)).length
  return hit / Math.max(xs.size, ys.length)
}

export function scoreRecord(r: LrcRecord, q: { title: string; artist?: string; album?: string; duration?: number }): number {
  let s = similar(r.trackName, q.title) * 40
  if (q.artist) s += similar(r.artistName, q.artist) * 30
  if (q.album && r.albumName) s += similar(r.albumName, q.album) * 10
  if (q.duration && r.duration) {
    const d = Math.abs(r.duration - q.duration)
    s += d <= 2 ? 20 : d <= 5 ? 10 : d <= 15 ? 2 : -20
  }
  if (r.syncedLyrics) s += 8
  if (r.instrumental) s -= 5
  return s
}

export function pickBest(list: LrcRecord[], q: { title: string; artist?: string; album?: string; duration?: number }): LrcRecord | null {
  let best: LrcRecord | null = null
  let bestScore = -Infinity
  for (const r of list) {
    const sc = scoreRecord(r, q)
    if (sc > bestScore) {
      best = r
      bestScore = sc
    }
  }
  return best && bestScore >= 30 ? best : null
}

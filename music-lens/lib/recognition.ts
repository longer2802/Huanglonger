// 音樂辨識服務介面：日後可替換成其他合法、免費的服務
export interface RecognitionResult {
  title: string
  artist: string
  album?: string
  /** 歌曲中目前片段的播放位置（秒），服務沒提供時為 null */
  timecodeSec: number | null
  durationSec?: number
  link?: string
  recognizedAt: string
  source: string
}

export interface MusicRecognitionProvider {
  name: string
  /** 告知使用者音訊會傳給誰 */
  recipient: string
  recognize(audio: Blob, filename: string, signal?: AbortSignal): Promise<RecognitionResult | null>
}

/** AudD 回傳 → 統一格式（純函式，方便測試） */
export function normalizeAudd(json: unknown, now = new Date()): RecognitionResult | null {
  const j = json as { status?: string; result?: Record<string, unknown> | null; error?: { error_message?: string } }
  if (!j || j.status !== 'success') {
    const msg = j?.error?.error_message ?? 'unknown error'
    throw new Error('AudD error: ' + msg)
  }
  const r = j.result
  if (!r) return null
  const am = r.apple_music as { durationInMillis?: number } | undefined
  const sp = r.spotify as { duration_ms?: number } | undefined
  const tc = typeof r.timecode === 'string' ? r.timecode.split(':').map(Number) : null
  const timecodeSec = tc && tc.every(Number.isFinite) ? tc.reduce((a, x) => a * 60 + x, 0) : null
  const ms = am?.durationInMillis ?? sp?.duration_ms
  return {
    title: String(r.title ?? ''),
    artist: String(r.artist ?? ''),
    album: r.album ? String(r.album) : undefined,
    timecodeSec,
    durationSec: ms ? Math.round(ms / 1000) : undefined,
    link: r.song_link ? String(r.song_link) : undefined,
    recognizedAt: now.toISOString(),
    source: 'AudD',
  }
}

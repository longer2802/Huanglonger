// LRC 解析與輸出（自行實作）。支援：多重時間標籤、[offset:]、metadata、
// 雙語 LRC（同一時間戳出現兩次：第一行原文、第二行翻譯）、逐字時間 <mm:ss.xx>（有才啟用）。

export interface LyricWord {
  time: number // 秒
  text: string
}

export interface LyricLine {
  id: string
  time: number // 秒（已套用 [offset:]）
  text: string
  translation?: string
  words?: LyricWord[] // 只有來源真的提供逐字時間才會有
}

export interface ParsedLrc {
  meta: { title?: string; artist?: string; album?: string; length?: number; offsetMs: number }
  lines: LyricLine[]
  hasWordTiming: boolean
}

const TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g
const WORD = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g
const META = /^\[(ti|ar|al|length|offset|by|re|ve|au):([^\]]*)\]\s*$/i

export function toSeconds(m: string, s: string, frac?: string): number {
  const f = frac ? Number(frac) / 10 ** frac.length : 0
  return Number(m) * 60 + Number(s) + f
}

/** 「03:25」「3:25.5」「205」→ 秒；無法解析回傳 NaN */
export function parseClock(v: string | number | null | undefined): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN
  if (!v) return NaN
  const p = String(v).trim().split(':').map(Number)
  if (p.some((x) => !Number.isFinite(x))) return NaN
  return p.reduce((acc, x) => acc * 60 + x, 0)
}

export function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function lrcStamp(sec: number): string {
  const t = Math.max(0, sec)
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `[${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}]`
}

export function parseLrc(input: string): ParsedLrc {
  const meta: ParsedLrc['meta'] = { offsetMs: 0 }
  const raw: { time: number; text: string; words?: LyricWord[]; order: number }[] = []
  let order = 0
  for (const rawLine of input.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    const mm = line.match(META)
    if (mm) {
      const k = mm[1].toLowerCase()
      const v = mm[2].trim()
      if (k === 'ti') meta.title = v
      else if (k === 'ar') meta.artist = v
      else if (k === 'al') meta.album = v
      else if (k === 'length') meta.length = parseClock(v)
      else if (k === 'offset') meta.offsetMs = Number(v) || 0
      continue
    }
    const times: number[] = []
    TAG.lastIndex = 0
    let rest = line
    let m: RegExpExecArray | null
    while ((m = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/.exec(rest))) {
      times.push(toSeconds(m[1], m[2], m[3]))
      rest = rest.slice(m[0].length)
    }
    if (!times.length) continue
    let words: LyricWord[] | undefined
    const wordMarks = [...rest.matchAll(WORD)]
    if (wordMarks.length) {
      words = []
      for (let i = 0; i < wordMarks.length; i++) {
        const w = wordMarks[i]
        const start = (w.index ?? 0) + w[0].length
        const end = i + 1 < wordMarks.length ? (wordMarks[i + 1].index ?? rest.length) : rest.length
        const text = rest.slice(start, end)
        if (text.trim()) words.push({ time: toSeconds(w[1], w[2], w[3]), text })
      }
      rest = rest.replace(WORD, '')
    }
    const text = rest.trim()
    for (const t of times) raw.push({ time: t, text, words, order: order++ })
  }
  // [offset:+500] 表示歌詞提前 0.5 秒出現
  const shift = -meta.offsetMs / 1000
  raw.sort((a, b) => a.time - b.time || a.order - b.order)
  const lines: LyricLine[] = []
  for (const r of raw) {
    const time = Math.max(0, r.time + shift)
    const prev = lines[lines.length - 1]
    // 同一時間戳第二次出現且前一行還沒有翻譯 → 視為雙語 LRC 的翻譯行
    if (prev && Math.abs(prev.time - time) < 0.005 && prev.translation === undefined && prev.text && r.text) {
      prev.translation = r.text
      continue
    }
    lines.push({
      id: `l${lines.length}`,
      time,
      text: r.text,
      words: r.words?.map((w) => ({ time: Math.max(0, w.time + shift), text: w.text })),
    })
  }
  return { meta, lines, hasWordTiming: lines.some((l) => l.words?.length) }
}

/** 純文字歌詞（無時間軸）→ 每行一句，time 為 NaN（只能一般顯示，不做同步） */
export function parsePlain(input: string): LyricLine[] {
  return input
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean)
    .map((text, i) => ({ id: `p${i}`, time: NaN, text }))
}

/** 輸出雙語 LRC（每句原文一行、翻譯一行，同一時間戳） */
export function toBilingualLrc(lines: LyricLine[], meta: { title?: string; artist?: string } = {}): string {
  const out: string[] = []
  if (meta.title) out.push(`[ti:${meta.title}]`)
  if (meta.artist) out.push(`[ar:${meta.artist}]`)
  for (const l of lines) {
    if (!Number.isFinite(l.time)) continue
    out.push(lrcStamp(l.time) + l.text)
    if (l.translation) out.push(lrcStamp(l.time) + l.translation)
  }
  return out.join('\n') + '\n'
}

/** 二分搜尋：目前時間對應的歌詞索引；歌曲開始前回傳 -1 */
export function findLineIndex(lines: { time: number }[], t: number): number {
  let lo = 0
  let hi = lines.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid].time <= t + 1e-6) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}

/** 逐字高亮：只在有逐字時間資料時使用，回傳目前已唱到第幾個字（-1 = 尚未開始） */
export function findWordIndex(words: LyricWord[] | undefined, t: number): number {
  if (!words?.length) return -1
  return findLineIndex(words, t)
}

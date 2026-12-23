// 用 Shazam 回傳的「歌詞片段」在 LRC 裡找出正在唱的那一句（模糊比對，不需 AI）
import type { LyricLine } from './lrc'

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\u2018\u2019']/g, '')
    .replace(/\(.*?\)|（.*?）/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** 英文以單字、中日韓以單一字元為單位 */
function tokens(s: string): string[] {
  const out: string[] = []
  for (const w of norm(s).split(' ')) {
    if (!w) continue
    if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(w)) out.push(...w)
    else out.push(w)
  }
  return out
}

function similarity(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0
  const bag = new Map<string, number>()
  for (const t of b) bag.set(t, (bag.get(t) ?? 0) + 1)
  let hit = 0
  for (const t of a) {
    const n = bag.get(t) ?? 0
    if (n > 0) {
      hit++
      bag.set(t, n - 1)
    }
  }
  const dice = (2 * hit) / (a.length + b.length)
  // 片段較短、整段包含在一句長歌詞裡（日文歌常見）：用「片段有多少比例出現在這句」
  const contain = a.length >= 4 && b.length > a.length ? (hit / a.length) * 0.95 : 0
  return Math.max(dice, contain)
}

/** 把片段整段拿去跟「連續幾句歌詞」比，回傳最像的那段的最後一句（最接近辨識當下） */
function windowMatch(lines: LyricLine[], snip: string[], last?: string[]): { end: number; score: number } {
  let end = -1
  let score = 0
  const tl = lines.map((l) => (Number.isFinite(l.time) && l.text ? tokens(l.text) : []))
  for (let i = 0; i < lines.length; i++) {
    if (!tl[i].length) continue
    let acc: string[] = []
    for (let j = i; j < lines.length && j < i + 8; j++) {
      acc = acc.concat(tl[j])
      if (acc.length > snip.length * 1.6 + 4) break
      // 片段有分行時，視窗的最後一句也要跟片段最後一行相符（避免同樣的字、不同順序）
      const sc = last ? 0.5 * similarity(snip, acc) + 0.5 * similarity(last, tl[j]) : similarity(snip, acc)
      if (sc > score + 1e-9) {
        score = sc
        end = j
      }
    }
  }
  return { end, score }
}

/**
 * 回傳正在唱的那句歌詞索引；找不到可信的結果回傳 -1。
 * 片段可能有好幾行，或好幾句黏成一行：先用最後一行找；
 * 對不上、或同一句重複出現（副歌）時，改用整段片段跟連續幾句歌詞比對。
 */
export function alignSnippet(lines: LyricLine[], snippet: string, minScore = 0.6): number {
  const parts = snippet
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => tokens(s).length > 0)
  if (!parts.length) return -1
  const target = tokens(parts[parts.length - 1])
  let best = -1
  let bestScore = 0
  lines.forEach((l, i) => {
    if (!Number.isFinite(l.time) || !l.text) return
    const sc = similarity(target, tokens(l.text))
    if (sc > bestScore + 1e-9) {
      best = i
      bestScore = sc
    }
  })
  const dupes = best >= 0 ? lines.filter((l) => l.text && similarity(target, tokens(l.text)) >= bestScore - 1e-9).length : 0
  // 整段比對：片段有多行、單行對不上，或副歌重複時用來分辨
  const all = tokens(parts.join(' '))
  if (parts.length > 1 || bestScore < minScore || dupes > 1) {
    const w = windowMatch(lines, all, parts.length > 1 ? target : undefined)
    if (w.score >= minScore && (bestScore < minScore || w.score >= bestScore - 0.1 || dupes > 1)) return w.end
  }
  if (bestScore < minScore) return -1
  return best
}

/** 從歌詞那句開始到現在經過的估計時間：頁面載入後的秒數 + 捷徑切回 Safari 的延遲 */
export const RETURN_LEAD_SEC = 1.5

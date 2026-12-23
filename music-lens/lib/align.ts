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

/**
 * 回傳最符合片段「最後一句」的歌詞索引；找不到可信的結果回傳 -1。
 * 片段可能有多行，取最後一行（最接近辨識當下）；若單行太短則合併前一行。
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
  if (bestScore < minScore) return -1
  // 同一句歌詞重複出現（副歌）時：若片段有前一行，用前一行來分辨
  if (parts.length > 1) {
    const prevT = tokens(parts[parts.length - 2])
    const cands = lines.map((l, i) => i).filter((i) => lines[i].text && similarity(target, tokens(lines[i].text)) >= bestScore - 1e-9)
    if (cands.length > 1) {
      let pick = cands[0]
      let ps = -1
      for (const i of cands) {
        const s = i > 0 ? similarity(prevT, tokens(lines[i - 1].text)) : 0
        if (s > ps) {
          ps = s
          pick = i
        }
      }
      return pick
    }
  }
  return best
}

/** 從歌詞那句開始到現在經過的估計時間：頁面載入後的秒數 + 捷徑切回 Safari 的延遲 */
export const RETURN_LEAD_SEC = 1.5

// 自動判斷歌曲段落：重複出現的連續歌詞＝副歌，副歌之間＝主歌（不需 AI，只看歌詞是否重複）
import type { LyricLine } from './lrc'

export interface Section {
  kind: 'verse' | 'chorus'
  start: number // 第一句的索引
  end: number // 最後一句的索引（含）
  time: number // 開始時間（秒）
}

const key = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, '')

/** 把有時間軸的歌詞分成主歌／副歌段落；看不出重複時回傳空陣列 */
export function detectSections(lines: LyricLine[]): Section[] {
  const idx = lines.map((l, i) => i).filter((i) => Number.isFinite(lines[i].time) && key(lines[i].text).length >= 2)
  if (idx.length < 4) return []
  const count = new Map<string, number>()
  for (const i of idx) count.set(key(lines[i].text), (count.get(key(lines[i].text)) ?? 0) + 1)
  const rep = new Set(idx.filter((i) => (count.get(key(lines[i].text)) ?? 0) >= 2))
  if (!rep.size) return []

  // 連續的重複句合成一段；優先採用至少兩句的段落（單句重複常只是口白或短句）
  const runs: [number, number][] = []
  const valid = new Set(idx)
  let s = -1
  let prev = -1
  const close = () => {
    if (s >= 0) runs.push([s, prev])
    s = -1
  }
  for (let i = 0; i < lines.length; i++) {
    if (!valid.has(i)) {
      close() // 空行／間奏：段落分界
      continue
    }
    if (rep.has(i)) {
      // 副歌的第一句又出現：新的一段副歌
      if (s >= 0 && key(lines[i].text) === key(lines[s].text)) close()
      if (s < 0) s = i
      prev = i
    } else close()
  }
  close()
  const multi = runs.filter(([a, b]) => idx.indexOf(b) - idx.indexOf(a) >= 1)
  const chorusRuns = multi.length >= 2 ? multi : runs
  if (chorusRuns.length < 2) return []

  const out: Section[] = []
  let cursor = 0 // idx 的位置
  for (const [a, b] of chorusRuns) {
    const ai = idx.indexOf(a)
    if (ai > cursor) out.push({ kind: 'verse', start: idx[cursor], end: idx[ai - 1], time: lines[idx[cursor]].time })
    out.push({ kind: 'chorus', start: a, end: b, time: lines[a].time })
    cursor = idx.indexOf(b) + 1
  }
  if (cursor < idx.length) out.push({ kind: 'verse', start: idx[cursor], end: idx[idx.length - 1], time: lines[idx[cursor]].time })
  return out
}

/**
 * 按「主歌」或「副歌」時要跳去的段落：
 * 目前已在該類段落中 → 跳到下一個（最後一個再回到第一個）；否則跳到時間上最近的那一個。
 */
export function nextSection(sections: Section[], kind: Section['kind'], currentLine: number, pos: number): { section: Section; n: number; total: number } | null {
  const list = sections.filter((x) => x.kind === kind)
  if (!list.length) return null
  const inIdx = list.findIndex((x) => currentLine >= x.start && currentLine <= x.end)
  let k: number
  if (inIdx >= 0) k = (inIdx + 1) % list.length
  else {
    k = 0
    let best = Infinity
    list.forEach((x, i) => {
      const d = Math.abs(x.time - pos)
      if (d < best) {
        best = d
        k = i
      }
    })
  }
  return { section: list[k], n: k + 1, total: list.length }
}

/** 目前在第幾段主歌／副歌（顯示用） */
export function whereAmI(sections: Section[], currentLine: number): { kind: Section['kind']; n: number; total: number } | null {
  const sec = sections.find((x) => currentLine >= x.start && currentLine <= x.end)
  if (!sec) return null
  const list = sections.filter((x) => x.kind === sec.kind)
  return { kind: sec.kind, n: list.indexOf(sec) + 1, total: list.length }
}

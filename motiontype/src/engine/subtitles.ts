import { graphemes } from './layout'
import { uid } from './math'
import type { Cue, SubtitleTrack, TextStyle } from './types'

/** 依標點斷句，再依每句最多字數切開（不切斷英文單字） */
export function smartSplit(text: string, maxChars = 14): string[] {
  const out: string[] = []
  const parts = text
    .replace(/\r/g, '')
    .split(/\n+|(?<=[。！？!?；;…])|(?<=[，,、：:])\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
  // 太短的片段併到前一句
  const merged: string[] = []
  for (const p of parts) {
    const last = merged[merged.length - 1]
    if (last && graphemes(last).length + graphemes(p).length <= maxChars && /[，,、：:]$/.test(last)) merged[merged.length - 1] = last + p
    else merged.push(p)
  }
  for (const s of merged) {
    const g = graphemes(s.replace(/[，,、]$/, ''))
    if (g.length <= maxChars) {
      out.push(g.join(''))
      continue
    }
    // 平均切成數段
    const n = Math.ceil(g.length / maxChars)
    const size = Math.ceil(g.length / n)
    let i = 0
    while (i < g.length) {
      let j = Math.min(g.length, i + size)
      // 不要切在英文單字中間
      while (j < g.length && j > i + 1 && /[A-Za-z0-9]/.test(g[j]) && /[A-Za-z0-9]/.test(g[j - 1])) j--
      out.push(g.slice(i, j).join(''))
      i = j
    }
  }
  return out
}

/**
 * 依字數估算每句時間（不是語音辨識結果，介面上會標示「估算」）。
 * 中文口播約每秒 4–5 字。
 */
export function estimateCues(lines: string[], opts: { start?: number; charsPerSec?: number; gap?: number; minMs?: number } = {}): Cue[] {
  const cps = opts.charsPerSec ?? 4.5
  const gap = opts.gap ?? 120
  const min = opts.minMs ?? 900
  let t = opts.start ?? 0
  return lines.map((text) => {
    const n = graphemes(text.replace(/\s/g, '')).length
    const d = Math.max(min, Math.round((n / cps) * 1000))
    const c: Cue = { id: uid(), start: t, end: t + d, text }
    t += d + gap
    return c
  })
}

export function mergeWithNext(cues: Cue[], id: string): Cue[] {
  const i = cues.findIndex((c) => c.id === id)
  if (i < 0 || i >= cues.length - 1) return cues
  const a = cues[i]
  const b = cues[i + 1]
  const m: Cue = { id: a.id, start: a.start, end: b.end, text: a.text + b.text, keywords: [...(a.keywords ?? []), ...(b.keywords ?? [])] }
  return [...cues.slice(0, i), m, ...cues.slice(i + 2)]
}

/** 從中間（或指定字數位置）切成兩句，時間依字數比例分配 */
export function splitCue(cues: Cue[], id: string, at?: number): Cue[] {
  const i = cues.findIndex((c) => c.id === id)
  if (i < 0) return cues
  const c = cues[i]
  const g = graphemes(c.text)
  if (g.length < 2) return cues
  const k = Math.max(1, Math.min(g.length - 1, at ?? Math.ceil(g.length / 2)))
  const mid = Math.round(c.start + ((c.end - c.start) * k) / g.length)
  const a: Cue = { ...c, end: mid, text: g.slice(0, k).join('') }
  const b: Cue = { id: uid(), start: mid, end: c.end, text: g.slice(k).join(''), keywords: c.keywords }
  return [...cues.slice(0, i), a, b, ...cues.slice(i + 1)]
}

export const SUBTITLE_STYLE: TextStyle = {
  font: 'Noto Sans TC',
  weight: 900,
  size: 78,
  letterSpacing: 0.02,
  lineHeight: 1.25,
  align: 'center',
  fill: { type: 'solid', color: '#FFFFFF' },
  strokes: [{ color: '#000000', width: 8 }],
  shadow: { color: 'rgba(0,0,0,0.4)', blur: 10, x: 0, y: 4 },
}

export function newTrack(cues: Cue[], source: SubtitleTrack['source'], estimated: boolean): SubtitleTrack {
  return { cues, estimated, source, y: 0.78, boxW: 0.88, style: structuredClone(SUBTITLE_STYLE), anim: 'popChars', perChar: true, keywordColor: '#FFE14D', maxChars: 14 }
}

export function trackEnd(t?: SubtitleTrack) {
  return t?.cues.reduce((m, c) => Math.max(m, c.end), 0) ?? 0
}

import type { Cue, Project } from '../engine/types'

const pad = (n: number, w = 2) => String(Math.floor(n)).padStart(w, '0')
function stamp(ms: number, sep: ',' | '.') {
  const h = ms / 3600000
  const m = (ms % 3600000) / 60000
  const s = (ms % 60000) / 1000
  return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms % 1000, 3)}`
}

export function toSRT(cues: Cue[]) {
  return cues.map((c, i) => `${i + 1}\n${stamp(c.start, ',')} --> ${stamp(c.end, ',')}\n${c.text}\n`).join('\n')
}
export function toVTT(cues: Cue[]) {
  return 'WEBVTT\n\n' + cues.map((c) => `${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text}\n`).join('\n')
}

function parseStamp(s: string): number {
  const m = s.trim().match(/(?:(\d+):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})/)
  if (!m) return NaN
  return (Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000 + Number(m[4].padEnd(3, '0'))
}

/** 解析 SRT 或 VTT（容忍 BOM、Windows 換行、VTT 樣式設定） */
export function parseSubtitles(src: string): Cue[] {
  const text = src.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const blocks = text.split(/\n{2,}/)
  const cues: Cue[] = []
  for (const b of blocks) {
    const lines = b.split('\n').filter((l) => l.trim() !== '')
    const ti = lines.findIndex((l) => l.includes('-->'))
    if (ti < 0) continue
    const [a, z] = lines[ti].split('-->')
    const start = parseStamp(a)
    const end = parseStamp(z.trim().split(/\s+/)[0])
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue
    const body = lines.slice(ti + 1).join('\n').replace(/<[^>]+>/g, '').trim()
    if (!body) continue
    cues.push({ id: Math.random().toString(36).slice(2, 9), start, end, text: body })
  }
  return cues.sort((x, y) => x.start - y.start)
}

export function projectJSON(p: Project) {
  return new Blob([JSON.stringify({ app: 'motiontype', version: 1, project: p }, null, 2)], { type: 'application/json' })
}

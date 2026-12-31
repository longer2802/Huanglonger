// 音訊處理（純函式，可在 Node 測試）：靜音裁切、音量調整、WAV 編解碼

/** 頭尾靜音裁切：門檻以下視為靜音，保留少量前後緩衝 */
export function trimSilence(x: Float32Array, rate: number, threshold = 0.02, padMs = 40): Float32Array {
  const win = Math.max(1, Math.floor(rate * 0.01))
  const loud = (i: number) => {
    let m = 0
    for (let j = i; j < Math.min(x.length, i + win); j++) m = Math.max(m, Math.abs(x[j]))
    return m >= threshold
  }
  let a = 0
  while (a < x.length && !loud(a)) a += win
  let b = x.length - win
  while (b > a && !loud(b)) b -= win
  if (a >= x.length) return new Float32Array(0)
  const pad = Math.floor((rate * padMs) / 1000)
  return x.slice(Math.max(0, a - pad), Math.min(x.length, b + win + pad))
}

/** 正規化到目標峰值，再乘上使用者音量（0.2～2） */
export function normalize(x: Float32Array, peak = 0.89, gain = 1): Float32Array {
  let m = 0
  for (const v of x) m = Math.max(m, Math.abs(v))
  if (m < 1e-4) return x.slice()
  const k = (peak / m) * gain
  const y = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) y[i] = Math.max(-1, Math.min(1, x[i] * k))
  return y
}

/** 16-bit PCM 單聲道 WAV：所有瀏覽器（含 Safari、電視瀏覽器）都能解碼，解決手機錄音電視讀不到的問題 */
export function encodeWav(x: Float32Array, rate: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + x.length * 2)
  const v = new DataView(buf)
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, x.length * 2, true)
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x[i])) * 0x7fff), true)
  return buf
}

export function decodeWav(buf: ArrayBuffer): { rate: number; data: Float32Array } {
  const v = new DataView(buf)
  const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3))
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('不是 WAV 檔')
  let o = 12, rate = 0, bits = 16, ch = 1
  while (o + 8 <= v.byteLength) {
    const id = tag(o), len = v.getUint32(o + 4, true)
    if (id === 'fmt ') { ch = v.getUint16(o + 10, true); rate = v.getUint32(o + 12, true); bits = v.getUint16(o + 22, true) }
    if (id === 'data') {
      if (bits !== 16) throw new Error('只支援 16-bit WAV')
      const n = Math.floor(len / 2 / ch)
      const d = new Float32Array(n)
      for (let i = 0; i < n; i++) d[i] = v.getInt16(o + 8 + i * 2 * ch, true) / 0x8000
      return { rate, data: d }
    }
    o += 8 + len + (len % 2)
  }
  throw new Error('WAV 沒有音訊資料')
}

export const durationSec = (wav: ArrayBuffer) => { const w = decodeWav(wav); return w.data.length / w.rate }

export function toBase64(buf: ArrayBuffer): string {
  const u = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000))
  return btoa(s)
}
export function fromBase64(b: string): ArrayBuffer {
  const s = atob(b)
  const u = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i)
  return u.buffer
}

export interface Segment { start: number; end: number }

/** 每 10ms 一格的音量（RMS） */
function frameEnergy(x: Float32Array, rate: number) {
  const hop = Math.max(1, Math.floor(rate * 0.01))
  const e = new Float32Array(Math.ceil(x.length / hop))
  for (let f = 0; f < e.length; f++) {
    let s = 0
    const a = f * hop, b = Math.min(x.length, a + hop)
    for (let i = a; i < b; i++) s += x[i] * x[i]
    e[f] = Math.sqrt(s / Math.max(1, b - a))
  }
  return { e, hop }
}

/**
 * 把一長段「一號、二號、…一百號」依停頓切成一段一段。
 * 會自動找最適合的停頓長度，讓段數最接近 expected；段數太多時把間隔最短的兩段合併。
 * 回傳的是取樣點位置（含少量前後緩衝）。
 */
export function splitBySilence(x: Float32Array, rate: number, expected: number): Segment[] {
  const { e, hop } = frameEnergy(x, rate)
  if (!e.length) return []
  const sorted = Array.from(e).sort((a, b) => a - b)
  const floor = sorted[Math.floor(sorted.length * 0.1)] ?? 0
  const peak = sorted[Math.floor(sorted.length * 0.98)] ?? 0
  if (peak < 1e-3) return []
  const thr = Math.max(floor * 3, floor + (peak - floor) * 0.08, 0.004)
  // 有聲的連續區塊
  const runs: Segment[] = []
  let s = -1
  for (let f = 0; f <= e.length; f++) {
    const on = f < e.length && e[f] >= thr
    if (on && s < 0) s = f
    if (!on && s >= 0) { runs.push({ start: s, end: f }); s = -1 }
  }
  const merge = (gapFrames: number) => {
    const out: Segment[] = []
    for (const r of runs) {
      const last = out[out.length - 1]
      if (last && r.start - last.end < gapFrames) last.end = r.end
      else out.push({ ...r })
    }
    return out.filter((r) => r.end - r.start >= 12) // 短於 120ms 視為雜音
  }
  let best = merge(30)
  for (let g = 15; g <= 120; g += 5) {
    const m = merge(g)
    if (Math.abs(m.length - expected) < Math.abs(best.length - expected) || (m.length === expected && best.length !== expected)) best = m
    if (m.length < expected) break
  }
  while (best.length > expected) {
    let k = 0
    for (let i = 1; i < best.length - 1; i++) if (best[i + 1].start - best[i].end < best[k + 1].start - best[k].end) k = i
    best.splice(k, 2, { start: best[k].start, end: best[k + 1].end })
  }
  const pad = Math.floor(rate * 0.06)
  return best.map((r) => ({ start: Math.max(0, r.start * hop - pad), end: Math.min(x.length, r.end * hop + pad) }))
}

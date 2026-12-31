import { describe, expect, it } from 'vitest'
import { decodeWav, encodeWav, fromBase64, normalize, toBase64, trimSilence } from '../../src/audio/pcm'
import { exportPack, importPack, newPack, plan, progress } from '../../src/audio/packs'
import { CLIP_KEYS } from '../../src/lib/numerals'

const tone = (n: number, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => Math.sin(i / 5) * amp)

describe('錄音處理', () => {
  it('頭尾靜音裁切', () => {
    const rate = 22050
    const x = new Float32Array(rate * 2)
    x.set(tone(rate / 2), rate / 2)
    const y = trimSilence(x, rate)
    expect(y.length).toBeLessThan(rate * 0.7)
    expect(y.length).toBeGreaterThan(rate * 0.45)
  })
  it('音量正規化與調整', () => {
    const y = normalize(tone(100, 0.1), 0.9, 1)
    expect(Math.max(...y.map(Math.abs))).toBeCloseTo(0.9, 1)
  })
  it('WAV 編碼後可以解回來', () => {
    const x = tone(1000)
    const w = decodeWav(encodeWav(x, 22050))
    expect(w.rate).toBe(22050)
    expect(w.data.length).toBe(1000)
    expect(Math.abs(w.data[10] - x[10])).toBeLessThan(0.001)
  })
})

describe('語音包', () => {
  const wav = encodeWav(tone(500), 22050)
  const full = () => { const p = newPack('阿榮店長版'); for (const k of CLIP_KEYS) p.clips[k] = wav; return p }
  it('15 個片段齊全才能組合任意號碼；完整號碼錄音優先', () => {
    const p = newPack('x')
    expect(progress(p).done).toBe(0)
    expect(plan(p, 58).missing.length).toBeGreaterThan(0)
    const f = full()
    expect(progress(f)).toMatchObject({ done: 15, total: 15 })
    expect(plan(f, 58)).toEqual({ keys: ['intro', 'd5', 'ten', 'd8', 'hao', 'outro'], missing: [] })
    expect(plan(f, 105).keys).toEqual(['intro', 'd1', 'hundred', 'd0', 'd5', 'hao', 'outro'])
    f.clips.n058 = wav
    expect(plan(f, 58).keys).toEqual(['intro', 'n058', 'outro'])
    // 舊版存成兩碼的鍵也能用
    f.clips.n07 = wav
    expect(plan(f, 7).keys).toEqual(['intro', 'n07', 'outro'])
  })
  it('匯出 → 匯入（跨裝置）內容一致；拒絕不明檔案', () => {
    const f = full()
    const file = JSON.parse(JSON.stringify(exportPack(f)))
    const g = importPack(file)
    expect(g.name).toBe('阿榮店長版')
    expect(Object.keys(g.clips).sort()).toEqual([...CLIP_KEYS].sort())
    expect(new Uint8Array(g.clips.d5)).toEqual(new Uint8Array(wav))
    expect(() => importPack({ hello: 1 })).toThrow()
    expect(() => importPack({ app: 'egg-grove-call', kind: 'voice-pack', pack: { clips: { d1: toBase64(new ArrayBuffer(8)) } } })).toThrow()
  })
  it('base64 往返', () => {
    const b = new Uint8Array([0, 1, 255, 128]).buffer
    expect(new Uint8Array(fromBase64(toBase64(b)))).toEqual(new Uint8Array(b))
  })
})

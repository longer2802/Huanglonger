import { describe, expect, it } from 'vitest'
import { splitBySilence } from '../../src/audio/pcm'

const RATE = 22050
// 模擬「一號、二號…」：每個號碼 2～4 個音節，音節間短停頓，號碼間停 0.6～1.0 秒，加背景雜音
function fake(count: number, seed = 1, opts: { gap?: [number, number]; noise?: number } = {}) {
  let r = seed
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647)
  const [g0, g1] = opts.gap ?? [0.6, 1.0]
  const parts: number[] = []
  const truth: number[] = []
  const push = (sec: number, f: (t: number) => number) => { const n = Math.floor(sec * RATE); for (let i = 0; i < n; i++) parts.push(f(i / RATE)) }
  const noise = () => (rnd() - 0.5) * (opts.noise ?? 0.006)
  push(0.5, noise)
  for (let k = 1; k <= count; k++) {
    truth.push(parts.length / RATE)
    const syl = k <= 10 ? 2 : k < 20 || k % 10 === 0 ? 3 : 4
    for (let s = 0; s < syl; s++) {
      const d = 0.14 + rnd() * 0.12, amp = 0.25 + rnd() * 0.5, f0 = 150 + rnd() * 120
      push(d, (t) => Math.sin(2 * Math.PI * f0 * t) * amp * Math.sin((Math.PI * t) / d) + noise())
      if (s < syl - 1) push(0.04 + rnd() * 0.12, noise)
    }
    push(g0 + rnd() * (g1 - g0), noise)
  }
  return { x: Float32Array.from(parts), truth }
}

describe('splitBySilence 一次錄多個號碼自動切開', () => {
  it('1～100 切成剛好 100 段，且每段起點對準該號碼', () => {
    const { x, truth } = fake(100)
    const segs = splitBySilence(x, RATE, 100)
    expect(segs).toHaveLength(100)
    segs.forEach((s, i) => expect(Math.abs(s.start / RATE - truth[i])).toBeLessThan(0.15))
  })
  it('停頓較短（0.4～0.6 秒）也能切對', () => {
    const { x } = fake(50, 7, { gap: [0.4, 0.6] })
    expect(splitBySilence(x, RATE, 50)).toHaveLength(50)
  })
  it('有一聲短雜音時仍是正確段數', () => {
    const { x } = fake(30, 3)
    const at = Math.floor(RATE * 0.2)
    for (let i = 0; i < RATE * 0.05; i++) x[at + i] += 0.4
    expect(splitBySilence(x, RATE, 30)).toHaveLength(30)
  })
  it('沒有聲音回傳空陣列', () => {
    expect(splitBySilence(new Float32Array(RATE * 2), RATE, 10)).toEqual([])
  })
})

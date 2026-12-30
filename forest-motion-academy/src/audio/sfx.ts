import { useSettings } from '../stores/settings'

/**
 * 以 Web Audio API 即時合成的原創短音效（沒有使用任何外部音檔）。
 * iOS 必須在使用者第一次點擊後才能啟動音訊：unlock() 在第一次互動時呼叫。
 */
let ctx: AudioContext | null = null

export function audioCtx() {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!C) return null
    ctx = new C()
  }
  return ctx
}

export function unlockAudio() {
  const c = audioCtx()
  if (c && c.state === 'suspended') void c.resume()
  // 播放一段無聲訊號以解鎖 iOS
  if (c) {
    const b = c.createBuffer(1, 1, 22050)
    const s = c.createBufferSource()
    s.buffer = b
    s.connect(c.destination)
    s.start(0)
  }
}

type Note = { f: number; t: number; d: number; type?: OscillatorType; g?: number; slide?: number }

function play(notes: Note[], master = 0.25) {
  const st = useSettings.getState()
  if (!st.sound) return
  const c = audioCtx()
  if (!c) return
  if (c.state === 'suspended') void c.resume()
  const out = c.createGain()
  out.gain.value = master * st.volume
  out.connect(c.destination)
  const now = c.currentTime + 0.01
  for (const n of notes) {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = n.type ?? 'sine'
    o.frequency.setValueAtTime(n.f, now + n.t)
    if (n.slide) o.frequency.exponentialRampToValueAtTime(n.slide, now + n.t + n.d)
    g.gain.setValueAtTime(0, now + n.t)
    g.gain.linearRampToValueAtTime(n.g ?? 0.8, now + n.t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d)
    o.connect(g)
    g.connect(out)
    o.start(now + n.t)
    o.stop(now + n.t + n.d + 0.05)
  }
}

function noise(dur: number, f = 1800, gain = 0.5) {
  const st = useSettings.getState()
  if (!st.sound) return
  const c = audioCtx()
  if (!c) return
  const len = Math.floor(c.sampleRate * dur)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5)
  const s = c.createBufferSource()
  s.buffer = buf
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = f
  const g = c.createGain()
  g.gain.value = gain * st.volume * 0.3
  s.connect(bp)
  bp.connect(g)
  g.connect(c.destination)
  s.start()
}

const C5 = 523.25, D5 = 587.33, E5 = 659.25, G5 = 783.99, A5 = 880, C6 = 1046.5

export const sfx = {
  tick: () => play([{ f: 880, t: 0, d: 0.12, type: 'triangle' }]),
  go: () => play([{ f: C5, t: 0, d: 0.12, type: 'square', g: 0.4 }, { f: G5, t: 0.1, d: 0.25, type: 'square', g: 0.4 }]),
  buzz: () => play([{ f: 660, t: 0, d: 0.08, type: 'square', g: 0.5 }, { f: 990, t: 0.07, d: 0.18, type: 'square', g: 0.5 }]),
  correct: () => play([{ f: C5, t: 0, d: 0.12 }, { f: E5, t: 0.09, d: 0.12 }, { f: G5, t: 0.18, d: 0.12 }, { f: C6, t: 0.27, d: 0.35, type: 'triangle' }]),
  wrong: () => play([{ f: 392, t: 0, d: 0.18, type: 'triangle' }, { f: 349, t: 0.16, d: 0.3, type: 'triangle' }]),
  combo: () => play([E5, G5, A5, C6, D5 * 2].map((f, i) => ({ f, t: i * 0.06, d: 0.14, type: 'triangle' as OscillatorType }))),
  pop: () => {
    noise(0.12, 2400, 0.9)
    play([{ f: 900, t: 0, d: 0.08, slide: 300, type: 'sine', g: 0.6 }])
  },
  select: () => play([{ f: 740, t: 0, d: 0.07, type: 'triangle', g: 0.5 }]),
  hit: () => {
    noise(0.2, 900, 1)
    play([{ f: 220, t: 0, d: 0.2, slide: 80, type: 'sawtooth', g: 0.3 }])
  },
  counter: () => play([{ f: 196, t: 0, d: 0.3, slide: 130, type: 'sawtooth', g: 0.25 }]),
  finish: () => play([C5, E5, G5, C6, G5, C6].map((f, i) => ({ f, t: i * 0.13, d: i === 5 ? 0.6 : 0.16, type: 'triangle' as OscillatorType }))),
  pause: () => play([{ f: 600, t: 0, d: 0.1 }, { f: 450, t: 0.1, d: 0.15 }]),
}

import type { SfxId } from '../engine/types'

/**
 * 內建音效合成器：全部用 Web Audio 即時產生（振盪器＋濾波雜訊＋包絡），
 * 不下載任何音檔、沒有授權問題、離線也能用。預覽與匯出用同一套程式，聲音完全一致。
 */
export type Ctx = BaseAudioContext
export type Rand = () => number

/** 可重現的亂數（同一個作品每次播放聲音都一樣） */
export function rng(seed: number): Rand {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const noiseCache = new WeakMap<Ctx, AudioBuffer>()
function noiseBuf(c: Ctx): AudioBuffer {
  let b = noiseCache.get(c)
  if (b) return b
  b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
  const d = b.getChannelData(0)
  const r = rng(12345)
  for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1
  noiseCache.set(c, b)
  return b
}

/** 音量包絡：attack → hold → 指數衰減 */
function env(c: Ctx, out: AudioNode, t: number, a: number, hold: number, rel: number, peak = 1): GainNode {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + Math.max(0.001, a))
  g.gain.setValueAtTime(peak, t + a + hold)
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + Math.max(0.01, rel))
  g.connect(out)
  return g
}

function noise(c: Ctx, dest: AudioNode, t: number, dur: number, r: Rand) {
  const s = c.createBufferSource()
  s.buffer = noiseBuf(c)
  s.connect(dest)
  s.start(t, r() * 1.2)
  s.stop(t + dur + 0.05)
  return s
}

function filter(c: Ctx, dest: AudioNode, type: BiquadFilterType, f: number, q = 1): BiquadFilterNode {
  const b = c.createBiquadFilter()
  b.type = type
  b.frequency.value = f
  b.Q.value = q
  b.connect(dest)
  return b
}

function osc(c: Ctx, dest: AudioNode, type: OscillatorType, f: number, t: number, dur: number): OscillatorNode {
  const o = c.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  o.connect(dest)
  o.start(t)
  o.stop(t + dur + 0.05)
  return o
}

/** 音高下滑的低頻打擊（大鼓、撞擊、心跳的核心） */
function thump(c: Ctx, out: AudioNode, t: number, f0: number, f1: number, dur: number, peak: number) {
  const g = env(c, out, t, 0.002, 0.01, dur, peak)
  const o = osc(c, g, 'sine', f0, t, dur + 0.1)
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur * 0.9)
}

function burst(c: Ctx, out: AudioNode, t: number, type: BiquadFilterType, f: number, q: number, dur: number, peak: number, r: Rand) {
  const g = env(c, out, t, 0.001, 0.004, dur, peak)
  noise(c, filter(c, g, type, f, q), t, dur + 0.05, r)
}

function tone(c: Ctx, out: AudioNode, t: number, type: OscillatorType, f: number, dur: number, peak: number, a = 0.004) {
  const g = env(c, out, t, a, 0.01, dur, peak)
  return osc(c, g, type, f, t, dur + 0.1)
}

/** FM 鐘聲（叮、風鈴、收銀機） */
function bell(c: Ctx, out: AudioNode, t: number, f: number, dur: number, peak: number, ratio = 3.5, depth = 2) {
  const g = env(c, out, t, 0.002, 0.005, dur, peak)
  const car = osc(c, g, 'sine', f, t, dur + 0.1)
  const mg = c.createGain()
  mg.gain.setValueAtTime(f * depth, t)
  mg.gain.exponentialRampToValueAtTime(1, t + dur)
  mg.connect(car.frequency)
  osc(c, mg, 'sine', f * ratio, t, dur + 0.1)
}

type Synth = (c: Ctx, out: AudioNode, t: number, k: number, r: Rand) => void

export const SYNTHS: Record<SfxId, Synth> = {
  whoosh(c, out, t, k, r) {
    const g = env(c, out, t, 0.16, 0.04, 0.32, 0.9)
    const f = filter(c, g, 'bandpass', 400 * k, 1.4)
    f.frequency.setValueAtTime(350 * k, t)
    f.frequency.exponentialRampToValueAtTime(2800 * k, t + 0.2)
    f.frequency.exponentialRampToValueAtTime(500 * k, t + 0.5)
    noise(c, f, t, 0.55, r)
  },
  swoosh(c, out, t, k, r) {
    const g = env(c, out, t, 0.05, 0.02, 0.18, 0.75)
    const f = filter(c, g, 'highpass', 900 * k, 0.8)
    f.frequency.exponentialRampToValueAtTime(6500 * k, t + 0.22)
    noise(c, f, t, 0.3, r)
  },
  impact(c, out, t, k, r) {
    thump(c, out, t, 160 * k, 42 * k, 0.4, 1)
    burst(c, out, t, 'lowpass', 1600 * k, 0.7, 0.16, 0.7, r)
    burst(c, out, t, 'highpass', 4000, 0.7, 0.03, 0.35, r)
  },
  boom(c, out, t, k, r) {
    thump(c, out, t, 90 * k, 28, 1.3, 1)
    const g = env(c, out, t, 0.005, 0.05, 1.1, 0.6)
    const f = filter(c, g, 'lowpass', 900 * k, 0.5)
    f.frequency.exponentialRampToValueAtTime(120, t + 1.1)
    noise(c, f, t, 1.2, r)
  },
  thud(c, out, t, k, r) {
    thump(c, out, t, 120 * k, 55 * k, 0.2, 0.9)
    burst(c, out, t, 'lowpass', 600 * k, 0.6, 0.06, 0.5, r)
  },
  pop(c, out, t, k) {
    const g = env(c, out, t, 0.001, 0.005, 0.07, 0.8)
    const o = osc(c, g, 'sine', 380 * k, t, 0.12)
    o.frequency.exponentialRampToValueAtTime(1250 * k, t + 0.05)
  },
  bubble(c, out, t, k) {
    const g = env(c, out, t, 0.003, 0.01, 0.12, 0.7)
    const o = osc(c, g, 'sine', 280 * k, t, 0.18)
    o.frequency.exponentialRampToValueAtTime(980 * k, t + 0.1)
    const lfo = osc(c, c.createGain(), 'sine', 32, t, 0.18)
    const d = c.createGain()
    d.gain.value = 40 * k
    lfo.disconnect()
    lfo.connect(d)
    d.connect(o.frequency)
  },
  click(c, out, t, k, r) {
    burst(c, out, t, 'highpass', 3200 * k, 0.8, 0.018, 0.6, r)
    tone(c, out, t, 'square', 2400 * k, 0.008, 0.15)
  },
  key(c, out, t, k, r) {
    const v = 0.85 + r() * 0.3
    burst(c, out, t, 'bandpass', 2600 * k * v, 2.5, 0.035, 0.75, r)
    tone(c, out, t, 'square', 1700 * k * v, 0.01, 0.12)
    thump(c, out, t, 240 * k, 120, 0.04, 0.35)
  },
  tick(c, out, t, k) {
    tone(c, out, t, 'sine', 2100 * k, 0.025, 0.55)
    tone(c, out, t, 'triangle', 4200 * k, 0.012, 0.2)
  },
  ding(c, out, t, k) {
    bell(c, out, t, 1318 * k, 1.1, 0.55, 2, 0.6)
    tone(c, out, t, 'sine', 2636 * k, 0.6, 0.15)
  },
  chime(c, out, t, k) {
    ;[1046, 1318, 1568, 2093].forEach((f, i) => bell(c, out, t + i * 0.075, f * k, 0.9, 0.32, 3.01, 0.9))
  },
  sparkle(c, out, t, k, r) {
    for (let i = 0; i < 9; i++) {
      const tt = t + r() * 0.45
      tone(c, out, tt, 'sine', (2400 + r() * 4200) * k, 0.12 + r() * 0.15, 0.12 + r() * 0.1)
    }
    const g = env(c, out, t, 0.05, 0.1, 0.35, 0.12)
    noise(c, filter(c, g, 'highpass', 8000, 0.7), t, 0.55, r)
  },
  magic(c, out, t, k, r) {
    const notes = [523, 659, 784, 988, 1175, 1568, 1976]
    notes.forEach((f, i) => bell(c, out, t + i * 0.055, f * k, 0.7, 0.22, 2.01, 0.5))
    const g = env(c, out, t, 0.25, 0.1, 0.5, 0.18)
    const f = filter(c, g, 'bandpass', 3000, 0.8)
    f.frequency.exponentialRampToValueAtTime(9000, t + 0.6)
    noise(c, f, t, 0.9, r)
  },
  riser(c, out, t, k, r) {
    const dur = 1.2
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.6, t + dur)
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.04)
    g.connect(out)
    const lp = filter(c, g, 'lowpass', 600, 2)
    lp.frequency.exponentialRampToValueAtTime(7000, t + dur)
    const o = osc(c, lp, 'sawtooth', 160 * k, t, dur)
    o.frequency.exponentialRampToValueAtTime(1100 * k, t + dur)
    const o2 = osc(c, lp, 'sawtooth', 163 * k, t, dur)
    o2.frequency.exponentialRampToValueAtTime(1112 * k, t + dur)
    const bp = filter(c, g, 'bandpass', 500, 1.2)
    bp.frequency.exponentialRampToValueAtTime(6000, t + dur)
    noise(c, bp, t, dur, r)
  },
  drop(c, out, t, k, r) {
    const g = env(c, out, t, 0.003, 0.05, 0.55, 0.9)
    const o = osc(c, g, 'sine', 700 * k, t, 0.7)
    o.frequency.exponentialRampToValueAtTime(38, t + 0.6)
    burst(c, out, t, 'lowpass', 800, 0.6, 0.25, 0.3, r)
  },
  glitch(c, out, t, k, r) {
    for (let i = 0; i < 7; i++) {
      const tt = t + i * 0.038 + r() * 0.015
      if (r() < 0.5) tone(c, out, tt, 'square', (200 + r() * 2400) * k, 0.025, 0.25)
      else burst(c, out, tt, 'bandpass', 800 + r() * 5000, 4, 0.025, 0.5, r)
    }
  },
  zap(c, out, t, k) {
    const g = env(c, out, t, 0.002, 0.01, 0.2, 0.5)
    const o = osc(c, filter(c, g, 'lowpass', 5000, 1), 'sawtooth', 1600 * k, t, 0.25)
    o.frequency.exponentialRampToValueAtTime(90, t + 0.2)
  },
  laser(c, out, t, k) {
    const g = env(c, out, t, 0.002, 0.02, 0.24, 0.35)
    const o = osc(c, g, 'square', 2200 * k, t, 0.3)
    o.frequency.exponentialRampToValueAtTime(220 * k, t + 0.25)
  },
  boing(c, out, t, k) {
    const g = env(c, out, t, 0.004, 0.05, 0.5, 0.7)
    const o = osc(c, g, 'triangle', 170 * k, t, 0.6)
    o.frequency.linearRampToValueAtTime(330 * k, t + 0.5)
    const lfo = c.createOscillator()
    lfo.frequency.value = 17
    const d = c.createGain()
    d.gain.setValueAtTime(90 * k, t)
    d.gain.exponentialRampToValueAtTime(2, t + 0.5)
    lfo.connect(d)
    d.connect(o.frequency)
    lfo.start(t)
    lfo.stop(t + 0.6)
  },
  stamp(c, out, t, k, r) {
    thump(c, out, t, 140 * k, 60, 0.22, 1)
    burst(c, out, t, 'bandpass', 900 * k, 1.2, 0.09, 0.8, r)
    burst(c, out, t + 0.004, 'highpass', 3000, 1, 0.02, 0.35, r)
  },
  cash(c, out, t, k, r) {
    burst(c, out, t, 'bandpass', 3500, 2, 0.04, 0.6, r)
    bell(c, out, t + 0.06, 2637 * k, 0.9, 0.35, 2.4, 0.4)
    bell(c, out, t + 0.06, 3136 * k, 0.9, 0.3, 2.4, 0.4)
    for (let i = 0; i < 5; i++) burst(c, out, t + 0.1 + i * 0.03, 'highpass', 6000, 1, 0.03, 0.15, r)
  },
  heartbeat(c, out, t, k) {
    thump(c, out, t, 70 * k, 40, 0.16, 1)
    thump(c, out, t + 0.22, 62 * k, 36, 0.2, 0.75)
  },
  shutter(c, out, t, k, r) {
    burst(c, out, t, 'bandpass', 1900 * k, 1.5, 0.03, 0.8, r)
    burst(c, out, t + 0.075, 'bandpass', 1400 * k, 1.5, 0.04, 0.65, r)
  },
  scratch(c, out, t, k, r) {
    const g = env(c, out, t, 0.01, 0.2, 0.12, 0.7)
    const f = filter(c, g, 'bandpass', 900 * k, 3)
    f.frequency.setValueAtTime(600 * k, t)
    f.frequency.linearRampToValueAtTime(2400 * k, t + 0.1)
    f.frequency.linearRampToValueAtTime(500 * k, t + 0.2)
    f.frequency.linearRampToValueAtTime(1800 * k, t + 0.3)
    noise(c, f, t, 0.35, r)
  },
  buzz(c, out, t, k) {
    const g = env(c, out, t, 0.01, 0.35, 0.12, 0.25)
    const trem = c.createGain()
    trem.gain.value = 0.6
    trem.connect(g)
    const lp = filter(c, trem, 'lowpass', 1800, 2)
    osc(c, lp, 'sawtooth', 110 * k, t, 0.5)
    osc(c, lp, 'square', 220 * k, t, 0.5)
    const lfo = c.createOscillator()
    lfo.frequency.value = 24
    const d = c.createGain()
    d.gain.value = 0.4
    lfo.connect(d)
    d.connect(trem.gain)
    lfo.start(t)
    lfo.stop(t + 0.55)
  },
  clap(c, out, t, k, r) {
    for (let i = 0; i < 3; i++) burst(c, out, t + i * 0.011, 'bandpass', 1400 * k, 1.1, 0.012, 0.6, r)
    burst(c, out, t + 0.033, 'bandpass', 1300 * k, 0.9, 0.16, 0.6, r)
  },
  kick(c, out, t, k) {
    thump(c, out, t, 150 * k, 48, 0.3, 1)
  },
  snare(c, out, t, k, r) {
    burst(c, out, t, 'highpass', 1200, 0.7, 0.17, 0.6, r)
    tone(c, out, t, 'triangle', 190 * k, 0.09, 0.5)
  },
  bass(c, out, t, k) {
    const g = env(c, out, t, 0.004, 0.1, 0.5, 0.85)
    const o = osc(c, g, 'sine', 62 * k, t, 0.7)
    o.frequency.setValueAtTime(90 * k, t)
    o.frequency.exponentialRampToValueAtTime(55 * k, t + 0.06)
    const g2 = env(c, out, t, 0.004, 0.05, 0.25, 0.15)
    osc(c, filter(c, g2, 'lowpass', 600, 1), 'sawtooth', 55 * k, t, 0.35)
  },
  notify(c, out, t, k) {
    bell(c, out, t, 880 * k, 0.35, 0.4, 2, 0.3)
    bell(c, out, t + 0.11, 1318 * k, 0.6, 0.4, 2, 0.3)
  },
  flip(c, out, t, k, r) {
    const g = env(c, out, t, 0.004, 0.01, 0.07, 0.6)
    const f = filter(c, g, 'bandpass', 900 * k, 1.6)
    f.frequency.exponentialRampToValueAtTime(3200 * k, t + 0.06)
    noise(c, f, t, 0.1, r)
    burst(c, out, t + 0.05, 'highpass', 2500, 1, 0.012, 0.3, r)
  },
  tape(c, out, t, k) {
    const g = env(c, out, t, 0.004, 0.25, 0.35, 0.5)
    const lp = filter(c, g, 'lowpass', 2200, 1)
    lp.frequency.exponentialRampToValueAtTime(150, t + 0.6)
    const o = osc(c, lp, 'sawtooth', 330 * k, t, 0.65)
    o.frequency.exponentialRampToValueAtTime(30, t + 0.6)
    const o2 = osc(c, lp, 'triangle', 440 * k, t, 0.65)
    o2.frequency.exponentialRampToValueAtTime(40, t + 0.6)
  },
  gong(c, out, t, k) {
    ;[1, 1.48, 2.09, 2.76, 3.41, 4.07].forEach((ratio, i) => tone(c, out, t, 'sine', 98 * k * ratio, 2.4 - i * 0.25, 0.32 / (i + 1), 0.01))
  },
  swell(c, out, t, k, r) {
    const dur = 0.9
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.4, t + dur)
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.05)
    g.connect(out)
    const lp = filter(c, g, 'lowpass', 400, 0.7)
    lp.frequency.exponentialRampToValueAtTime(5000, t + dur)
    ;[220, 277, 330, 440].forEach((f) => osc(c, lp, 'sawtooth', f * k, t, dur))
    noise(c, filter(c, g, 'highpass', 3000, 0.5), t, dur, r)
  },
  drumroll(c, out, t, k, r) {
    let tt = t
    for (let i = 0; i < 18; i++) {
      burst(c, out, tt, 'highpass', 1000, 0.7, 0.07, 0.25 + i * 0.02, r)
      tt += 0.075 - i * 0.0025
    }
    thump(c, out, tt, 130 * k, 50, 0.3, 0.9)
    burst(c, out, tt, 'highpass', 5000, 0.5, 0.9, 0.35, r)
  },
}

/** 播放一個音效到指定節點（gain：音量，semi：半音移調） */
export function playSfx(c: Ctx, out: AudioNode, id: SfxId, t: number, gain = 1, semi = 0, seed = 1) {
  const synth = SYNTHS[id]
  if (!synth) return
  const g = c.createGain()
  g.gain.value = gain
  g.connect(out)
  synth(c, g, Math.max(0, t), Math.pow(2, semi / 12), rng(seed))
}

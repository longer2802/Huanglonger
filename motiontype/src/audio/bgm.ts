import type { BgmId } from '../engine/types'
import { rng, SYNTHS, type Ctx } from './sfx'

/**
 * 背景配樂：即時合成的循環小節（鼓組＋貝斯＋和弦＋琶音），長度自動配合作品。
 * 樣式是純資料，新增風格只要加一筆設定。
 */
interface Style {
  label: string
  bpm: number
  swing?: number
  // 16 格節奏：x＝重拍、o＝輕拍、.＝休止
  kick?: string
  snare?: string
  hat?: string
  clap?: string
  /** 和弦進行（每小節一個，MIDI 根音＋和弦型態） */
  chords: [number, 'maj' | 'min' | 'sus' | 'maj7' | 'min7' | 'pow'][]
  bass?: { wave: OscillatorType; pattern: string; cutoff: number }
  pad?: { wave: OscillatorType; cutoff: number; gain: number; attack: number }
  arp?: { wave: OscillatorType; pattern: string; octave: number; gain: number; cutoff: number }
  crackle?: number
  drone?: boolean
}

const S = (s: string) => s.replace(/\s/g, '')

export const BGM: Record<Exclude<BgmId, 'none'>, Style> = {
  hype: {
    label: '熱血節奏',
    bpm: 128,
    kick: S('x...x...x...x...'),
    hat: S('..o...o...o...o.'),
    clap: S('....x.......x...'),
    chords: [[57, 'min'], [53, 'maj'], [48, 'maj'], [55, 'maj']],
    bass: { wave: 'sawtooth', pattern: S('..x...x...x...x.'), cutoff: 700 },
    pad: { wave: 'sawtooth', cutoff: 1400, gain: 0.05, attack: 0.05 },
    arp: { wave: 'square', pattern: S('x.x.x.x.x.x.x.x.'), octave: 2, gain: 0.04, cutoff: 3000 },
  },
  lofi: {
    label: 'Lo-fi 溫暖',
    bpm: 82,
    swing: 0.14,
    kick: S('x.....x...x.....'),
    snare: S('....x.......x...'),
    hat: S('o.o.o.o.o.o.o.o.'),
    chords: [[50, 'min7'], [55, 'maj7'], [48, 'maj7'], [57, 'min7']],
    bass: { wave: 'sine', pattern: S('x.......x.......'), cutoff: 400 },
    pad: { wave: 'triangle', cutoff: 1100, gain: 0.08, attack: 0.04 },
    crackle: 0.05,
  },
  cinematic: {
    label: '電影史詩',
    bpm: 70,
    kick: S('x.......x.......'),
    chords: [[38, 'min'], [34, 'maj'], [41, 'maj'], [36, 'maj']],
    pad: { wave: 'sawtooth', cutoff: 900, gain: 0.07, attack: 0.6 },
    bass: { wave: 'sine', pattern: S('x...............'), cutoff: 200 },
    drone: true,
  },
  tech: {
    label: '科技感',
    bpm: 118,
    kick: S('x...x...x...x...'),
    hat: S('oooooooooooooooo'),
    snare: S('....x.......x...'),
    chords: [[52, 'min'], [48, 'maj'], [55, 'maj'], [50, 'min']],
    bass: { wave: 'square', pattern: S('x.x.x.x.x.x.x.x.'), cutoff: 500 },
    arp: { wave: 'square', pattern: S('xxxxxxxxxxxxxxxx'), octave: 2, gain: 0.035, cutoff: 2400 },
  },
  cute: {
    label: '可愛輕快',
    bpm: 112,
    kick: S('x.......x.......'),
    snare: S('....o.......o...'),
    hat: S('..o...o...o...o.'),
    chords: [[60, 'maj'], [57, 'min'], [53, 'maj'], [55, 'maj']],
    bass: { wave: 'triangle', pattern: S('x...x...x...x...'), cutoff: 900 },
    arp: { wave: 'triangle', pattern: S('x.x.x.x.x.x.x.x.'), octave: 2, gain: 0.07, cutoff: 5000 },
  },
  news: {
    label: '新聞快報',
    bpm: 100,
    kick: S('x..x..x...x.....'),
    hat: S('oooooooooooooooo'),
    chords: [[50, 'min'], [50, 'min'], [46, 'maj'], [48, 'maj']],
    bass: { wave: 'sawtooth', pattern: S('x.xxx.xxx.xxx.xx'), cutoff: 500 },
    pad: { wave: 'square', cutoff: 1800, gain: 0.035, attack: 0.01 },
  },
  chill: {
    label: '放鬆質感',
    bpm: 92,
    kick: S('x.......x.......'),
    hat: S('..o...o...o...o.'),
    chords: [[53, 'maj7'], [57, 'min7'], [50, 'min7'], [55, 'sus']],
    pad: { wave: 'sine', cutoff: 1500, gain: 0.08, attack: 0.25 },
    arp: { wave: 'sine', pattern: S('x...x.x...x.x...'), octave: 2, gain: 0.06, cutoff: 4000 },
  },
  drama: {
    label: '懸疑緊張',
    bpm: 60,
    kick: S('x..x............'),
    chords: [[40, 'min'], [41, 'maj'], [40, 'min'], [39, 'maj']],
    pad: { wave: 'sawtooth', cutoff: 600, gain: 0.07, attack: 0.4 },
    bass: { wave: 'sine', pattern: S('x...............'), cutoff: 180 },
    drone: true,
  },
  retro: {
    label: '復古電玩',
    bpm: 140,
    kick: S('x...x...x...x...'),
    snare: S('....x.......x...'),
    hat: S('o.o.o.o.o.o.o.o.'),
    chords: [[60, 'maj'], [55, 'maj'], [57, 'min'], [53, 'maj']],
    bass: { wave: 'square', pattern: S('x.x.x.x.x.x.x.x.'), cutoff: 3000 },
    arp: { wave: 'square', pattern: S('xxxxxxxxxxxxxxxx'), octave: 1, gain: 0.04, cutoff: 6000 },
  },
  trap: {
    label: '嘻哈重低音',
    bpm: 140,
    kick: S('x......x..x.....'),
    snare: S('........x.......'),
    hat: S('xxxxxxxxxxxxxxxx'),
    chords: [[49, 'min'], [49, 'min'], [45, 'maj'], [47, 'maj']],
    bass: { wave: 'sine', pattern: S('x......x..x.....'), cutoff: 300 },
    pad: { wave: 'triangle', cutoff: 1200, gain: 0.04, attack: 0.1 },
  },
  luxury: {
    label: '精品質感',
    bpm: 96,
    swing: 0.1,
    kick: S('x.......x.......'),
    hat: S('..o...o...o...o.'),
    chords: [[50, 'min7'], [55, 'maj7'], [52, 'min7'], [57, 'maj7']],
    pad: { wave: 'triangle', cutoff: 2200, gain: 0.07, attack: 0.02 },
    bass: { wave: 'sine', pattern: S('x.....x.........'), cutoff: 300 },
  },
  variety: {
    label: '綜藝歡樂',
    bpm: 150,
    kick: S('x...x...x...x...'),
    snare: S('..x...x...x...x.'),
    hat: S('oooooooooooooooo'),
    chords: [[60, 'maj'], [65, 'maj'], [67, 'maj'], [60, 'maj']],
    bass: { wave: 'triangle', pattern: S('x...x...x...x...'), cutoff: 1200 },
    pad: { wave: 'square', cutoff: 2500, gain: 0.03, attack: 0.005 },
  },
}

const SHAPES: Record<string, number[]> = { maj: [0, 4, 7], min: [0, 3, 7], sus: [0, 5, 7], maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10], pow: [0, 7, 12] }
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

function voice(c: Ctx, out: AudioNode, wave: OscillatorType, f: number, t: number, dur: number, gain: number, cutoff: number, attack = 0.005) {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(gain, t + attack)
  g.gain.setValueAtTime(gain, t + Math.max(attack, dur - 0.05))
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08)
  g.connect(out)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = cutoff
  lp.connect(g)
  const o = c.createOscillator()
  o.type = wave
  o.frequency.value = f
  o.connect(lp)
  o.start(t)
  o.stop(t + dur + 0.12)
}

/** 在 [0, duration] 秒內排好整段配樂 */
export function scheduleBgm(c: Ctx, out: AudioNode, id: BgmId, duration: number, bpm?: number, seed = 7) {
  if (id === 'none') return
  const s = BGM[id]
  if (!s) return
  const r = rng(seed)
  const beat = 60 / (bpm || s.bpm)
  const sx = beat / 4
  const steps = Math.ceil(duration / sx)
  const drums = c.createGain()
  drums.gain.value = 0.55
  drums.connect(out)
  for (let i = 0; i < steps; i++) {
    const pos = i % 16
    const bar = Math.floor(i / 16)
    const t = i * sx + (pos % 2 === 1 ? (s.swing ?? 0) * sx : 0)
    if (t >= duration) break
    const [root, shape] = s.chords[bar % s.chords.length]
    const notes = SHAPES[shape].map((n) => root + n)
    const hit = (pat: string | undefined) => pat?.[pos]
    const k = hit(s.kick)
    if (k && k !== '.') SYNTHS.kick(c, gain(c, drums, k === 'x' ? 0.9 : 0.5), t, 1, r)
    const sn = hit(s.snare)
    if (sn && sn !== '.') SYNTHS.snare(c, gain(c, drums, sn === 'x' ? 0.55 : 0.3), t, 1, r)
    const cl = hit(s.clap)
    if (cl && cl !== '.') SYNTHS.clap(c, gain(c, drums, 0.5), t, 1, r)
    const hh = hit(s.hat)
    if (hh && hh !== '.') SYNTHS.click(c, gain(c, drums, hh === 'x' ? 0.35 : 0.2), t, 1.6, r)
    if (s.bass && s.bass.pattern[pos] === 'x') voice(c, out, s.bass.wave, hz(root - 12), t, sx * 1.8, 0.22, s.bass.cutoff)
    if (s.arp && s.arp.pattern[pos] === 'x') voice(c, out, s.arp.wave, hz(notes[pos % notes.length] + 12 * s.arp.octave), t, sx * 0.9, s.arp.gain, s.arp.cutoff)
    if (pos === 0) {
      const barDur = Math.min(sx * 16, duration - t)
      if (s.pad) for (const n of notes) voice(c, out, s.pad.wave, hz(n), t, barDur, s.pad.gain, s.pad.cutoff, s.pad.attack)
      if (s.drone) voice(c, out, 'sawtooth', hz(root - 24), t, barDur, 0.09, 220, 0.4)
    }
  }
  if (s.crackle) {
    for (let i = 0; i < duration * 14; i++) SYNTHS.click(c, gain(c, out, s.crackle * (0.3 + r())), r() * duration, 0.6 + r(), r)
  }
}

function gain(c: Ctx, out: AudioNode, v: number) {
  const g = c.createGain()
  g.gain.value = v
  g.connect(out)
  return g
}

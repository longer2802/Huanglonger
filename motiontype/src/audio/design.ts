import { timing } from '../engine/anim'
import { graphemes } from '../engine/layout'
import { uid } from '../engine/math'
import type { AnimType, BgmId, CueOn, Layer, Project, SfxId, SoundCue, SoundKit, SoundTrack } from '../engine/types'

/** 音效清單（中文名稱與分類，給選單用） */
export const SFX_INFO: Record<SfxId, { label: string; group: '轉場' | '撞擊' | '輕巧' | '亮點' | '特效' | '節奏' }> = {
  whoosh: { label: '咻～飛入', group: '轉場' },
  swoosh: { label: '刷～快閃', group: '轉場' },
  riser: { label: '上升張力', group: '轉場' },
  swell: { label: '漸強鋪陳', group: '轉場' },
  drop: { label: '下墜', group: '轉場' },
  tape: { label: '卡帶停止', group: '轉場' },
  impact: { label: '重擊', group: '撞擊' },
  boom: { label: '低音爆炸', group: '撞擊' },
  thud: { label: '悶響', group: '撞擊' },
  stamp: { label: '蓋章', group: '撞擊' },
  gong: { label: '鑼聲', group: '撞擊' },
  heartbeat: { label: '心跳', group: '撞擊' },
  pop: { label: '啵', group: '輕巧' },
  bubble: { label: '泡泡', group: '輕巧' },
  click: { label: '喀', group: '輕巧' },
  key: { label: '打字鍵', group: '輕巧' },
  tick: { label: '滴答', group: '輕巧' },
  flip: { label: '翻牌', group: '輕巧' },
  shutter: { label: '快門', group: '輕巧' },
  ding: { label: '叮', group: '亮點' },
  chime: { label: '風鈴', group: '亮點' },
  sparkle: { label: '閃亮', group: '亮點' },
  magic: { label: '魔法', group: '亮點' },
  notify: { label: '通知', group: '亮點' },
  cash: { label: '收銀機', group: '亮點' },
  glitch: { label: '故障雜訊', group: '特效' },
  zap: { label: '電流', group: '特效' },
  laser: { label: '雷射', group: '特效' },
  boing: { label: '彈簧', group: '特效' },
  scratch: { label: '刷碟', group: '特效' },
  buzz: { label: '霓虹嗡嗡', group: '特效' },
  clap: { label: '拍手', group: '節奏' },
  kick: { label: '大鼓', group: '節奏' },
  snare: { label: '小鼓', group: '節奏' },
  bass: { label: '808 重低音', group: '節奏' },
  drumroll: { label: '鼓聲滾奏', group: '節奏' },
}

export const BGM_LABELS: Record<BgmId, string> = {
  none: '不要配樂',
  hype: '熱血節奏',
  lofi: 'Lo-fi 溫暖',
  cinematic: '電影史詩',
  tech: '科技感',
  cute: '可愛輕快',
  news: '新聞快報',
  chill: '放鬆質感',
  drama: '懸疑緊張',
  retro: '復古電玩',
  trap: '嘻哈重低音',
  luxury: '精品質感',
  variety: '綜藝歡樂',
}

export const ON_LABELS: Record<CueOn, string> = { enter: '進場', chars: '逐字', idle: '停留開始', exit: '退場', emphasis: '關鍵字' }

/** 一個動畫觸發的聲音：hit＝在進場動畫的哪個時間點（0~1），例如重砸要在「落地」那一刻響 */
interface Rule {
  sfx: SfxId
  on?: CueOn
  gain?: number
  pitch?: number
  hit?: number
}

interface KitDef {
  label: string
  desc: string
  bgm: BgmId
  /** 依進場動畫配音 */
  enter: Partial<Record<AnimType, Rule[]>>
  /** 沒有特別指定的進場動畫 */
  fallback: Rule[]
  emphasis: Rule[]
  exit?: Rule[]
  /** 開場前導（例如電影氛圍先來一段上升音） */
  intro?: Rule[]
}

const R = (sfx: SfxId, extra: Partial<Rule> = {}): Rule => ({ sfx, ...extra })

/** 共用的「動畫 → 聲音」對應，各氛圍組再覆寫自己的味道 */
const BASE: Partial<Record<AnimType, Rule[]>> = {
  slam: [R('impact', { hit: 0.9 })],
  stamp: [R('stamp', { hit: 0.85 })],
  burst: [R('impact', { hit: 0.25 }), R('sparkle', { gain: 0.5, hit: 0.3 })],
  zoom: [R('whoosh', { gain: 0.7 })],
  zoomOut: [R('whoosh', { gain: 0.7 })],
  slideLeft: [R('swoosh')],
  slideRight: [R('swoosh')],
  slideUp: [R('swoosh')],
  slideDown: [R('swoosh')],
  fadeIn: [R('swell', { gain: 0.5 })],
  blurIn: [R('swell', { gain: 0.5 })],
  rise: [R('whoosh', { gain: 0.6 })],
  mask: [R('swoosh', { gain: 0.8 })],
  popChars: [R('pop', { on: 'chars', gain: 0.55 })],
  typewriter: [R('key', { on: 'chars', gain: 0.6 })],
  revealChars: [R('tick', { on: 'chars', gain: 0.35 })],
  lines: [R('swoosh', { on: 'chars', gain: 0.6 })],
  flip: [R('flip', { on: 'chars', gain: 0.55 })],
  flip3d: [R('flip', { gain: 0.9 })],
  bounce: [R('boing', { gain: 0.7 })],
  jelly: [R('boing', { gain: 0.6 })],
  spin: [R('whoosh', { gain: 0.6 })],
  glitch: [R('glitch')],
  neon: [R('buzz')],
  blink: [R('buzz', { gain: 0.6 })],
  countUp: [R('tick', { on: 'chars', gain: 0.4 }), R('ding', { hit: 1 })],
  scatter: [R('sparkle', { gain: 0.7 })],
  tracking: [R('swell', { gain: 0.6 })],
  shake: [R('thud')],
  wave: [R('bubble', { gain: 0.6 })],
  swing: [R('whoosh', { gain: 0.5 })],
  float: [R('chime', { gain: 0.4 })],
  ghost: [R('whoosh', { gain: 0.6 })],
  underline: [R('swoosh', { gain: 0.6 })],
}

export const KITS: Record<SoundKit, KitDef> = {
  variety: {
    label: '綜藝爆笑',
    desc: '重擊、鼓聲、彈簧聲，台灣綜藝節目字卡的熱鬧感',
    bgm: 'variety',
    enter: { ...BASE, slam: [R('impact', { hit: 0.9 }), R('kick', { hit: 0.9, gain: 0.7 })], burst: [R('boom', { hit: 0.25 }), R('clap', { gain: 0.6, hit: 0.4 })], bounce: [R('boing')], jelly: [R('boing')] },
    fallback: [R('pop')],
    emphasis: [R('impact', { gain: 1 }), R('cash', { gain: 0.5 })],
  },
  pop: {
    label: '短影音輕快',
    desc: '啵、刷、叮，口播字幕跳出來的節奏感',
    bgm: 'hype',
    enter: { ...BASE, slam: [R('thud', { hit: 0.9 }), R('pop', { hit: 0.9, pitch: 3 })] },
    fallback: [R('swoosh', { gain: 0.7 })],
    emphasis: [R('pop', { gain: 0.9, pitch: 5 }), R('ding', { gain: 0.4 })],
  },
  cinematic: {
    label: '電影史詩',
    desc: '上升張力、低音爆炸、鑼聲，像電影片頭一樣有份量',
    bgm: 'cinematic',
    enter: { ...BASE, slam: [R('boom', { hit: 0.9 })], fadeIn: [R('swell')], blurIn: [R('swell')], tracking: [R('riser', { hit: -0.6 }), R('boom', { hit: 1 })], mask: [R('whoosh')], zoom: [R('whoosh')], stamp: [R('gong', { hit: 0.85, gain: 0.8 })] },
    fallback: [R('whoosh')],
    emphasis: [R('boom', { gain: 0.9 })],
    intro: [R('riser', { gain: 0.7 })],
  },
  tech: {
    label: '科技未來',
    desc: '故障雜訊、電流、雷射，科技開箱與 AI 主題',
    bgm: 'tech',
    enter: { ...BASE, slam: [R('zap', { hit: 0.9 }), R('thud', { hit: 0.9 })], typewriter: [R('key', { on: 'chars', gain: 0.5 })], revealChars: [R('click', { on: 'chars', gain: 0.4 })], fadeIn: [R('laser', { gain: 0.5 })], zoom: [R('zap')] },
    fallback: [R('glitch', { gain: 0.7 })],
    emphasis: [R('zap'), R('bass', { gain: 0.7 })],
  },
  cute: {
    label: '可愛療癒',
    desc: '泡泡、彈簧、風鈴，親子、寵物、甜點主題',
    bgm: 'cute',
    enter: { ...BASE, slam: [R('boing', { hit: 0.8 })], popChars: [R('bubble', { on: 'chars', gain: 0.5 })], fadeIn: [R('chime', { gain: 0.6 })], zoom: [R('pop')], stamp: [R('boing', { hit: 0.8 })] },
    fallback: [R('bubble')],
    emphasis: [R('sparkle'), R('pop', { pitch: 7 })],
  },
  clean: {
    label: '簡約專業',
    desc: '輕柔的刷聲與點擊，商務簡報、知識型頻道',
    bgm: 'chill',
    enter: { ...BASE, slam: [R('thud', { hit: 0.9, gain: 0.7 })], popChars: [R('click', { on: 'chars', gain: 0.35 })], bounce: [R('pop', { gain: 0.5 })], jelly: [R('pop', { gain: 0.5 })], burst: [R('thud', { hit: 0.3 })] },
    fallback: [R('swoosh', { gain: 0.55 })],
    emphasis: [R('ding', { gain: 0.5 })],
  },
  hype: {
    label: '熱血促銷',
    desc: '808 重低音、收銀機、爆炸，限時優惠與開幕',
    bgm: 'trap',
    enter: { ...BASE, slam: [R('impact', { hit: 0.9 }), R('bass', { hit: 0.9, gain: 0.8 })], stamp: [R('stamp', { hit: 0.85 }), R('cash', { gain: 0.5, hit: 1 })], burst: [R('boom', { hit: 0.25 })] },
    fallback: [R('swoosh')],
    emphasis: [R('cash'), R('bass', { gain: 0.8 })],
  },
  soft: {
    label: '日系溫柔',
    desc: '風鈴、輕敲、漸強，質感生活與手作',
    bgm: 'lofi',
    enter: { ...BASE, slam: [R('thud', { hit: 0.9, gain: 0.5 })], popChars: [R('tick', { on: 'chars', gain: 0.3 })], fadeIn: [R('chime', { gain: 0.5 })], blurIn: [R('chime', { gain: 0.5 })], stamp: [R('thud', { hit: 0.85, gain: 0.6 })] },
    fallback: [R('chime', { gain: 0.45 })],
    emphasis: [R('chime', { gain: 0.6 })],
  },
  retro: {
    label: '復古電玩',
    desc: '8-bit 雷射、刷碟、卡帶，Y2K 與遊戲實況',
    bgm: 'retro',
    enter: { ...BASE, slam: [R('laser', { hit: 0.9 }), R('thud', { hit: 0.9 })], popChars: [R('laser', { on: 'chars', gain: 0.3, pitch: 7 })], zoom: [R('scratch')], fadeIn: [R('tape', { gain: 0.5 })] },
    fallback: [R('laser', { gain: 0.6 })],
    emphasis: [R('scratch'), R('impact', { gain: 0.6 })],
  },
  luxury: {
    label: '精品質感',
    desc: '鑼聲、閃亮、漸強，精品、美妝與高級感品牌',
    bgm: 'luxury',
    enter: { ...BASE, slam: [R('gong', { hit: 0.9, gain: 0.7 })], fadeIn: [R('sparkle', { gain: 0.6 })], blurIn: [R('sparkle', { gain: 0.6 })], tracking: [R('swell'), R('sparkle', { hit: 1, gain: 0.6 })], mask: [R('sparkle', { gain: 0.5 })] },
    fallback: [R('sparkle', { gain: 0.55 })],
    emphasis: [R('sparkle'), R('ding', { gain: 0.4 })],
  },
}

export const KIT_ORDER: SoundKit[] = ['variety', 'pop', 'cinematic', 'tech', 'cute', 'clean', 'hype', 'soft', 'retro', 'luxury']

/** hit 的時間點存在 offset：負數＝提前（例如上升音在重砸之前就開始） */
function ruleOffset(r: Rule, enterDur: number) {
  if (r.hit === undefined) return 0
  if (r.hit < 0) return Math.round(r.hit * 1000)
  return Math.round(r.hit * enterDur)
}

function layerTiming(l: Layer, p: Project) {
  const end = l.end > 0 ? Math.min(l.end, p.duration) : p.duration
  const dur = Math.max(1, end - l.start)
  const text = l.kind === 'text' ? l.text : ''
  const n = Math.max(1, graphemes(text.replace(/\n/g, '')).length)
  const lines = Math.max(1, text.split('\n').length)
  return { tm: timing(l.anim, l.kind === 'text' ? n : 1, lines, dur), n, lines, start: l.start }
}

/** 依目前圖層的動畫自動配音效（綁定到圖層，之後改時間或排版聲音會跟著走） */
export function autoCues(p: Project, kit: SoundKit): SoundCue[] {
  const def = KITS[kit]
  const cues: SoundCue[] = []
  const visible = p.layers.filter((l) => l.visible && !(l.kind === 'text' && !l.text.trim()))
  // 形狀太多時只配前兩個，避免吵雜
  let shapes = 0
  for (const l of visible) {
    if (l.kind === 'shape') {
      if (l.anim.enter.type === 'none' || shapes >= 2) continue
      shapes++
    }
    const type = l.anim.enter.type
    if (type !== 'none') {
      const { tm } = layerTiming(l, p)
      const rules = def.enter[type] ?? BASE[type] ?? def.fallback
      for (const r of rules) {
        const on: CueOn = r.on ?? 'enter'
        cues.push({ id: uid(), sfx: r.sfx, gain: (r.gain ?? 1) * (l.kind === 'shape' ? 0.6 : 1), pitch: r.pitch, layer: l.id, on, offset: on === 'chars' ? Math.round(tm.enterDur * 0.15) : ruleOffset(r, tm.enterDur) })
      }
    }
    if (l.kind === 'text' && l.emphasis?.some((e) => e.anim && e.anim !== 'none')) {
      for (const r of def.emphasis) cues.push({ id: uid(), sfx: r.sfx, gain: r.gain ?? 1, pitch: r.pitch, layer: l.id, on: 'emphasis', offset: 0 })
    }
    if (def.exit && l.anim.exit.type !== 'none') for (const r of def.exit) cues.push({ id: uid(), sfx: r.sfx, gain: r.gain ?? 0.6, layer: l.id, on: 'exit', offset: 0 })
  }
  if (def.intro) for (const r of def.intro) cues.push({ id: uid(), sfx: r.sfx, gain: r.gain ?? 1, at: 0 })
  return dedupe(cues, p)
}

/** 同一個聲音在 60ms 內重複觸發只留一個（多個圖層同時進場時不會疊成噪音） */
function dedupe(cues: SoundCue[], p: Project): SoundCue[] {
  const seen: { sfx: SfxId; t: number }[] = []
  return cues.filter((c) => {
    if (c.on === 'chars') return true
    const t = resolveCue(c, p)[0]?.t
    if (t === undefined) return true
    if (seen.some((s) => s.sfx === c.sfx && Math.abs(s.t - t) < 60)) return false
    seen.push({ sfx: c.sfx, t })
    return true
  })
}

export interface SoundEvent {
  sfx: SfxId
  t: number // ms
  gain: number
  pitch: number
  seed: number
}

const MAX_CHAR_HITS = 40

/** 把一個音效提示換算成實際的播放時間（逐字的會展開成每個字一聲） */
export function resolveCue(c: SoundCue, p: Project): SoundEvent[] {
  const base = { sfx: c.sfx, gain: c.gain, pitch: c.pitch ?? 0 }
  if (!c.layer) return [{ ...base, t: c.at ?? 0, seed: 1 }]
  const l = p.layers.find((x) => x.id === c.layer)
  if (!l || !l.visible || (l.kind === 'text' && !l.text.trim())) return []
  const { tm, n, lines, start } = layerTiming(l, p)
  const off = c.offset ?? 0
  const t0 = start + tm.enterStart
  switch (c.on ?? 'enter') {
    case 'chars': {
      const units = l.anim.enter.type === 'lines' ? lines : n
      const count = Math.min(units, MAX_CHAR_HITS)
      const step = units > MAX_CHAR_HITS ? (tm.stagger * units) / MAX_CHAR_HITS : tm.stagger
      if (tm.stagger <= 0) return [{ ...base, t: t0 + off, seed: 1 }]
      return Array.from({ length: count }, (_, i) => ({ ...base, t: t0 + off + i * step, gain: base.gain * (count > 12 ? 0.8 : 1), pitch: base.pitch + ((i * 7) % 5) * 0.4 - 0.8, seed: i + 1 }))
    }
    case 'idle':
      return [{ ...base, t: start + tm.idleStart + off, seed: 1 }]
    case 'exit':
      return [{ ...base, t: start + tm.exitStart + off, seed: 1 }]
    case 'emphasis': {
      const e = l.kind === 'text' ? l.emphasis?.find((x) => x.anim && x.anim !== 'none') : undefined
      return [{ ...base, t: t0 + (e?.delay ?? 400) + 520 * 0.85 + off, seed: 1 }]
    }
    default:
      return [{ ...base, t: t0 + off, seed: 1 }]
  }
}

/** 整個作品的所有音效事件（依時間排序，超出作品長度的丟掉） */
export function soundEvents(p: Project): SoundEvent[] {
  const s = p.sound
  if (!s || !s.enabled) return []
  return s.cues
    .flatMap((c) => resolveCue(c, p))
    .map((e) => ({ ...e, t: Math.max(0, e.t) }))
    .filter((e) => e.t < p.duration)
    .sort((a, b) => a.t - b.t)
}

/** 建立一條新的音軌（套用模板或第一次開啟音效時） */
export function makeSound(p: Project, kit: SoundKit, bgm: BgmId = KITS[kit].bgm, extra: Partial<SoundTrack> = {}): SoundTrack {
  return { enabled: true, volume: 0.9, kit, bgm, bgmVolume: 0.45, cues: autoCues(p, kit), ...extra }
}

/** 音軌的「指紋」：只有會影響聲音的內容改變時才重新合成 */
export function soundKey(p: Project): string {
  const s = p.sound
  if (!s || !s.enabled) return 'off'
  const ev = soundEvents(p)
  return JSON.stringify([p.duration, s.volume, s.bgm, s.bgmVolume, s.bpm, s.upload, ev.map((e) => [e.sfx, Math.round(e.t), +e.gain.toFixed(2), +e.pitch.toFixed(2), e.seed])])
}

import { clamp, ease, EASINGS, lerp, rand } from './math'
import type { AnimSpec, AnimStep, AnimType } from './types'

/** 某一刻某個字（或整個圖層）的變形 */
export interface Fx {
  dx: number
  dy: number
  sx: number
  sy: number
  rot: number // 度
  alpha: number
  skew: number
  reveal: number // 0~1 由左往右露出（遮罩揭露）
  blur: number
  hue: number // 色相偏移（逐字變色）
  glow: number // 發光倍率
  scramble: number // >0 時顯示亂數字元（翻牌）
  underline: number // 0~1 底線掃過
}

export const ID: Fx = { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, alpha: 1, skew: 0, reveal: 1, blur: 0, hue: 0, glow: 1, scramble: 0, underline: 0 }

export function combine(a: Fx, b: Fx): Fx {
  return {
    dx: a.dx + b.dx,
    dy: a.dy + b.dy,
    sx: a.sx * b.sx,
    sy: a.sy * b.sy,
    rot: a.rot + b.rot,
    alpha: a.alpha * b.alpha,
    skew: a.skew + b.skew,
    reveal: Math.min(a.reveal, b.reveal),
    blur: Math.max(a.blur, b.blur),
    hue: a.hue + b.hue,
    glow: Math.max(a.glow, b.glow),
    scramble: Math.max(a.scramble, b.scramble),
    underline: Math.max(a.underline, b.underline),
  }
}

export interface AnimInfo {
  label: string
  phase: ('enter' | 'idle' | 'exit')[]
  perChar?: boolean // 預設逐字
  ease?: AnimStep['ease']
}

/** 30 種以上動畫的中文名稱與適用階段 */
export const ANIMS: Record<AnimType, AnimInfo> = {
  none: { label: '無', phase: ['enter', 'idle', 'exit'] },
  fadeIn: { label: '淡入', phase: ['enter'] },
  fadeOut: { label: '淡出', phase: ['exit'] },
  slideLeft: { label: '左滑進場', phase: ['enter', 'exit'] },
  slideRight: { label: '右滑進場', phase: ['enter', 'exit'] },
  slideUp: { label: '上滑進場', phase: ['enter', 'exit'] },
  slideDown: { label: '下滑進場', phase: ['enter', 'exit'] },
  bounce: { label: '彈跳', phase: ['enter', 'idle'], ease: 'bounceOut' },
  popChars: { label: '逐字彈出', phase: ['enter'], perChar: true, ease: 'backOut' },
  slam: { label: '重砸', phase: ['enter'], ease: 'easeIn' },
  shake: { label: '抖動', phase: ['idle', 'enter'] },
  heartbeat: { label: '心跳', phase: ['idle'] },
  zoom: { label: '放大縮小', phase: ['enter', 'idle', 'exit'], ease: 'backOut' },
  typewriter: { label: '打字機', phase: ['enter'], perChar: true, ease: 'linear' },
  revealChars: { label: '逐字顯示', phase: ['enter'], perChar: true },
  colorCycle: { label: '逐字變色', phase: ['idle'], perChar: true },
  wave: { label: '波浪', phase: ['idle', 'enter'], perChar: true },
  flip: { label: '翻牌', phase: ['enter', 'idle'], perChar: true, ease: 'easeOut' },
  spin: { label: '旋轉', phase: ['enter', 'idle', 'exit'] },
  jelly: { label: '果凍', phase: ['enter', 'idle'], ease: 'elasticOut' },
  blink: { label: '閃爍', phase: ['idle', 'enter'] },
  neon: { label: '霓虹呼吸', phase: ['idle'] },
  ghost: { label: '殘影', phase: ['enter', 'idle'] },
  mask: { label: '遮罩揭露', phase: ['enter', 'exit'], ease: 'easeInOut' },
  lines: { label: '逐行進場', phase: ['enter'], perChar: true },
  countUp: { label: '數字捲動', phase: ['enter'] },
  stamp: { label: '印章落下', phase: ['enter'], ease: 'easeIn' },
  burst: { label: '漫畫爆炸', phase: ['enter'], ease: 'elasticOut' },
  flip3d: { label: '立體翻轉', phase: ['enter', 'idle', 'exit'], ease: 'backOut' },
  emphasis: { label: '關鍵字強調', phase: ['idle'] },
  underline: { label: '下畫線掃過', phase: ['enter', 'idle'] },
  zoomOut: { label: '縮小消失', phase: ['exit'] },
  float: { label: '漂浮', phase: ['idle'] },
  scatter: { label: '碎字聚合', phase: ['enter', 'exit'], perChar: true },
  rise: { label: '逐字上升', phase: ['enter'], perChar: true },
  blurIn: { label: '模糊對焦', phase: ['enter', 'exit'] },
  swing: { label: '搖擺', phase: ['idle', 'enter'] },
  tracking: { label: '字距收合', phase: ['enter', 'exit'] },
  glitch: { label: '故障閃動', phase: ['enter', 'idle'] },
}

export const ENTER_TYPES = (Object.keys(ANIMS) as AnimType[]).filter((k) => ANIMS[k].phase.includes('enter'))
export const IDLE_TYPES = (Object.keys(ANIMS) as AnimType[]).filter((k) => ANIMS[k].phase.includes('idle'))
export const EXIT_TYPES = (Object.keys(ANIMS) as AnimType[]).filter((k) => ANIMS[k].phase.includes('exit'))

export interface GlyphCtx {
  i: number // 字索引
  line: number
  n: number // 總字數
  x: number // 字相對圖層中心的位置（用於字距收合）
  size: number // 字級
  W: number
  H: number
  seed: number
  emph: boolean
}

/** 進場動畫：p 從 0（剛開始）到 1（定位）。p=1 時一定是原狀 */
export function enterFx(type: AnimType, raw: number, st: AnimStep, g: GlyphCtx, tMs: number): Fx {
  const k = st.intensity ?? 1
  const e = ease(st.ease ?? ANIMS[type]?.ease, raw)
  const f: Fx = { ...ID }
  if (raw >= 1 && type !== 'flip') return f
  const D = Math.min(g.W, g.H)
  switch (type) {
    case 'none':
      break
    case 'fadeIn':
    case 'countUp':
      f.alpha = e
      break
    case 'slideLeft':
      f.dx = (1 - e) * D * 0.5 * k
      f.alpha = clamp(raw * 2.5)
      break
    case 'slideRight':
      f.dx = -(1 - e) * D * 0.5 * k
      f.alpha = clamp(raw * 2.5)
      break
    case 'slideUp':
      f.dy = (1 - e) * D * 0.4 * k
      f.alpha = clamp(raw * 2.5)
      break
    case 'slideDown':
      f.dy = -(1 - e) * D * 0.4 * k
      f.alpha = clamp(raw * 2.5)
      break
    case 'bounce': {
      f.dy = -(1 - EASINGS.bounceOut(raw)) * D * 0.45 * k
      f.alpha = clamp(raw * 4)
      break
    }
    case 'popChars':
    case 'zoom':
      f.sx = f.sy = Math.max(0, EASINGS.backOut(raw) * (type === 'popChars' ? 1 : 1))
      f.alpha = clamp(raw * 3)
      break
    case 'slam': {
      // 從畫面外巨大字體砸下來，再回彈一點
      const big = 1 + 2.2 * k
      if (raw < 0.62) {
        const t = EASINGS.easeIn(raw / 0.62)
        f.sx = f.sy = lerp(big, 0.86, t)
        f.alpha = clamp(raw * 5)
      } else {
        const t = (raw - 0.62) / 0.38
        f.sx = f.sy = lerp(0.86, 1, EASINGS.elasticOut(t))
        f.dy = Math.sin(t * Math.PI * 3) * (1 - t) * g.size * 0.05
      }
      break
    }
    case 'stamp': {
      const t = EASINGS.easeIn(clamp(raw / 0.7))
      f.sx = f.sy = raw < 0.7 ? lerp(2.4, 0.94, t) : lerp(0.94, 1, (raw - 0.7) / 0.3)
      f.rot = (1 - t) * -14 * k
      f.alpha = clamp(raw * 3)
      break
    }
    case 'burst': {
      f.sx = f.sy = Math.max(0, EASINGS.elasticOut(raw))
      f.rot = (1 - EASINGS.easeOut(raw)) * -18 * k
      f.alpha = clamp(raw * 6)
      break
    }
    case 'typewriter':
      f.alpha = raw > 0 ? 1 : 0
      break
    case 'revealChars':
      f.alpha = e
      f.dy = (1 - e) * g.size * 0.25
      break
    case 'rise':
      f.alpha = e
      f.dy = (1 - e) * g.size * 1.1 * k
      f.sy = lerp(1.25, 1, e)
      break
    case 'lines':
      f.alpha = e
      f.dy = (1 - e) * g.size * 0.9 * k
      break
    case 'flip': {
      // 機械翻牌：上半翻下，期間顯示亂數字元
      const flips = 3 + Math.floor(rand(g.seed, g.i * 7) * 3)
      const t = clamp(raw) * flips
      const ph = t % 1
      if (raw < 1) {
        f.sy = Math.abs(Math.cos(ph * Math.PI))
        f.scramble = Math.floor(t) + 1
      }
      f.alpha = raw > 0 ? 1 : 0
      break
    }
    case 'spin':
      f.rot = (1 - e) * -300 * k
      f.sx = f.sy = e
      f.alpha = clamp(raw * 3)
      break
    case 'jelly': {
      const t = EASINGS.elasticOut(raw)
      f.sx = lerp(1.5, 1, t)
      f.sy = lerp(0.4, 1, t)
      f.alpha = clamp(raw * 4)
      break
    }
    case 'blink':
      f.alpha = raw < 1 ? (Math.floor(raw * 8) % 2 ? 1 : 0.15) : 1
      break
    case 'mask':
      f.reveal = e
      break
    case 'flip3d':
      f.sx = Math.max(0.001, Math.abs(Math.cos((1 - e) * Math.PI * 0.5 * (1 + k))))
      f.alpha = clamp(raw * 3)
      break
    case 'blurIn':
      f.blur = (1 - e) * 24 * k
      f.alpha = e
      f.sx = f.sy = lerp(1.15, 1, e)
      break
    case 'scatter': {
      const a = rand(g.seed, g.i * 3) * Math.PI * 2
      const r = (0.4 + rand(g.seed, g.i * 3 + 1)) * D * 0.45 * k
      f.dx = Math.cos(a) * r * (1 - e)
      f.dy = Math.sin(a) * r * (1 - e)
      f.rot = (rand(g.seed, g.i * 3 + 2) - 0.5) * 360 * (1 - e)
      f.alpha = e
      break
    }
    case 'tracking':
      f.dx = g.x * (1 - e) * 1.6 * k
      f.alpha = e
      break
    case 'glitch': {
      const q = Math.floor(tMs / 50)
      const amp = (1 - e) * g.size * 0.5 * k
      f.dx = (rand(g.seed, q * 13 + g.i) - 0.5) * amp
      f.skew = (rand(g.seed, q * 17) - 0.5) * 30 * (1 - e)
      f.alpha = rand(g.seed, q * 5) > 0.25 || raw > 0.8 ? 1 : 0.2
      break
    }
    case 'swing':
      f.rot = Math.sin(raw * Math.PI * 4) * (1 - raw) * 25 * k
      f.alpha = clamp(raw * 3)
      break
    case 'shake':
    case 'wave':
    case 'ghost':
    case 'underline':
      f.alpha = e
      if (type === 'underline') f.underline = e
      if (type === 'wave') f.dy = Math.sin(raw * Math.PI * 2 + g.i * 0.7) * g.size * 0.3 * (1 - e)
      if (type === 'shake') f.dx = Math.sin(tMs * 0.09) * g.size * 0.08 * (1 - e)
      break
    default:
      f.alpha = e
  }
  return f
}

/** 退場：倒著播進場（淡出、縮小另外處理） */
export function exitFx(type: AnimType, raw: number, st: AnimStep, g: GlyphCtx, tMs: number): Fx {
  if (raw <= 0) return { ...ID }
  const e = ease(st.ease ?? 'easeIn', raw)
  if (type === 'fadeOut') return { ...ID, alpha: 1 - e }
  if (type === 'zoomOut') return { ...ID, sx: 1 - e, sy: 1 - e, alpha: 1 - clamp(e * 1.3) }
  if (type === 'spin') return { ...ID, rot: e * 300, sx: 1 - e, sy: 1 - e, alpha: 1 - e }
  if (type === 'zoom') return { ...ID, sx: 1 + e * 0.8, sy: 1 + e * 0.8, alpha: 1 - e }
  const back = enterFx(type, 1 - raw, { ...st, ease: 'linear' }, g, tMs)
  return back
}

/** 停留動畫（循環）：t 為進入停留後的毫秒 */
export function idleFx(type: AnimType, t: number, st: AnimStep, g: GlyphCtx): Fx {
  const f: Fx = { ...ID }
  if (type === 'none') return f
  const period = Math.max(120, st.duration)
  const loops = st.loops ?? 0
  if (loops > 0 && t > period * loops) return f
  const k = st.intensity ?? 1
  const ph = t / period
  const s = Math.sin(ph * Math.PI * 2)
  switch (type) {
    case 'shake': {
      const q = Math.floor(t / 40)
      f.dx = (rand(g.seed, q * 2 + g.i) - 0.5) * g.size * 0.09 * k
      f.dy = (rand(g.seed, q * 2 + 1 + g.i) - 0.5) * g.size * 0.09 * k
      f.rot = (rand(g.seed, q * 3) - 0.5) * 4 * k
      break
    }
    case 'heartbeat': {
      const p = ph % 1
      const beat = p < 0.12 ? Math.sin((p / 0.12) * Math.PI) : p > 0.2 && p < 0.32 ? Math.sin(((p - 0.2) / 0.12) * Math.PI) * 0.6 : 0
      f.sx = f.sy = 1 + beat * 0.14 * k
      break
    }
    case 'zoom':
      f.sx = f.sy = 1 + s * 0.06 * k
      break
    case 'bounce':
      f.dy = -Math.abs(Math.sin(ph * Math.PI)) * g.size * 0.18 * k
      break
    case 'wave':
      f.dy = Math.sin(ph * Math.PI * 2 - g.i * 0.55) * g.size * 0.16 * k
      break
    case 'colorCycle':
      f.hue = (ph * 360 + g.i * 28) % 360
      break
    case 'jelly':
      f.sx = 1 + s * 0.07 * k
      f.sy = 1 - s * 0.07 * k
      break
    case 'blink':
      f.alpha = ph % 1 < 0.5 ? 1 : 0.3
      break
    case 'neon': {
      const flick = rand(g.seed, Math.floor(t / 70)) > 0.94 ? 0.4 : 1
      f.glow = (1.1 + s * 0.5 * k) * flick
      f.alpha = flick === 1 ? 1 : 0.75
      break
    }
    case 'float':
      f.dy = s * g.size * 0.08 * k
      f.rot = Math.sin(ph * Math.PI * 2 + 1) * 1.2 * k
      break
    case 'swing':
      f.rot = s * 5 * k
      break
    case 'spin':
      f.rot = ph * 360
      break
    case 'flip3d':
      f.sx = Math.max(0.001, Math.abs(Math.cos(ph * Math.PI)))
      break
    case 'flip': {
      const p = ph % 1
      if (p > 0.85) {
        const q = (p - 0.85) / 0.15
        const local = clamp(q * 2 - (g.i / Math.max(1, g.n)) * 0.6)
        f.sy = Math.abs(Math.cos(local * Math.PI))
      }
      break
    }
    case 'emphasis':
      if (g.emph) f.sx = f.sy = 1 + Math.max(0, s) * 0.16 * k
      break
    case 'underline':
      f.underline = 1
      break
    case 'glitch': {
      const q = Math.floor(t / 60)
      if (rand(g.seed, q) > 0.88) {
        f.dx = (rand(g.seed, q * 7 + g.i) - 0.5) * g.size * 0.3 * k
        f.skew = (rand(g.seed, q * 11) - 0.5) * 20
      }
      break
    }
    case 'ghost':
      break
  }
  return f
}

export interface Timing {
  enterStart: number
  enterDur: number
  idleStart: number
  exitStart: number
  exitDur: number
  span: number
  perChar: boolean
  stagger: number
}

/** 這個圖層各階段的時間點 */
export function timing(spec: AnimSpec, n: number, lines: number, layerDur: number): Timing {
  const sp = spec.speed ?? 1
  const en = spec.enter
  const perChar = (en.stagger ?? (ANIMS[en.type]?.perChar ? 60 : 0)) > 0
  const stagger = (en.stagger ?? (ANIMS[en.type]?.perChar ? 60 : 0)) / sp
  const units = en.type === 'lines' ? lines : n
  const enterDur = en.type === 'none' ? 0 : en.duration / sp
  const enterStart = (en.delay ?? 0) / sp
  const idleStart = enterStart + enterDur + stagger * Math.max(0, units - 1)
  const ex = spec.exit
  const exitDur = ex.type === 'none' ? 0 : ex.duration / sp
  const exStagger = (ex.stagger ?? 0) / sp
  const exitTotal = exitDur + exStagger * Math.max(0, n - 1)
  return { enterStart, enterDur, idleStart, exitStart: Math.max(idleStart, layerDur - exitTotal), exitDur, span: exitTotal, perChar, stagger }
}

/** 某個字在時間 t 的總變形 */
export function fxAt(spec: AnimSpec, tm: Timing, t: number, g: GlyphCtx, layerLevel: boolean): Fx {
  const sp = spec.speed ?? 1
  const en = spec.enter
  const perCharEnter = tm.perChar
  let f: Fx = { ...ID }
  // 進場：逐字的動畫算到字上，整體的算到圖層上
  if (en.type !== 'none' && perCharEnter !== layerLevel) {
    const unit = en.type === 'lines' ? g.line : g.i
    const start = tm.enterStart + (perCharEnter ? unit * tm.stagger : 0)
    const p = tm.enterDur > 0 ? (t - start) / tm.enterDur : 1
    if (p < 1 || en.type === 'flip') f = combine(f, enterFx(en.type, clamp(p), en, g, t))
  }
  // 停留
  const idle = spec.idle
  const idlePer = ANIMS[idle.type]?.perChar || idle.type === 'wave' || idle.type === 'shake' || idle.type === 'emphasis'
  if (idle.type !== 'none' && t >= tm.idleStart && (idlePer ? !layerLevel : layerLevel)) {
    f = combine(f, idleFx(idle.type, (t - tm.idleStart) * sp, idle, g))
  }
  // 退場
  const ex = spec.exit
  const exPer = (ex.stagger ?? 0) > 0
  if (ex.type !== 'none' && t >= tm.exitStart && exPer !== layerLevel) {
    const start = tm.exitStart + (exPer ? g.i * ((ex.stagger ?? 0) / sp) : 0)
    const p = tm.exitDur > 0 ? (t - start) / tm.exitDur : 1
    f = combine(f, exitFx(ex.type, clamp(p), ex, g, t))
  }
  return f
}

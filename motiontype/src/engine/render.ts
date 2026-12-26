/**
 * 時間驅動渲染引擎：renderFrame(project, timeMs, ctx, options)
 * 預覽、拖曳時間軸、PNG、GIF、PNG 序列與影片匯出都呼叫這一支，
 * 所以下載的動畫一定和預覽相同。
 */
import { ANIMS, combine, enterFx, fxAt, ID, timing, type Fx, type GlyphCtx } from './anim'
import { adjust, counterText, counterValue } from './color'
import { drawDecor, FRONT_DECOR, burstPath, star, type Ctx } from './decor'
import { effectPad, layoutText, scaleStyle, type Glyph, type TextLayout } from './layout'
import { clamp, deg, hsl, rand, rgba, shade } from './math'
import type { Fill, ImageLayer, Layer, Project, RenderOptions, ShapeLayer, TextLayer, TextStyle } from './types'

export type { Ctx }

export interface FrameOptions extends RenderOptions {
  /** 每個專案單位對應幾個像素（輸出 1080p＝1、預覽可能是 0.3） */
  scale: number
  /** 裁切（文字緊密裁切輸出用），專案座標 */
  crop?: { x: number; y: number; w: number; h: number }
}

const SCRAMBLE = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789'
const hasFilter = (ctx: Ctx) => 'filter' in ctx

let scratch: OffscreenCanvas | HTMLCanvasElement | null = null
function getScratch(w: number, h: number) {
  if (!scratch) scratch = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas')
  if (scratch.width < w) scratch.width = w
  if (scratch.height < h) scratch.height = h
  const x = scratch.getContext('2d') as Ctx
  x.setTransform(1, 0, 0, 1, 0, 0)
  x.clearRect(0, 0, w, h)
  return { canvas: scratch, ctx: x }
}

/** 圖層在畫面上的時間長度 */
export function layerSpan(l: Layer, p: Project) {
  const end = l.end > 0 ? Math.min(l.end, p.duration) : p.duration
  return { start: l.start, end, dur: Math.max(1, end - l.start) }
}

function checker(ctx: Ctx, W: number, H: number) {
  const s = Math.max(16, Math.min(W, H) / 36)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#e3e5e8'
  for (let y = 0; y < H; y += s) for (let x = (Math.round(y / s) % 2) * s; x < W; x += s * 2) ctx.fillRect(x, y, s, s)
}

function drawBackground(ctx: Ctx, p: Project, W: number, H: number, o: FrameOptions) {
  const bg = p.background
  switch (bg.type) {
    case 'transparent':
      return
    case 'solid':
    case 'chroma':
      ctx.fillStyle = bg.color
      ctx.fillRect(0, 0, W, H)
      return
    case 'gradient': {
      let g: CanvasGradient
      if (bg.radial) g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2)
      else {
        const a = deg(bg.angle)
        const r = Math.hypot(W, H) / 2
        g = ctx.createLinearGradient(W / 2 - Math.cos(a) * r, H / 2 - Math.sin(a) * r, W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r)
      }
      bg.colors.forEach((c, i) => g.addColorStop(i / Math.max(1, bg.colors.length - 1), c))
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
      return
    }
    case 'image':
    case 'video': {
      const src = bg.type === 'video' ? o.videoFrame : o.images?.get(bg.asset)
      ctx.fillStyle = '#111'
      ctx.fillRect(0, 0, W, H)
      if (src) {
        const any = src as { naturalWidth?: number; videoWidth?: number; displayWidth?: number; width?: number; naturalHeight?: number; videoHeight?: number; displayHeight?: number; height?: number }
        const iw = any.naturalWidth || any.videoWidth || any.displayWidth || Number(any.width) || 0
        const ih = any.naturalHeight || any.videoHeight || any.displayHeight || Number(any.height) || 0
        if (iw && ih) {
          const fit = bg.type === 'image' && bg.fit === 'contain' ? Math.min(W / iw, H / ih) : Math.max(W / iw, H / ih)
          ctx.drawImage(src, (W - iw * fit) / 2, (H - ih * fit) / 2, iw * fit, ih * fit)
        }
      }
      if (bg.dim) {
        ctx.fillStyle = `rgba(0,0,0,${bg.dim})`
        ctx.fillRect(0, 0, W, H)
      }
      return
    }
  }
}

// ───────── 文字填色 ─────────

interface Paint {
  hue: number
  sat: number
  bright: number
}

function fillFor(ctx: Ctx, fill: Fill, g: Glyph, lay: TextLayout, n: number, pt: Paint): string | CanvasGradient {
  const ad = (c: string) => adjust(c, pt.hue, pt.sat, pt.bright)
  switch (fill.type) {
    case 'solid':
      return ad(fill.color)
    case 'perChar':
      return ad(fill.colors[g.i % fill.colors.length] ?? '#000')
    case 'rainbow': {
      const s = fill.saturation ?? 90
      const l = fill.lightness ?? 58
      if (fill.perChar !== false) return ad(hsl((g.i / Math.max(1, n)) * 330, s, l))
      return linear(ctx, [0, 60, 120, 180, 240, 300].map((h, i, a) => ({ at: i / (a.length - 1), color: hsl(h, s, l) })), 0, g, lay, pt)
    }
    case 'linear':
      return linear(ctx, fill.stops, fill.angle, g, lay, pt)
  }
}

function linear(ctx: Ctx, stops: { at: number; color: string }[], angle: number, g: Glyph, lay: TextLayout, pt: Paint) {
  // 漸層橫跨整段文字，在字的座標系裡建立
  const a = deg(angle)
  const r = (Math.abs(Math.cos(a)) * lay.width + Math.abs(Math.sin(a)) * lay.height) / 2 || 1
  const gr = ctx.createLinearGradient(-g.x - Math.cos(a) * r, -g.y - Math.sin(a) * r, -g.x + Math.cos(a) * r, -g.y + Math.sin(a) * r)
  stops.forEach((s) => gr.addColorStop(clamp(s.at), adjust(s.color, pt.hue, pt.sat, pt.bright)))
  return gr
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

interface Placed {
  g: Glyph
  m: DOMMatrix
  fx: Fx
  ch: string
  style: TextStyle
  fill: Fill
}

/** 畫一個文字圖層的所有字（分多次繪製：陰影→厚度→描邊→填色，避免後一個字的描邊蓋到前一個字） */
function drawTextGlyphs(ctx: Ctx, placed: Placed[], lay: TextLayout, n: number, base: TextStyle, px: number, flat?: string) {
  const size = lay.size
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.miterLimit = 2
  const fontOf = (s: TextStyle, g: Glyph) => lay.font.replace(/[\d.]+px/, `${(size * g.scale).toFixed(2)}px`).replace(`"${base.font}"`, `"${s.font}"`)
  const apply = (p: Placed) => {
    ctx.setTransform(p.m)
    ctx.globalAlpha = p.fx.alpha * (p.style.opacity ?? 1)
    ctx.font = fontOf(p.style, p.g)
  }
  const pt = (p: Placed): Paint => ({ hue: (p.style.filter?.hue ?? 0) + p.fx.hue, sat: (p.style.filter?.saturate ?? 100) / 100, bright: (p.style.filter?.brightness ?? 100) / 100 })
  const ad = (p: Placed, c: string) => (flat ? flat : adjust(c, pt(p).hue, pt(p).sat, pt(p).bright))
  const totalStroke = (s: TextStyle) => (s.strokes ?? []).reduce((a, x) => a + x.width, 0)
  const blurOK = hasFilter(ctx)

  // 0. 每個字的底色卡（翻牌、標籤）
  for (const p of placed) {
    const b = p.style.box
    if (!b?.perChar || p.fx.alpha <= 0) continue
    apply(p)
    const w = Math.max(p.g.w, size * 0.62) + b.padding * 2
    const h = size * 1.12 * p.g.scale + b.padding * 1.2
    ctx.fillStyle = ad(p, b.color)
    roundRect(ctx, -w / 2, -h / 2, w, h, b.radius)
    ctx.fill()
    if (b.stroke) {
      ctx.strokeStyle = ad(p, b.stroke)
      ctx.lineWidth = Math.max(1, size * 0.02)
      ctx.beginPath()
      ctx.moveTo(-w / 2, 0)
      ctx.lineTo(w / 2, 0)
      ctx.stroke()
    }
  }

  // 1. 長陰影
  for (const p of placed) {
    const ls = p.style.longShadow
    if (!ls || p.fx.alpha <= 0 || !ls.length) continue
    apply(p)
    const a = deg(ls.angle)
    const steps = Math.min(48, Math.ceil(ls.length / 2))
    const sw = totalStroke(p.style) * 2
    ctx.fillStyle = ctx.strokeStyle = ad(p, ls.color)
    ctx.lineWidth = sw
    for (let i = steps; i >= 1; i--) {
      const d = (ls.length * i) / steps
      const x = Math.cos(a) * d
      const y = Math.sin(a) * d
      if (sw) ctx.strokeText(p.ch, x, y)
      ctx.fillText(p.ch, x, y)
    }
  }

  // 2. 立體厚度
  for (const p of placed) {
    const ex = p.style.extrude
    if (!ex || p.fx.alpha <= 0 || !ex.depth) continue
    apply(p)
    const a = deg(ex.angle)
    const steps = Math.min(36, Math.max(2, Math.ceil(ex.depth / 1.6)))
    const sw = totalStroke(p.style) * 2
    ctx.lineWidth = sw
    for (let i = steps; i >= 1; i--) {
      const d = (ex.depth * i) / steps
      const c = ex.shade === false ? ex.color : shade(ex.color, -0.35 * (i / steps))
      ctx.fillStyle = ctx.strokeStyle = ad(p, c)
      const x = Math.cos(a) * d
      const y = Math.sin(a) * d
      if (sw) ctx.strokeText(p.ch, x, y)
      ctx.fillText(p.ch, x, y)
    }
  }

  // 3. 投影
  for (const p of placed) {
    const sh = p.style.shadow
    if (!sh || p.fx.alpha <= 0) continue
    apply(p)
    const k = px * Math.hypot(p.m.a, p.m.b) / Math.max(px, 1e-6)
    ctx.shadowColor = ad(p, sh.color)
    ctx.shadowBlur = sh.blur * k
    // 陰影位移不受旋轉影響，要換算成畫面像素
    ctx.shadowOffsetX = sh.x * k
    ctx.shadowOffsetY = sh.y * k
    const ex = p.style.extrude
    const ox = ex ? Math.cos(deg(ex.angle)) * ex.depth : 0
    const oy = ex ? Math.sin(deg(ex.angle)) * ex.depth : 0
    ctx.fillStyle = ctx.strokeStyle = ad(p, sh.color)
    ctx.lineWidth = totalStroke(p.style) * 2
    if (ctx.lineWidth) ctx.strokeText(p.ch, ox, oy)
    ctx.fillText(p.ch, ox, oy)
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = ctx.shadowOffsetX = ctx.shadowOffsetY = 0
  }

  // 4. 外發光
  for (const p of placed) {
    const gl = p.style.glow
    if (!gl || p.fx.alpha <= 0) continue
    apply(p)
    const k = Math.hypot(p.m.a, p.m.b)
    ctx.shadowColor = ad(p, gl.color)
    ctx.shadowBlur = gl.blur * k * p.fx.glow
    ctx.fillStyle = ctx.strokeStyle = ad(p, gl.color)
    ctx.lineWidth = Math.max(totalStroke(p.style) * 2, size * 0.04)
    const reps = Math.max(1, Math.round((gl.strength ?? 1) * p.fx.glow))
    for (let i = 0; i < reps; i++) {
      ctx.strokeText(p.ch, 0, 0)
      ctx.fillText(p.ch, 0, 0)
    }
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
  }

  // 5. 多層外描邊：由外往內
  const maxLayers = Math.max(0, ...placed.map((p) => p.style.strokes?.length ?? 0))
  for (let li = maxLayers - 1; li >= 0; li--) {
    for (const p of placed) {
      const ss = p.style.strokes ?? []
      if (li >= ss.length || p.fx.alpha <= 0) continue
      apply(p)
      const w = ss.slice(0, li + 1).reduce((a, x) => a + x.width, 0)
      ctx.strokeStyle = ad(p, ss[li].color)
      ctx.lineWidth = w * 2
      ctx.strokeText(p.ch, 0, 0)
    }
  }

  // 6. 填色（＋內描邊、高光用暫存畫布）
  for (const p of placed) {
    if (p.fx.alpha <= 0) continue
    apply(p)
    if (p.fx.blur > 0.5 && blurOK) (ctx as CanvasRenderingContext2D).filter = `blur(${(p.fx.blur * Math.hypot(p.m.a, p.m.b)).toFixed(1)}px)`
    const fs = flat ?? fillFor(ctx, p.fill, p.g, lay, n, pt(p))
    const inner = p.style.innerStroke
    const hl = p.style.highlight
    if ((inner || hl) && !flat) {
      // 在暫存畫布上：先填字，再用 source-atop 只畫在字裡面
      const k = Math.hypot(p.m.a, p.m.b)
      const gw = Math.ceil((p.g.w + size * 0.5) * k)
      const gh = Math.ceil(size * 1.4 * p.g.scale * k)
      if (gw > 0 && gh > 0 && gw < 4096 && gh < 4096) {
        const { canvas, ctx: sx } = getScratch(gw, gh)
        sx.setTransform(k, 0, 0, k, gw / 2, gh / 2)
        sx.font = ctx.font
        sx.textAlign = 'center'
        sx.textBaseline = 'middle'
        sx.lineJoin = 'round'
        sx.fillStyle = fillFor(sx, p.fill, p.g, lay, n, pt(p))
        sx.fillText(p.ch, 0, 0)
        sx.globalCompositeOperation = 'source-atop'
        if (hl) {
          const hg = sx.createLinearGradient(0, -size * 0.55 * p.g.scale, 0, size * 0.1)
          hg.addColorStop(0, rgba(hl.color, hl.opacity))
          hg.addColorStop(0.55, rgba(hl.color, hl.opacity * 0.35))
          hg.addColorStop(0.56, rgba(hl.color, 0))
          sx.fillStyle = hg
          sx.fillRect(-gw, -gh, gw * 2, gh * 2)
        }
        if (inner) {
          sx.strokeStyle = ad(p, inner.color)
          sx.lineWidth = inner.width * 2
          sx.strokeText(p.ch, 0, 0)
        }
        sx.globalCompositeOperation = 'source-over'
        const sm = p.m.scale(1 / k)
        ctx.setTransform(sm)
        ctx.drawImage(canvas, 0, 0, gw, gh, -gw / 2, -gh / 2, gw, gh)
        ctx.setTransform(p.m)
      }
    } else {
      ctx.fillStyle = fs
      ctx.fillText(p.ch, 0, 0)
    }
    if (p.fx.blur > 0.5 && blurOK) (ctx as CanvasRenderingContext2D).filter = 'none'
  }
}

function glyphCtx(g: Glyph, n: number, size: number, W: number, H: number, seed: number): GlyphCtx {
  return { i: g.i, line: g.line, n, x: g.x, size, W, H, seed, emph: g.emph >= 0 }
}

interface TextDraw {
  bounds: { w: number; h: number }
}

function drawText(ctx: Ctx, l: TextLayer, p: Project, t: number, o: FrameOptions, base: DOMMatrix, flat?: string): TextDraw {
  const W = p.width
  const H = p.height
  const span = layerSpan(l, p)
  const lt = t - span.start
  const tm0 = timing(l.anim, 1, 1, span.dur)
  const text = l.counter ? counterText(l.counter, lt - tm0.enterStart) : l.text
  const lay = layoutText(l, text, W, H, ctx)
  const n = lay.glyphs.length
  const tm = timing(l.anim, n, lay.lines, span.dur)
  const seed = p.seed + hash(l.id)
  const layerG: GlyphCtx = { i: 0, line: 0, n, x: 0, size: lay.size, W, H, seed, emph: false }
  const lf = fxAt(l.anim, tm, lt, layerG, true)
  const bw = lay.width + lay.pad * 2
  const bh = lay.height + lay.pad * 2
  if (lf.alpha <= 0.001) return { bounds: { w: bw, h: bh } }

  // 圖層整體變形
  const m = base.translate(lf.dx, lf.dy).rotate(lf.rot).skewX(lf.skew).scale(lf.sx, lf.sy)
  ctx.save()
  // 遮罩揭露
  if (lf.reveal < 1) {
    ctx.setTransform(m)
    ctx.beginPath()
    if (l.vertical) ctx.rect(-bw / 2, -bh / 2, bw, bh * lf.reveal)
    else ctx.rect(-bw / 2, -bh / 2, bw * lf.reveal, bh)
    ctx.clip()
  }
  const alpha = l.opacity * lf.alpha

  // 整段文字底框（效果數值跟著自動縮小的字級等比例縮小）
  const st = scaleStyle(l.style, l.style.size > 0 ? lay.size / l.style.size : 1)
  if (st.box && !st.box.perChar) {
    ctx.setTransform(m)
    ctx.globalAlpha = alpha * (st.opacity ?? 1)
    ctx.fillStyle = flat ?? adjust(st.box.color, st.filter?.hue ?? 0, (st.filter?.saturate ?? 100) / 100, (st.filter?.brightness ?? 100) / 100)
    const pw = lay.width + st.box.padding * 2
    const ph = lay.height + st.box.padding * 1.2
    roundRect(ctx, -pw / 2, -ph / 2, pw, ph, st.box.radius)
    ctx.fill()
    if (st.box.stroke) {
      ctx.strokeStyle = st.box.stroke
      ctx.lineWidth = lay.size * 0.05
      ctx.stroke()
    }
  }

  // 強調文字群組的中心
  const groups = new Map<number, { x: number; y: number; c: number }>()
  for (const g of lay.glyphs) {
    if (g.emph < 0) continue
    const e = groups.get(g.emph) ?? { x: 0, y: 0, c: 0 }
    e.x += g.x
    e.y += g.y
    e.c++
    groups.set(g.emph, e)
  }

  const placed: Placed[] = []
  for (const g of lay.glyphs) {
    if (g.ch === ' ' || g.ch === '\u3000') continue
    const gc = glyphCtx(g, n, lay.size, W, H, seed)
    let f = fxAt(l.anim, tm, lt, gc, false)
    let gm = m.translate(g.x, g.y).rotate(g.r ?? 0)
    const style = st
    let fill = st.fill
    if (g.emph >= 0) {
      const e = l.emphasis![g.emph]
      if (e.fill) fill = e.fill
      else if (e.color) fill = { type: 'solid', color: e.color }
      // 關鍵字自己的進場動畫（例如重砸），以群組中心為基準
      if (e.anim && e.anim !== 'none') {
        const grp = groups.get(g.emph)!
        const gx = grp.x / grp.c
        const gy = grp.y / grp.c
        const start = tm.enterStart + (e.delay ?? 400)
        const dur = 520
        const pe = clamp((lt - start) / dur)
        if (pe < 1) {
          const ef = enterFx(e.anim, pe, { type: e.anim, duration: dur, intensity: 1 }, gc, lt)
          gm = m.translate(gx + ef.dx, gy + ef.dy).rotate(ef.rot).scale(ef.sx, ef.sy).translate(g.x - gx, g.y - gy)
          f = { ...f, alpha: f.alpha * ef.alpha }
        }
      }
    }
    gm = gm.translate(f.dx, f.dy).rotate(f.rot).skewX(f.skew + (st.skewX ?? 0)).scale(f.sx * (st.scaleX ?? 1), f.sy * (st.scaleY ?? 1))
    let ch = g.ch
    if (f.scramble > 0) {
      const pool = /[\u4e00-\u9fff]/.test(g.ch) ? text.replace(/\s/g, '') || SCRAMBLE : SCRAMBLE
      const chars = Array.from(pool)
      ch = chars[Math.floor(rand(seed, g.i * 31 + f.scramble) * chars.length)]
    }
    placed.push({ g, m: gm, fx: { ...f, alpha: f.alpha * alpha }, ch, style, fill })
  }
  drawTextGlyphs(ctx, placed, lay, n, st, o.scale, flat)

  // 下畫線（掃過動畫）
  const ul = lf.underline > 0 ? lf.underline : st.underline ? 1 : 0
  if (ul > 0 && st.underline && !flat) {
    ctx.setTransform(m)
    ctx.globalAlpha = alpha
    ctx.strokeStyle = st.underline.color
    ctx.lineCap = 'round'
    ctx.lineWidth = st.underline.thickness
    const y = lay.height / 2 + st.underline.thickness * 0.8
    ctx.beginPath()
    ctx.moveTo(-lay.width / 2, y)
    ctx.lineTo(-lay.width / 2 + lay.width * ul, y)
    ctx.stroke()
  }

  // 數字進度條
  if (l.counter?.bar && !flat) {
    const c = l.counter
    const prog = c.to === c.from ? 1 : clamp((counterValue(c, lt - tm0.enterStart) - c.from) / (c.to - c.from))
    const bwid = Math.max(lay.width, l.boxW * W * 0.8)
    const y = lay.height / 2 + c.bar!.height * 2
    ctx.setTransform(m)
    ctx.globalAlpha = alpha
    ctx.fillStyle = c.bar!.track
    roundRect(ctx, -bwid / 2, y, bwid, c.bar!.height, c.bar!.height / 2)
    ctx.fill()
    ctx.fillStyle = c.bar!.color
    roundRect(ctx, -bwid / 2, y, Math.max(c.bar!.height, bwid * prog), c.bar!.height, c.bar!.height / 2)
    ctx.fill()
  }
  ctx.restore()
  return { bounds: { w: bw, h: bh } }
}

function drawShape(ctx: Ctx, l: ShapeLayer, p: Project, t: number, base: DOMMatrix) {
  const span = layerSpan(l, p)
  const lt = t - span.start
  const tm = timing(l.anim, 1, 1, span.dur)
  const W = p.width
  const H = p.height
  const g: GlyphCtx = { i: 0, line: 0, n: 1, x: 0, size: Math.min(W, H) * 0.1, W, H, seed: p.seed + hash(l.id), emph: false }
  const f = combine(fxAt(l.anim, tm, lt, g, true), fxAt(l.anim, tm, lt, g, false))
  if (f.alpha <= 0) return
  const w = l.w * W
  const h = l.h * H
  ctx.save()
  ctx.setTransform(base.translate(f.dx, f.dy).rotate(f.rot).scale(f.sx, f.sy))
  ctx.globalAlpha = l.opacity * f.alpha
  ctx.fillStyle = l.fill
  ctx.strokeStyle = l.stroke ?? 'transparent'
  ctx.lineWidth = l.strokeWidth ?? 0
  ctx.lineJoin = 'round'
  switch (l.shape) {
    case 'rect':
      roundRect(ctx, -w / 2, -h / 2, w, h, l.radius ?? 0)
      break
    case 'circle':
      ctx.beginPath()
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)
      break
    case 'ring':
      ctx.beginPath()
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)
      ctx.fillStyle = 'transparent'
      break
    case 'burst':
      burstPath(ctx, 0, 0, w / 2, h / 2, l.points ?? 12, p.seed + hash(l.id))
      break
    case 'star':
      star(ctx, 0, 0, w / 2, 0.45, l.points ?? 5)
      break
    case 'line':
      ctx.beginPath()
      ctx.moveTo(-w / 2, 0)
      ctx.lineTo(w / 2 * f.reveal, 0)
      ctx.lineWidth = Math.max(h, 1)
      ctx.strokeStyle = l.fill
      ctx.stroke()
      ctx.restore()
      return
    case 'bubble': {
      roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(w, h) * 0.3)
      ctx.moveTo(-w * 0.15, h / 2)
      ctx.lineTo(-w * 0.28, h / 2 + h * 0.3)
      ctx.lineTo(-w * 0.02, h / 2)
      break
    }
  }
  if (l.shape !== 'ring') ctx.fill()
  if (l.strokeWidth) ctx.stroke()
  ctx.restore()
}

function drawImage(ctx: Ctx, l: ImageLayer, p: Project, t: number, base: DOMMatrix, o: FrameOptions) {
  const img = o.images?.get(l.asset)
  if (!img) return
  const span = layerSpan(l, p)
  const lt = t - span.start
  const tm = timing(l.anim, 1, 1, span.dur)
  const g: GlyphCtx = { i: 0, line: 0, n: 1, x: 0, size: 100, W: p.width, H: p.height, seed: p.seed, emph: false }
  const f = combine(fxAt(l.anim, tm, lt, g, true), fxAt(l.anim, tm, lt, g, false))
  if (f.alpha <= 0) return
  const iw = (img as HTMLImageElement).naturalWidth || (img as { width: number }).width
  const ih = (img as HTMLImageElement).naturalHeight || (img as { height: number }).height
  const w = l.w * p.width
  const h = iw ? (w * ih) / iw : w
  ctx.save()
  ctx.setTransform(base.translate(f.dx, f.dy).rotate(f.rot).scale(f.sx, f.sy))
  ctx.globalAlpha = l.opacity * f.alpha
  ctx.drawImage(img, -w / 2, -h / 2, w, h)
  ctx.restore()
}

export function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** 圖層的基本變形（位置、旋轉、縮放） */
function baseMatrix(root: DOMMatrix, l: Layer, p: Project) {
  return root.translate(l.x * p.width, l.y * p.height).rotate(l.rotation).scale(l.scale)
}

function drawLayer(ctx: Ctx, l: Layer, p: Project, t: number, o: FrameOptions, root: DOMMatrix) {
  const span = layerSpan(l, p)
  if (!l.visible || t < span.start || t > span.end + 0.5) return
  const base = baseMatrix(root, l, p)
  // 殘影：同一圖層在較早的時間點，淡淡地畫在後面
  const trail = l.anim.trail ?? (l.anim.idle.type === 'ghost' || l.anim.enter.type === 'ghost' ? { count: 4, gap: 70, opacity: 0.45 } : undefined)
  if (trail && l.kind === 'text') {
    for (let k = trail.count; k >= 1; k--) {
      const tt = t - trail.gap * k
      if (tt < span.start) continue
      ctx.save()
      ctx.globalAlpha = Math.pow(trail.opacity, k)
      const off = base.translate((trail.dx ?? 0) * k, (trail.dy ?? 0) * k)
      drawText(ctx, l, p, tt, o, off, trail.color)
      ctx.restore()
    }
  }
  if (l.kind === 'text') {
    const d = drawText(ctx, l, p, t, o, base)
    o.collect?.set(l.id, { cx: l.x * p.width, cy: l.y * p.height, w: d.bounds.w * l.scale, h: d.bounds.h * l.scale, rotation: l.rotation })
  } else if (l.kind === 'shape') {
    drawShape(ctx, l, p, t, base)
    o.collect?.set(l.id, { cx: l.x * p.width, cy: l.y * p.height, w: l.w * p.width * l.scale, h: l.h * p.height * l.scale, rotation: l.rotation })
  } else {
    drawImage(ctx, l, p, t, base, o)
    o.collect?.set(l.id, { cx: l.x * p.width, cy: l.y * p.height, w: l.w * p.width * l.scale, h: l.w * p.width * l.scale, rotation: l.rotation })
  }
}

function drawSafeArea(ctx: Ctx, W: number, H: number) {
  ctx.save()
  ctx.fillStyle = 'rgba(255, 80, 80, 0.12)'
  const top = H * 0.12
  const bottom = H * 0.2
  const right = W * 0.14
  ctx.fillRect(0, 0, W, top)
  ctx.fillRect(0, H - bottom, W, bottom)
  ctx.fillRect(W - right, top, right, H - top - bottom)
  ctx.setLineDash([Math.min(W, H) * 0.02, Math.min(W, H) * 0.014])
  ctx.strokeStyle = 'rgba(255, 80, 80, 0.8)'
  ctx.lineWidth = Math.min(W, H) * 0.004
  ctx.strokeRect(W * 0.06, top, W - right - W * 0.06, H - top - bottom)
  ctx.restore()
}

function drawSelection(ctx: Ctx, b: { cx: number; cy: number; w: number; h: number; rotation: number }, root: DOMMatrix, scale: number) {
  ctx.save()
  ctx.setTransform(root.translate(b.cx, b.cy).rotate(b.rotation))
  const u = 1 / scale
  ctx.strokeStyle = '#176B55'
  ctx.lineWidth = 2 * u
  ctx.setLineDash([6 * u, 4 * u])
  ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h)
  ctx.setLineDash([])
  ctx.fillStyle = '#ffffff'
  const hs = 9 * u
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    ctx.beginPath()
    ctx.rect((x * b.w) / 2 - hs / 2, (y * b.h) / 2 - hs / 2, hs, hs)
    ctx.fill()
    ctx.stroke()
  }
  // 旋轉把手
  ctx.beginPath()
  ctx.moveTo(0, -b.h / 2)
  ctx.lineTo(0, -b.h / 2 - 26 * u)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, -b.h / 2 - 32 * u, 7 * u, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

/**
 * 畫出專案在 timeMs 的畫面。
 * @param ctx 畫布（大小應為 width*scale × height*scale，或裁切尺寸）
 */
export function renderFrame(project: Project, timeMs: number, ctx: Ctx, options: FrameOptions) {
  const p = project
  const W = p.width
  const H = p.height
  const s = options.scale
  const t = clamp(timeMs, 0, p.duration)
  const crop = options.crop
  let root = new DOMMatrix([s, 0, 0, s, 0, 0])
  if (crop) root = root.translate(-crop.x, -crop.y)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.setTransform(root)
  const transparentOut = options.transparent || options.textOnly || p.background.type === 'transparent'
  if (options.checker && transparentOut) checker(ctx, W, H)
  if (!options.transparent && !options.textOnly) drawBackground(ctx, p, W, H, options)
  if (!options.textOnly) for (const d of p.decor) if (!FRONT_DECOR.includes(d.type)) drawDecor(ctx, d, W, H, t, p.seed, p.duration)
  for (const l of p.layers) {
    if (l.id === options.hide) continue
    ctx.save()
    drawLayer(ctx, l, p, t, options, root)
    ctx.restore()
    ctx.setTransform(root)
  }
  if (p.subtitles) drawSubtitle(ctx, p, t, options, root)
  ctx.setTransform(root)
  ctx.globalAlpha = 1
  if (!options.textOnly) for (const d of p.decor) if (FRONT_DECOR.includes(d.type)) drawDecor(ctx, d, W, H, t, p.seed, p.duration)
  ctx.setTransform(root)
  if (options.safeArea) drawSafeArea(ctx, W, H)
  if (options.selected && options.collect?.has(options.selected)) drawSelection(ctx, options.collect.get(options.selected)!, root, s)
  ctx.restore()
}

/** 字幕：目前時間的那一句，套用字幕樣式與逐句動畫 */
function drawSubtitle(ctx: Ctx, p: Project, t: number, o: FrameOptions, root: DOMMatrix) {
  const sub = p.subtitles!
  const cue = sub.cues.find((c) => t >= c.start && t < c.end)
  if (!cue) return
  const layer: TextLayer = {
    id: 'sub-' + cue.id,
    kind: 'text',
    name: '字幕',
    text: cue.text,
    x: 0.5,
    y: sub.y,
    rotation: 0,
    scale: 1,
    opacity: 1,
    visible: true,
    locked: true,
    start: cue.start,
    end: cue.end,
    boxW: sub.boxW,
    boxH: 0.22,
    style: sub.style,
    emphasis: (cue.keywords ?? []).map((k) => ({ match: k, color: sub.keywordColor, scale: 1.12 })),
    anim: {
      enter: { type: sub.anim, duration: Math.min(400, (cue.end - cue.start) * 0.4), stagger: sub.perChar ? 40 : 0 },
      idle: { type: 'none', duration: 1000 },
      exit: { type: 'none', duration: 200 },
    },
  }
  const span = { ...p, duration: Math.max(p.duration, cue.end) }
  ctx.save()
  drawLayer(ctx, layer, span, t, o, root)
  ctx.restore()
}

export { ID, ANIMS }
export { effectPad }

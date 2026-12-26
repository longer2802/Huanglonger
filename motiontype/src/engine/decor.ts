import { clamp, deg, EASINGS, rand, rgba } from './math'
import type { Decor, DecorType } from './types'

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

export const DECOR_LABELS: Record<DecorType, string> = {
  rays: '放射線',
  speedlines: '漫畫速度線',
  halftone: '漫畫網點',
  paper: '紙張紋理',
  burst: '爆炸對話框',
  exclaim: '驚嘆號裝飾',
  sparkles: '閃光',
  confetti: '彩紙',
  frame: '邊框',
  letterbox: '電影黑邊',
  grain: '底片顆粒',
  vignette: '暗角',
  scribble: '手繪底線',
  dots: '圓點',
  leaves: '落葉',
  lightleak: '漏光',
  scanlines: '掃描線',
  grid: '格線',
}

function star(ctx: Ctx, x: number, y: number, r: number, inner: number, points: number, rot = 0) {
  ctx.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 ? r * inner : r
    const a = rot + (i * Math.PI) / points - Math.PI / 2
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.closePath()
}

/** 爆炸對話框外形（固定種子，不會每格亂跳） */
export function burstPath(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, points: number, seed: number) {
  ctx.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const outer = i % 2 === 0
    const jitter = 0.82 + rand(seed, i) * 0.3
    const r = outer ? jitter : 0.72 + rand(seed, i + 99) * 0.08
    const a = (i * Math.PI) / points
    ctx.lineTo(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r)
  }
  ctx.closePath()
}

const paperCache = new Map<string, CanvasImageSource>()

function makeCanvas(w: number, h: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function paperTexture(W: number, H: number, color: string, seed: number): CanvasImageSource {
  const key = `${W}x${H}:${color}:${seed}`
  const hit = paperCache.get(key)
  if (hit) return hit
  // 低解析紋理再放大，省記憶體
  const s = 0.5
  const c = makeCanvas(Math.ceil(W * s), Math.ceil(H * s))
  const x = c.getContext('2d') as Ctx
  x.fillStyle = color
  x.fillRect(0, 0, c.width, c.height)
  const n = Math.floor((c.width * c.height) / 90)
  for (let i = 0; i < n; i++) {
    const r = rand(seed, i)
    x.fillStyle = r > 0.5 ? 'rgba(90,70,40,0.05)' : 'rgba(255,255,255,0.18)'
    x.fillRect(rand(seed, i + n) * c.width, rand(seed, i + 2 * n) * c.height, 1 + r * 1.5, 1 + r)
  }
  // 纖維
  x.strokeStyle = 'rgba(120,100,70,0.06)'
  for (let i = 0; i < 60; i++) {
    x.beginPath()
    const px = rand(seed, i * 5) * c.width
    const py = rand(seed, i * 5 + 1) * c.height
    x.moveTo(px, py)
    x.quadraticCurveTo(px + 20, py + rand(seed, i * 5 + 2) * 10, px + 40 * rand(seed, i * 5 + 3), py + 5)
    x.stroke()
  }
  if (paperCache.size > 6) paperCache.clear()
  paperCache.set(key, c)
  return c
}

/** 畫一個裝飾（在文字之後畫的放在 front） */
export function drawDecor(ctx: Ctx, d: Decor, W: number, H: number, t: number, seed: number, dur: number) {
  if (!d.enabled) return
  const c0 = d.colors[0] ?? '#000'
  const c1 = d.colors[1] ?? c0
  const sp = d.speed ?? 1
  const D = Math.min(W, H)
  ctx.save()
  ctx.globalAlpha *= d.opacity
  switch (d.type) {
    case 'rays': {
      const n = Math.round(d.amount ?? 18)
      const cx = W / 2
      const cy = (d.y ?? 0.5) * H
      const R = Math.hypot(W, H)
      const rot = deg((t / 1000) * 18 * sp)
      ctx.fillStyle = c1
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = c0
      for (let i = 0; i < n; i++) {
        const a = rot + (i * Math.PI * 2) / n
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R)
        ctx.lineTo(cx + Math.cos(a + Math.PI / n) * R, cy + Math.sin(a + Math.PI / n) * R)
        ctx.closePath()
        ctx.fill()
      }
      break
    }
    case 'speedlines': {
      const n = Math.round(d.amount ?? 70)
      const q = Math.floor((t * sp) / 70)
      const cx = W / 2
      const cy = (d.y ?? 0.5) * H
      const R = Math.hypot(W, H) * 0.6
      ctx.fillStyle = c0
      for (let i = 0; i < n; i++) {
        const a = rand(seed + q, i) * Math.PI * 2
        const inner = R * (0.42 + rand(seed + q, i + 500) * 0.25) * (d.size ?? 1)
        const wdt = deg(0.35 + rand(seed + q, i + 900) * 0.9)
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
        ctx.lineTo(cx + Math.cos(a - wdt) * R * 1.3, cy + Math.sin(a - wdt) * R * 1.3)
        ctx.lineTo(cx + Math.cos(a + wdt) * R * 1.3, cy + Math.sin(a + wdt) * R * 1.3)
        ctx.closePath()
        ctx.fill()
      }
      break
    }
    case 'halftone': {
      const step = D * 0.034 * (d.size ?? 1)
      ctx.fillStyle = c0
      const shift = ((t / 1000) * 20 * sp) % step
      for (let y = -step; y < H + step; y += step) {
        for (let x = -step; x < W + step; x += step) {
          const off = (Math.round(y / step) % 2) * step * 0.5
          const px = x + off + shift
          const k = clamp(1 - Math.hypot(px - W, y - H) / Math.hypot(W, H) * 1.15)
          const r = step * 0.46 * k
          if (r < 0.6) continue
          ctx.beginPath()
          ctx.arc(px, y, r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      break
    }
    case 'paper':
      ctx.drawImage(paperTexture(W, H, c0, seed), 0, 0, W, H)
      break
    case 'burst': {
      const appear = EASINGS.elasticOut(clamp(t / 700))
      const cx = W / 2
      const cy = (d.y ?? 0.5) * H
      const s = (d.size ?? 0.8) * appear
      const wob = 1 + Math.sin((t / 1000) * 6 * sp) * 0.02
      ctx.translate(cx, cy)
      ctx.scale(wob, 1 / wob)
      ctx.lineJoin = 'round'
      burstPath(ctx, 0, 0, (W / 2) * s, (W / 2) * s * 0.78, Math.round(d.amount ?? 14), seed)
      ctx.fillStyle = c0
      ctx.fill()
      ctx.lineWidth = D * 0.018
      ctx.strokeStyle = c1
      ctx.stroke()
      break
    }
    case 'exclaim': {
      const n = Math.round(d.amount ?? 4)
      ctx.font = `900 ${D * 0.16 * (d.size ?? 1)}px "Noto Sans TC", sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (let i = 0; i < n; i++) {
        const left = i % 2 === 0
        const px = left ? W * (0.09 + rand(seed, i) * 0.08) : W * (0.83 + rand(seed, i) * 0.08)
        const py = H * (0.18 + (i / Math.max(1, n - 1)) * 0.6 + rand(seed, i + 9) * 0.06)
        const appear = EASINGS.backOut(clamp((t - 200 - i * 120) / 400))
        if (appear <= 0) continue
        ctx.save()
        ctx.translate(px, py + Math.sin((t / 1000) * 5 * sp + i) * D * 0.012)
        ctx.rotate(deg((left ? -1 : 1) * (12 + rand(seed, i + 3) * 10)))
        ctx.scale(appear, appear)
        ctx.lineWidth = D * 0.014
        ctx.strokeStyle = c1
        ctx.lineJoin = 'round'
        ctx.strokeText('！', 0, 0)
        ctx.fillStyle = d.colors[i % d.colors.length] === c1 ? c0 : c0
        ctx.fillText('！', 0, 0)
        ctx.restore()
      }
      break
    }
    case 'sparkles': {
      const n = Math.round(d.amount ?? 10)
      for (let i = 0; i < n; i++) {
        const tw = 0.5 + 0.5 * Math.sin((t / 1000) * 4 * sp + i * 1.7)
        ctx.fillStyle = d.colors[i % d.colors.length]
        ctx.globalAlpha = d.opacity * tw
        star(ctx, rand(seed, i) * W, rand(seed, i + 40) * H, D * (0.012 + rand(seed, i + 80) * 0.02) * (d.size ?? 1) * (0.6 + tw * 0.4), 0.28, 4)
        ctx.fill()
      }
      break
    }
    case 'confetti': {
      const n = Math.round(d.amount ?? 60)
      const cycle = Math.max(1500, dur)
      for (let i = 0; i < n; i++) {
        const fall = ((t * sp) / cycle + rand(seed, i)) % 1
        const x = rand(seed, i + 100) * W + Math.sin(fall * 8 + i) * D * 0.03
        const y = -D * 0.05 + fall * (H + D * 0.1)
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(fall * 12 + i)
        ctx.scale(1, Math.cos(fall * 20 + i))
        ctx.fillStyle = d.colors[i % d.colors.length]
        ctx.fillRect(-D * 0.009, -D * 0.005, D * 0.018, D * 0.01)
        ctx.restore()
      }
      break
    }
    case 'frame': {
      const m = D * 0.045
      ctx.strokeStyle = c0
      ctx.lineWidth = D * 0.006
      ctx.strokeRect(m, m, W - m * 2, H - m * 2)
      ctx.lineWidth = D * 0.002
      ctx.strokeRect(m * 1.5, m * 1.5, W - m * 3, H - m * 3)
      break
    }
    case 'letterbox': {
      const bar = H * (d.size ?? 0.11) * EASINGS.easeOut(clamp(t / 600))
      ctx.fillStyle = c0
      ctx.fillRect(0, 0, W, bar)
      ctx.fillRect(0, H - bar, W, bar)
      break
    }
    case 'grain': {
      const q = Math.floor(t / 66)
      const n = Math.floor((W * H) / 2600)
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = rand(seed + q, i) > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)'
        ctx.fillRect(rand(seed + q, i + n) * W, rand(seed + q, i + 2 * n) * H, 2, 2)
      }
      break
    }
    case 'vignette': {
      const g = ctx.createRadialGradient(W / 2, H / 2, D * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, rgba(c0, 0.75))
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
      break
    }
    case 'scribble': {
      const p = EASINGS.easeInOut(clamp((t - 300) / 700))
      const y = (d.y ?? 0.62) * H
      const w = W * (d.size ?? 0.6)
      ctx.strokeStyle = c0
      ctx.lineWidth = D * 0.022
      ctx.lineCap = 'round'
      ctx.beginPath()
      const x0 = (W - w) / 2
      const steps = 40
      for (let i = 0; i <= steps * p; i++) {
        const x = x0 + (w * i) / steps
        const yy = y + Math.sin(i * 0.9) * D * 0.008 + (i / steps) * D * 0.01
        if (i === 0) ctx.moveTo(x, yy)
        else ctx.lineTo(x, yy)
      }
      ctx.stroke()
      break
    }
    case 'dots': {
      const step = D * 0.08 * (d.size ?? 1)
      const sh = ((t / 1000) * 25 * sp) % step
      ctx.fillStyle = c0
      for (let y = -step; y < H + step; y += step)
        for (let x = -step; x < W + step; x += step) {
          ctx.beginPath()
          ctx.arc(x + sh, y + sh, step * 0.12, 0, Math.PI * 2)
          ctx.fill()
        }
      break
    }
    case 'leaves': {
      const n = Math.round(d.amount ?? 14)
      const cycle = Math.max(3000, dur * 1.5)
      for (let i = 0; i < n; i++) {
        const fall = ((t * sp) / cycle + rand(seed, i)) % 1
        const x = rand(seed, i + 50) * W + Math.sin(fall * 6 + i) * D * 0.06
        const y = -D * 0.05 + fall * (H + D * 0.1)
        const s = D * (0.018 + rand(seed, i + 70) * 0.02) * (d.size ?? 1)
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(fall * 6 + i)
        ctx.fillStyle = d.colors[i % d.colors.length]
        ctx.beginPath()
        ctx.ellipse(0, 0, s, s * 0.45, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      break
    }
    case 'lightleak': {
      ctx.globalCompositeOperation = 'screen'
      for (let i = 0; i < 2; i++) {
        const ph = (t / 1000) * 0.4 * sp + i * 2
        const x = W * (0.5 + Math.sin(ph) * 0.5)
        const y = H * (i ? 0.85 : 0.15)
        const g = ctx.createRadialGradient(x, y, 0, x, y, D * 0.8)
        g.addColorStop(0, rgba(d.colors[i % d.colors.length], 0.55))
        g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, W, H)
      }
      break
    }
    case 'scanlines': {
      ctx.fillStyle = c0
      const step = Math.max(3, D * 0.006)
      for (let y = ((t / 40) * sp) % step; y < H; y += step) ctx.fillRect(0, y, W, step * 0.35)
      break
    }
    case 'grid': {
      const step = D * 0.07 * (d.size ?? 1)
      ctx.strokeStyle = c0
      ctx.lineWidth = Math.max(1, D * 0.0015)
      ctx.beginPath()
      for (let x = (W / 2) % step; x < W; x += step) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, H)
      }
      for (let y = (H / 2) % step; y < H; y += step) {
        ctx.moveTo(0, y)
        ctx.lineTo(W, y)
      }
      ctx.stroke()
      break
    }
  }
  ctx.restore()
}

/** 這些裝飾畫在文字上面 */
export const FRONT_DECOR: DecorType[] = ['exclaim', 'sparkles', 'confetti', 'frame', 'letterbox', 'grain', 'vignette', 'lightleak', 'scanlines', 'leaves']
export { star }

import { ensureFonts } from '../engine/fonts'
import { renderFrame, type Ctx } from '../engine/render'
import type { LayerBounds, Project } from '../engine/types'

export interface FrameSpec {
  /** 輸出短邊像素（480／720／1080） */
  res: number
  transparent?: boolean
  /** 只輸出文字（不含背景、裝飾） */
  textOnly?: boolean
  /** 綠幕／藍幕顏色：只留文字，背景換成純色 */
  chroma?: string
  /** 緊密裁切：只留文字範圍 */
  tight?: boolean
  /** 影片編碼需要偶數寬高 */
  even?: boolean
  images?: Map<string, CanvasImageSource>
}

export type Surface = OffscreenCanvas | HTMLCanvasElement

export function makeSurface(w: number, h: number): Surface {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/** 第 i 格的時間（超過作品長度時：循環或停在最後一格） */
export function frameTime(p: Project, i: number, fps: number) {
  const t = (i / fps) * 1000
  if (t <= p.duration) return t
  return p.loop ? t % p.duration : p.duration
}

export function frameCount(durationMs: number, fps: number) {
  return Math.max(1, Math.round((durationMs / 1000) * fps))
}

/** 算出所有文字在整段動畫中的最大範圍（專案座標），給緊密裁切用 */
export function tightBounds(p: Project): { x: number; y: number; w: number; h: number } {
  const probe = makeSurface(8, 8)
  const ctx = probe.getContext('2d') as Ctx
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  const steps = 8
  for (let k = 0; k <= steps; k++) {
    const collect = new Map<string, LayerBounds>()
    renderFrame(p, p.duration * (0.35 + (0.65 * k) / steps), ctx, { scale: 8 / Math.max(p.width, p.height), collect, textOnly: true })
    for (const b of collect.values()) {
      const r = Math.abs((b.rotation * Math.PI) / 180)
      const w = Math.abs(Math.cos(r)) * b.w + Math.abs(Math.sin(r)) * b.h
      const h = Math.abs(Math.sin(r)) * b.w + Math.abs(Math.cos(r)) * b.h
      x0 = Math.min(x0, b.cx - w / 2)
      x1 = Math.max(x1, b.cx + w / 2)
      y0 = Math.min(y0, b.cy - h / 2)
      y1 = Math.max(y1, b.cy + h / 2)
    }
  }
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: p.width, h: p.height }
  const pad = Math.min(p.width, p.height) * 0.03
  x0 = Math.max(0, x0 - pad)
  y0 = Math.max(0, y0 - pad)
  x1 = Math.min(p.width, x1 + pad)
  y1 = Math.min(p.height, y1 + pad)
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

export interface FrameRenderer {
  canvas: Surface
  width: number
  height: number
  render(t: number): void
}

export async function makeRenderer(p: Project, spec: FrameSpec): Promise<FrameRenderer> {
  await ensureFonts(p)
  const crop = spec.tight ? tightBounds(p) : undefined
  const srcW = crop ? crop.w : p.width
  const srcH = crop ? crop.h : p.height
  const scale = spec.res / Math.min(p.width, p.height)
  let width = Math.max(2, Math.round(srcW * scale))
  let height = Math.max(2, Math.round(srcH * scale))
  if (spec.even) {
    width -= width % 2
    height -= height % 2
  }
  const canvas = makeSurface(width, height)
  const ctx = canvas.getContext('2d', { alpha: true }) as Ctx
  const textOnly = spec.textOnly || !!spec.chroma
  return {
    canvas,
    width,
    height,
    render(t) {
      renderFrame(p, t, ctx, { scale, transparent: spec.transparent, textOnly, crop, images: spec.images })
      if (spec.chroma) {
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalCompositeOperation = 'destination-over'
        ctx.fillStyle = spec.chroma
        ctx.fillRect(0, 0, width, height)
        ctx.restore()
      }
    },
  }
}

export async function canvasToBlob(c: Surface, type = 'image/png', quality?: number): Promise<Blob> {
  if ('convertToBlob' in c) return c.convertToBlob({ type, quality })
  return new Promise((res, rej) => (c as HTMLCanvasElement).toBlob((b) => (b ? res(b) : rej(new Error('無法產生圖片'))), type, quality))
}

export class Cancelled extends Error {
  constructor() {
    super('已取消匯出')
    this.name = 'Cancelled'
  }
}

/** 讓瀏覽器喘口氣（更新進度、可以按取消） */
export const tick = () => new Promise<void>((r) => setTimeout(r, 0))

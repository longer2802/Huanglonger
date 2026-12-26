import type { Project } from '../engine/types'
import { canvasToBlob, makeRenderer, type FrameSpec } from './frames'

export async function exportPNG(p: Project, t: number, spec: FrameSpec): Promise<Blob> {
  const r = await makeRenderer(p, spec)
  r.render(t)
  return canvasToBlob(r.canvas)
}

/** 檢查 PNG 是否真的有透明像素（測試與匯出後檢查用） */
export async function hasAlpha(blob: Blob): Promise<boolean> {
  const bmp = await createImageBitmap(blob)
  const c = new OffscreenCanvas(Math.min(bmp.width, 256), Math.min(bmp.height, 256))
  const x = c.getContext('2d')!
  x.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  const d = x.getImageData(0, 0, c.width, c.height).data
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true
  return false
}

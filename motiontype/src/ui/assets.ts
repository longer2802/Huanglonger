import { loadAsset } from '../store/storage'
import type { Project } from '../engine/types'

/** 已解碼的圖片素材（預覽與匯出共用） */
export const images = new Map<string, CanvasImageSource>()
const pending = new Map<string, Promise<void>>()

export function assetIds(p: Project): string[] {
  const ids: string[] = []
  if (p.background.type === 'image') ids.push(p.background.asset)
  for (const l of p.layers) if (l.kind === 'image') ids.push(l.asset)
  return ids
}

/** 確保作品用到的圖片都已載入 */
export async function ensureImages(p: Project) {
  await Promise.all(
    assetIds(p).map((id) => {
      if (images.has(id)) return
      if (!pending.has(id))
        pending.set(
          id,
          (async () => {
            const blob = await loadAsset(id)
            if (!blob) return
            images.set(id, await createImageBitmap(blob))
          })().catch(() => undefined),
        )
      return pending.get(id)
    }),
  )
}

/** 大圖先縮小（最長邊 2400px）再存，避免手機記憶體不足 */
export async function shrinkImage(file: Blob, max = 2400): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  if (k === 1 && file.size < 4_000_000) {
    bmp.close()
    return file
  }
  const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k))
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return c.convertToBlob({ type: file.type === 'image/png' ? 'image/png' : 'image/jpeg', quality: 0.9 })
}

/** 影片背景（字幕模式）：一個隱藏的 video 元素，與時間軸同步 */
export const videoBg: { el: HTMLVideoElement | null; id: string; url: string } = { el: null, id: '', url: '' }

export async function ensureVideo(p: Project): Promise<HTMLVideoElement | null> {
  if (p.background.type !== 'video') {
    videoBg.el?.pause()
    return null
  }
  const id = p.background.asset
  if (videoBg.id === id && videoBg.el) return videoBg.el
  const blob = await loadAsset(id)
  if (!blob) return null
  if (videoBg.url) URL.revokeObjectURL(videoBg.url)
  const el = document.createElement('video')
  el.playsInline = true
  el.preload = 'auto'
  el.crossOrigin = 'anonymous'
  videoBg.url = URL.createObjectURL(blob)
  el.src = videoBg.url
  videoBg.el = el
  videoBg.id = id
  await new Promise<void>((res) => {
    el.onloadeddata = () => res()
    el.onerror = () => res()
    setTimeout(res, 5000)
  })
  return el
}

/** 播放鍵按下時呼叫（使用者手勢內才能播放聲音） */
export function playVideoWithSound(play: boolean) {
  const el = videoBg.el
  if (!el) return
  if (!play) return el.pause()
  el.muted = false
  el.play().catch(() => {
    el.muted = true
    void el.play().catch(() => undefined)
  })
}

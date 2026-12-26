import type { Project } from '../engine/types'
import { Cancelled, frameCount, frameTime, makeRenderer, type FrameSpec } from './frames'
import type { Progress } from './zip'

export interface GifOpts {
  fps: number
  durationMs: number
  colors: number
  loop: boolean
}

/**
 * GIF：主執行緒畫格，背景 Worker 量化顏色與編碼。
 * 一次只保留少量畫格在記憶體中（有回應才送下一格）。
 */
export function exportGIF(p: Project, spec: FrameSpec & GifOpts, onProgress: Progress, signal: AbortSignal): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./gif.worker.ts', import.meta.url), { type: 'module' })
    const total = frameCount(spec.durationMs, spec.fps)
    let sent = 0
    let acked = 0
    let finished = false
    const end = (err?: Error, blob?: Blob) => {
      if (finished) return
      finished = true
      worker.terminate()
      signal.removeEventListener('abort', onAbort)
      if (err) reject(err)
      else resolve(blob!)
    }
    const onAbort = () => end(new Cancelled())
    signal.addEventListener('abort', onAbort)
    makeRenderer(p, spec)
      .then((r) => {
        const ctx = r.canvas.getContext('2d') as OffscreenCanvasRenderingContext2D
        worker.postMessage({ type: 'start', opts: { width: r.width, height: r.height, delay: Math.round(1000 / spec.fps), transparent: !!(spec.transparent || spec.textOnly), colors: spec.colors, loop: spec.loop } })
        const pump = () => {
          while (!finished && sent < total && sent - acked < 3) {
            r.render(frameTime(p, sent, spec.fps))
            const img = ctx.getImageData(0, 0, r.width, r.height)
            worker.postMessage({ type: 'frame', i: sent, buffer: img.data.buffer }, [img.data.buffer])
            sent++
          }
          if (sent >= total && acked >= total) worker.postMessage({ type: 'finish' })
        }
        worker.onmessage = (e) => {
          const m = e.data
          if (m.type === 'ack') {
            acked++
            onProgress(acked, total)
            setTimeout(pump, 0)
          } else if (m.type === 'done') end(undefined, new Blob([m.bytes], { type: 'image/gif' }))
          else if (m.type === 'error') end(new Error('GIF 編碼失敗：' + m.message))
        }
        worker.onerror = (e) => end(new Error('GIF 編碼失敗：' + (e.message || '背景執行緒錯誤')))
        pump()
      })
      .catch((e) => end(e))
  })
}

/** 解析 GIF 有幾格（測試用，也用來確認輸出正確） */
export function countGifFrames(bytes: Uint8Array): number {
  let i = 13
  const flags = bytes[10]
  if (flags & 0x80) i += 3 * (1 << ((flags & 7) + 1))
  let frames = 0
  while (i < bytes.length) {
    const b = bytes[i]
    if (b === 0x2c) {
      frames++
      const f = bytes[i + 9]
      i += 10
      if (f & 0x80) i += 3 * (1 << ((f & 7) + 1))
      i++ // LZW min code size
      while (i < bytes.length && bytes[i] !== 0) i += bytes[i] + 1
      i++
    } else if (b === 0x21) {
      i += 2
      while (i < bytes.length && bytes[i] !== 0) i += bytes[i] + 1
      i++
    } else if (b === 0x3b) break
    else break
  }
  return frames
}

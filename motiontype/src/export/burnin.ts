import { renderFrame } from '../engine/render'
import type { Project } from '../engine/types'
import { ensureFonts } from '../engine/fonts'
import { Cancelled, makeSurface } from './frames'
import type { Progress } from './zip'
import type { VideoResult } from './video'
import { hasSound } from '../audio/render'

/**
 * 把字幕與文字圖層「燒」進使用者的影片：
 * Mediabunny Conversion 逐格解碼 → 用同一套 renderFrame 疊字 → 重新編碼，原音軌直接保留。
 * 影片全程在本機處理，不會上傳。
 */
export async function burnIn(p: Project, video: Blob, opts: { res: number; images?: Map<string, CanvasImageSource> }, onProgress: Progress, signal: AbortSignal): Promise<VideoResult> {
  const mb = await import('mediabunny')
  await ensureFonts(p)
  const input = new mb.Input({ source: new mb.BlobSource(video), formats: mb.ALL_FORMATS })
  const track = await input.getPrimaryVideoTrack()
  if (!track) throw new Error('這個檔案沒有影像')
  if (!(await track.canDecode())) throw new Error('這個瀏覽器無法解碼這支影片的格式，請先轉成 H.264 MP4')
  const dw = await track.getDisplayWidth()
  const dh = await track.getDisplayHeight()
  const k = Math.min(1, opts.res / Math.min(dw, dh))
  const W = Math.round((dw * k) / 2) * 2
  const H = Math.round((dh * k) / 2) * 2
  const frameCanvas = makeSurface(W, H)
  const fctx = frameCanvas.getContext('2d') as OffscreenCanvasRenderingContext2D
  const out = makeSurface(W, H)
  const octx = out.getContext('2d') as OffscreenCanvasRenderingContext2D
  const scale = W / p.width
  const duration = await input.computeDuration()
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const { detectCaps } = await import('./capabilities')
  const caps = await detectCaps()
  const codec = caps.mp4 ?? 'avc'
  const conv = await mb.Conversion.init({
    input,
    output,
    showWarnings: false,
    video: {
      codec,
      quality: mb.QUALITY_HIGH,
      forceTranscode: true,
      processedWidth: W,
      processedHeight: H,
      process: (sample) => {
        sample.drawWithFit(fctx, { fit: 'cover' })
        renderFrame({ ...p, background: { type: 'video', asset: '' } }, sample.timestamp * 1000, octx, { scale, videoFrame: frameCanvas, images: opts.images })
        return out
      },
    },
    audio: { codec: 'aac' },
  })
  if (!conv.isValid) {
    // 音軌無法轉成 AAC 時，去掉音軌再試
    const reasons = conv.discardedTracks.map((d) => d.reason).join('、')
    throw new Error('無法處理這支影片（' + (reasons || '格式不支援') + '）')
  }
  let frames = 0
  conv.onProgress = (pr) => {
    frames++
    onProgress(Math.round(pr * 1000), 1000)
  }
  const onAbort = () => void conv.cancel()
  signal.addEventListener('abort', onAbort)
  try {
    await conv.execute()
  } catch (e) {
    if (signal.aborted) throw new Cancelled()
    throw e
  } finally {
    signal.removeEventListener('abort', onAbort)
  }
  void duration
  return { blob: new Blob([target.buffer!], { type: 'video/mp4' }), codec, container: 'mp4', frames, via: 'webcodecs', audio: false, audioNote: hasSound(p) ? '燒錄字幕會保留影片原音，音效沒有混進去；需要的話可另外下載音效 WAV' : undefined }
}

/** 讀取影片長度與尺寸（上傳影片時用） */
export async function videoInfo(blob: Blob) {
  const mb = await import('mediabunny')
  const input = new mb.Input({ source: new mb.BlobSource(blob), formats: mb.ALL_FORMATS })
  const track = await input.getPrimaryVideoTrack()
  if (!track) throw new Error('這個檔案沒有影像')
  return { width: await track.getDisplayWidth(), height: await track.getDisplayHeight(), duration: await input.computeDuration(), canDecode: await track.canDecode(), hasAudio: !!(await input.getPrimaryAudioTrack()) }
}

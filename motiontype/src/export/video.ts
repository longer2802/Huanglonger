import type { Project } from '../engine/types'
import { detectCaps } from './capabilities'
import { Cancelled, frameCount, frameTime, makeRenderer, makeSurface, type FrameSpec } from './frames'
import type { Progress } from './zip'

export interface VideoOpts {
  fps: number
  durationMs: number
  container: 'mp4' | 'webm'
  alpha?: boolean
}

export interface VideoResult {
  blob: Blob
  codec: string
  container: 'mp4' | 'webm'
  frames: number
  /** 透明 WebM：實際解碼檢查過是否保有透明度 */
  alphaVerified?: boolean
  via: 'webcodecs' | 'mediarecorder'
}

/**
 * 影片匯出：WebCodecs + Mediabunny 逐格編碼（固定 FPS，與預覽同一套 renderFrame）。
 * 不支援 WebCodecs 時改用 MediaRecorder 即時錄製畫布（備援，速度等於播放時間）。
 */
export async function exportVideo(p: Project, spec: FrameSpec & VideoOpts, onProgress: Progress, signal: AbortSignal): Promise<VideoResult> {
  const caps = await detectCaps()
  const codec = spec.container === 'mp4' ? caps.mp4 : caps.webm
  if (!caps.webcodecs || !codec) {
    if (spec.alpha) throw new Error('這個瀏覽器無法輸出透明影片，請改用「PNG 序列 ZIP」')
    if (!caps.recorder) throw new Error('這個瀏覽器不支援影片編碼，請改用 GIF 或 PNG 序列')
    return recordFallback(p, spec, caps.recorder, onProgress, signal)
  }
  const mb = await import('mediabunny')
  const r = await makeRenderer(p, { ...spec, even: true })
  const total = frameCount(spec.durationMs, spec.fps)
  const target = new mb.BufferTarget()
  const output = new mb.Output({
    format: spec.container === 'mp4' ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat(),
    target,
  })
  const source = new mb.CanvasSource(r.canvas, {
    codec,
    quality: mb.QUALITY_HIGH,
    keyFrameInterval: 1,
    alpha: spec.alpha ? 'keep' : 'discard',
  })
  output.addVideoTrack(source, { frameRate: spec.fps })
  await output.start()
  try {
    for (let i = 0; i < total; i++) {
      if (signal.aborted) throw new Cancelled()
      r.render(frameTime(p, i, spec.fps))
      await source.add(i / spec.fps, 1 / spec.fps)
      onProgress(i + 1, total)
    }
    await output.finalize()
  } catch (e) {
    await output.cancel().catch(() => undefined)
    throw e
  }
  const blob = new Blob([target.buffer!], { type: spec.container === 'mp4' ? 'video/mp4' : 'video/webm' })
  let alphaVerified: boolean | undefined
  if (spec.alpha) alphaVerified = await verifyAlpha(blob, p.duration > 600 ? 0.5 : 0)
  return { blob, codec, container: spec.container, frames: total, alphaVerified, via: 'webcodecs' }
}

/** 把影片解碼回來，檢查是否真的有透明像素（避免宣稱透明但其實是黑底） */
export async function verifyAlpha(blob: Blob, at: number): Promise<boolean> {
  try {
    const mb = await import('mediabunny')
    const input = new mb.Input({ source: new mb.BlobSource(blob), formats: mb.ALL_FORMATS })
    const track = await input.getPrimaryVideoTrack()
    if (!track) return false
    if (!(await track.canDecode())) return false
    const sink = new mb.CanvasSink(track, { alpha: true, width: 160 })
    const w = await sink.getCanvas(at)
    if (!w) return false
    const c = w.canvas as OffscreenCanvas | HTMLCanvasElement
    const x = c.getContext('2d') as CanvasRenderingContext2D
    const d = x.getImageData(0, 0, c.width, c.height).data
    for (let i = 3; i < d.length; i += 4) if (d[i] < 200) return true
    return false
  } catch {
    return false
  }
}

/** 讀取影片資訊（測試與匯出結果顯示用） */
export async function probeVideo(blob: Blob) {
  const mb = await import('mediabunny')
  const input = new mb.Input({ source: new mb.BlobSource(blob), formats: mb.ALL_FORMATS })
  const track = await input.getPrimaryVideoTrack()
  const duration = await input.computeDuration()
  let frames = 0
  if (track) {
    const sink = new mb.EncodedPacketSink(track)
    for await (const _ of sink.packets()) {
      void _
      frames++
    }
  }
  return { duration, frames, width: track?.displayWidth ?? 0, height: track?.displayHeight ?? 0, codec: track?.codec ?? null }
}

/** 備援：MediaRecorder 即時錄製（不保證每一格都精準，但大多數舊瀏覽器可用） */
async function recordFallback(p: Project, spec: FrameSpec & VideoOpts, mime: string, onProgress: Progress, signal: AbortSignal): Promise<VideoResult> {
  const r = await makeRenderer(p, { ...spec, even: true })
  // captureStream 需要畫面上的 canvas 元素
  let el: HTMLCanvasElement
  if (r.canvas instanceof HTMLCanvasElement) el = r.canvas
  else {
    el = document.createElement('canvas')
    el.width = r.width
    el.height = r.height
  }
  const ctx = el.getContext('2d')!
  const stream = el.captureStream(spec.fps)
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 })
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const total = frameCount(spec.durationMs, spec.fps)
  const done = new Promise<void>((res) => (rec.onstop = () => res()))
  rec.start(250)
  const t0 = performance.now()
  await new Promise<void>((res, rej) => {
    const step = () => {
      if (signal.aborted) {
        rec.stop()
        return rej(new Cancelled())
      }
      const elapsed = performance.now() - t0
      const i = Math.min(total - 1, Math.floor((elapsed / 1000) * spec.fps))
      r.render(frameTime(p, i, spec.fps))
      if (el !== r.canvas) {
        ctx.clearRect(0, 0, el.width, el.height)
        ctx.drawImage(r.canvas as CanvasImageSource, 0, 0)
      }
      onProgress(i + 1, total)
      if (elapsed >= spec.durationMs) return res()
      requestAnimationFrame(step)
    }
    step()
  })
  rec.stop()
  await done
  stream.getTracks().forEach((t) => t.stop())
  const type = mime.split(';')[0]
  void makeSurface
  return { blob: new Blob(chunks, { type }), codec: mime, container: type.includes('mp4') ? 'mp4' : 'webm', frames: total, via: 'mediarecorder' }
}

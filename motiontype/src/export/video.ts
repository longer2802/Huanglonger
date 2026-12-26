import type { Project } from '../engine/types'
import { detectCaps } from './capabilities'
import { Cancelled, frameCount, frameTime, makeRenderer, makeSurface, type FrameSpec } from './frames'
import type { Progress } from './zip'
import { hasSound, renderSoundtrack } from '../audio/render'

export interface VideoOpts {
  fps: number
  durationMs: number
  container: 'mp4' | 'webm'
  alpha?: boolean
  /** 預設 true：有音效就一起編進影片 */
  withAudio?: boolean
}

export interface VideoResult {
  blob: Blob
  codec: string
  container: 'mp4' | 'webm'
  frames: number
  /** 透明 WebM：實際解碼檢查過是否保有透明度 */
  alphaVerified?: boolean
  via: 'webcodecs' | 'mediarecorder'
  /** 影片裡有沒有音效音軌 */
  audio: boolean
  /** 有音效但這個瀏覽器無法編碼聲音時的說明 */
  audioNote?: string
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
  // 音效音軌：與預覽同一段離線合成的聲音
  let audioSrc: InstanceType<typeof mb.AudioBufferSource> | null = null
  let soundtrack: AudioBuffer | null = null
  let audioNote: string | undefined
  if (spec.withAudio !== false && hasSound(p)) {
    soundtrack = await renderSoundtrack({ ...p, duration: spec.durationMs }, 48000).catch(() => null)
    // MP4 優先 AAC（iPhone 相容最好），不支援時改用 Opus
    const cands: ('aac' | 'opus')[] = spec.container === 'mp4' ? ['aac', 'opus'] : ['opus']
    let aCodec: 'aac' | 'opus' | null = null
    for (const c of soundtrack ? cands : []) {
      if (await mb.canEncodeAudio(c, { numberOfChannels: 2, sampleRate: 48000, bitrate: 160_000 }).catch(() => false)) {
        aCodec = c
        break
      }
    }
    if (soundtrack && aCodec) {
      audioSrc = new mb.AudioBufferSource({ codec: aCodec, bitrate: 160_000 })
      output.addAudioTrack(audioSrc)
      if (aCodec === 'opus' && spec.container === 'mp4') audioNote = '聲音以 Opus 編碼（舊版 iPhone 可能無聲，可另外下載 WAV）'
    } else if (soundtrack) {
      audioNote = '這個瀏覽器無法把聲音編進影片，已輸出無聲影片；可另外下載音效 WAV 自行合併'
      soundtrack = null
    }
  }
  await output.start()
  try {
    for (let i = 0; i < total; i++) {
      if (signal.aborted) throw new Cancelled()
      r.render(frameTime(p, i, spec.fps))
      await source.add(i / spec.fps, 1 / spec.fps)
      onProgress(i + 1, total)
    }
    if (audioSrc && soundtrack) await audioSrc.add(soundtrack)
    await output.finalize()
  } catch (e) {
    await output.cancel().catch(() => undefined)
    throw e
  }
  const blob = new Blob([target.buffer!], { type: spec.container === 'mp4' ? 'video/mp4' : 'video/webm' })
  let alphaVerified: boolean | undefined
  if (spec.alpha) alphaVerified = await verifyAlpha(blob, p.duration > 600 ? 0.5 : 0)
  return { blob, codec, container: spec.container, frames: total, alphaVerified, via: 'webcodecs', audio: !!audioSrc, audioNote }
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
  // 音效：用即時播放接到錄影串流（MediaRecorder 只能即時錄）
  let actx: AudioContext | null = null
  let asrc: AudioBufferSourceNode | null = null
  const soundtrack = spec.withAudio !== false && hasSound(p) ? await renderSoundtrack({ ...p, duration: spec.durationMs }, 48000).catch(() => null) : null
  if (soundtrack) {
    actx = new AudioContext()
    await actx.resume().catch(() => undefined)
    const dest = actx.createMediaStreamDestination()
    asrc = actx.createBufferSource()
    asrc.buffer = soundtrack
    asrc.connect(dest)
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t))
  }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 })
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const total = frameCount(spec.durationMs, spec.fps)
  const done = new Promise<void>((res) => (rec.onstop = () => res()))
  rec.start(250)
  asrc?.start()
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
  void actx?.close()
  const type = mime.split(';')[0]
  void makeSurface
  return { blob: new Blob(chunks, { type }), codec: mime, container: type.includes('mp4') ? 'mp4' : 'webm', frames: total, via: 'mediarecorder', audio: !!soundtrack }
}

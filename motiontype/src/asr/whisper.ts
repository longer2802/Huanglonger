import type { Cue } from '../engine/types'
import { uid } from '../engine/math'

/**
 * 選用的本機語音辨識（Whisper，Transformers.js）。
 * - 只有使用者按下「下載模型」才會下載；模型存在瀏覽器快取，影片不會上傳。
 * - 回傳的是「句子級」時間，不是逐字時間；介面上會標示。
 */
export const ASR_MODELS = [
  { id: 'onnx-community/whisper-tiny', label: '輕量（約 40MB，速度快）', size: 40 },
  { id: 'onnx-community/whisper-base', label: '標準（約 80MB，較準確）', size: 80 },
] as const

const TRANSFORMERS_CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2'
type AsrPipe = (audio: Float32Array, opts: Record<string, unknown>) => Promise<unknown>
type TransformersModule = {
  pipeline: (task: string, model: string, opts: Record<string, unknown>) => Promise<AsrPipe>
  env: { allowLocalModels: boolean }
}

export function asrSupport() {
  const webgpu = typeof navigator !== 'undefined' && 'gpu' in navigator
  const wasm = typeof WebAssembly !== 'undefined'
  return { webgpu, wasm, ok: wasm }
}

/** 把影片／音檔解碼成 16kHz 單聲道（Whisper 需要的格式） */
export async function decodeAudio16k(blob: Blob): Promise<Float32Array> {
  const buf = await blob.arrayBuffer()
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new AC()
  try {
    const audio = await ctx.decodeAudioData(buf)
    const off = new OfflineAudioContext(1, Math.ceil(audio.duration * 16000), 16000)
    const src = off.createBufferSource()
    src.buffer = audio
    src.connect(off.destination)
    src.start()
    const r = await off.startRendering()
    return r.getChannelData(0)
  } finally {
    void ctx.close()
  }
}

export async function transcribe(blob: Blob, model: string, onStatus: (s: string, pct?: number) => void, signal: AbortSignal): Promise<Cue[]> {
  onStatus('解碼音訊…')
  const audio = await decodeAudio16k(blob)
  if (signal.aborted) throw new DOMException('aborted', 'AbortError')
  onStatus('載入模型（第一次需要下載）…', 0)
  // 從 CDN 動態載入（約 1MB JS + 推論引擎），平常不會下載，也不打包進網站
  const mod = (await import(/* @vite-ignore */ TRANSFORMERS_CDN)) as TransformersModule
  const { pipeline, env } = mod
  env.allowLocalModels = false
  const files = new Map<string, number>()
  const asr = await pipeline('automatic-speech-recognition', model, {
    device: asrSupport().webgpu ? 'webgpu' : 'wasm',
    dtype: 'q8',
    progress_callback: (p: { status: string; file?: string; progress?: number }) => {
      if (p.status === 'progress' && p.file) {
        files.set(p.file, p.progress ?? 0)
        const avg = [...files.values()].reduce((a, b) => a + b, 0) / files.size
        onStatus('下載模型中…', Math.round(avg))
      }
    },
  })
  if (signal.aborted) throw new DOMException('aborted', 'AbortError')
  onStatus('辨識中（在你的裝置上執行，可能需要一點時間）…')
  const out = (await asr(audio, { language: 'chinese', task: 'transcribe', return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 })) as { text: string; chunks?: { text: string; timestamp: [number, number | null] }[] }
  const chunks = out.chunks ?? [{ text: out.text, timestamp: [0, audio.length / 16000] as [number, number] }]
  return chunks
    .map((c) => ({ id: uid(), start: Math.round(c.timestamp[0] * 1000), end: Math.round((c.timestamp[1] ?? c.timestamp[0] + 2) * 1000), text: c.text.trim() }))
    .filter((c) => c.text && c.end > c.start)
}

/** 波形（給字幕時間軸）：每個區段的最大音量 */
export async function waveform(blob: Blob, buckets = 600): Promise<{ peaks: Float32Array; duration: number }> {
  const data = await decodeAudio16k(blob)
  const peaks = new Float32Array(buckets)
  const step = Math.max(1, Math.floor(data.length / buckets))
  for (let i = 0; i < buckets; i++) {
    let m = 0
    for (let j = i * step; j < Math.min(data.length, (i + 1) * step); j += 4) m = Math.max(m, Math.abs(data[j]))
    peaks[i] = m
  }
  return { peaks, duration: data.length / 16000 }
}

// 錄音：依瀏覽器挑選格式（Chrome：webm/opus、Safari：mp4/aac），錄完統一轉成 WAV
import { audioCtx } from './engine'
import { encodeWav, normalize, trimSilence } from './pcm'

export const OUT_RATE = 22050

export function recordSupport(): { ok: boolean; mime: string; reason?: string } {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return { ok: false, mime: '', reason: '這個瀏覽器不能使用麥克風（需要 HTTPS）' }
  if (typeof MediaRecorder === 'undefined') return { ok: false, mime: '', reason: '這個瀏覽器不支援錄音（MediaRecorder）' }
  const c = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/aac']
  const mime = c.find((m) => MediaRecorder.isTypeSupported?.(m)) ?? ''
  return { ok: true, mime }
}

export class Recorder {
  private rec: MediaRecorder | null = null
  private chunks: Blob[] = []
  private stream: MediaStream | null = null
  async start() {
    const s = recordSupport()
    if (!s.ok) throw new Error(s.reason)
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    this.chunks = []
    this.rec = new MediaRecorder(this.stream, s.mime ? { mimeType: s.mime } : undefined)
    this.rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data) }
    this.rec.start()
  }
  stop(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const r = this.rec
      if (!r) return reject(new Error('尚未開始錄音'))
      r.onstop = () => {
        this.stream?.getTracks().forEach((t) => t.stop())
        resolve(new Blob(this.chunks, { type: r.mimeType || 'audio/webm' }))
      }
      r.stop()
    })
  }
  cancel() { try { this.rec?.stop() } catch { /* 已停止 */ } this.stream?.getTracks().forEach((t) => t.stop()) }
}

/** 任何格式的錄音／上傳音檔 → 解碼 → 單聲道 → 裁切頭尾靜音 → 音量正規化 → 22.05kHz WAV */
export async function toWav(input: Blob | ArrayBuffer, opt: { gain?: number; trim?: boolean } = {}): Promise<ArrayBuffer> {
  let x = await toMono(input)
  if (opt.trim !== false) x = trimSilence(x, OUT_RATE)
  if (x.length < OUT_RATE * 0.05) throw new Error('錄音太短或沒有聲音，請再錄一次')
  return encodeWav(normalize(x, 0.89, opt.gain ?? 1), OUT_RATE)
}

/** 解碼成 22.05kHz 單聲道 */
export async function toMono(input: Blob | ArrayBuffer): Promise<Float32Array> {
  const c = audioCtx()
  if (!c) throw new Error('瀏覽器不支援 Web Audio')
  const buf = input instanceof Blob ? await input.arrayBuffer() : input
  const decoded = await c.decodeAudioData(buf.slice(0))
  const frames = Math.ceil(decoded.duration * OUT_RATE)
  const off = new OfflineAudioContext(1, Math.max(1, frames), OUT_RATE)
  const s = off.createBufferSource()
  s.buffer = decoded; s.connect(off.destination); s.start()
  const r = await off.startRendering()
  return r.getChannelData(0)
}

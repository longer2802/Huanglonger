'use client'
// 麥克風錄音：只在使用者按下按鈕後才要求權限，錄完立即關閉麥克風；音訊只存在記憶體，不寫入裝置
import type { RecognitionResult } from './recognition'

export function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  for (const m of ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus']) if (MediaRecorder.isTypeSupported?.(m)) return m
  return ''
}

export const canRecord = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

export async function recordClip(seconds: number, onTick?: (left: number) => void, signal?: AbortSignal): Promise<{ blob: Blob; captureStart: number }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } })
  try {
    const mime = pickMime()
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined)
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    const done = new Promise<void>((res) => (rec.onstop = () => res()))
    const captureStart = performance.now()
    rec.start()
    for (let left = seconds; left > 0; left--) {
      onTick?.(left)
      await new Promise((r) => setTimeout(r, 1000))
      if (signal?.aborted) break
    }
    rec.stop()
    await done
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError')
    return { blob: new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }), captureStart }
  } finally {
    stream.getTracks().forEach((t) => t.stop())
  }
}

export interface RecognizeResponse {
  result?: RecognitionResult | null
  error?: string
  message?: string
}

export async function sendForRecognition(blob: Blob): Promise<RecognizeResponse> {
  const fd = new FormData()
  fd.append('audio', blob, 'clip')
  const r = await fetch('/api/recognize', { method: 'POST', body: fd })
  try {
    return (await r.json()) as RecognizeResponse
  } catch {
    return { error: 'upstream', message: '辨識服務暫時無法使用，請改用手動搜尋。' }
  }
}

export interface ServerStatus {
  recognition: 'available' | 'disabled' | 'no_token' | 'daily' | 'total' | 'busy'
  message: string | null
  provider: string
  remaining: { today: number; total: number } | null
}

export async function fetchStatus(): Promise<ServerStatus> {
  try {
    const r = await fetch('/api/status', { cache: 'no-store' })
    return (await r.json()) as ServerStatus
  } catch {
    return { recognition: 'disabled', message: '目前離線，無法使用音樂辨識。', provider: 'AudD', remaining: null }
  }
}

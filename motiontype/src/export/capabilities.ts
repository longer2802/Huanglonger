/** 匯出能力偵測：實際問瀏覽器能不能編碼，而不是只看瀏覽器名稱 */
export interface Caps {
  webcodecs: boolean
  mp4: 'avc' | 'hevc' | 'av1' | 'vp9' | null // MP4 可用的編碼
  webm: 'vp9' | 'vp8' | 'av1' | null
  alphaWebm: boolean // 能否輸出帶透明度的 WebM（VP9 alpha）
  recorder: string | null // MediaRecorder 備援格式
  share: boolean
  offscreen: boolean
}

let cached: Promise<Caps> | null = null

export function detectCaps(dims = { width: 1080, height: 1920 }): Promise<Caps> {
  if (cached) return cached
  cached = (async () => {
    const webcodecs = typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined'
    let mp4: Caps['mp4'] = null
    let webm: Caps['webm'] = null
    let alphaWebm = false
    if (webcodecs) {
      try {
        const { canEncodeVideo } = await import('mediabunny')
        for (const c of ['avc', 'hevc', 'av1', 'vp9'] as const) {
          if (await canEncodeVideo(c, dims)) {
            mp4 = c
            break
          }
        }
        for (const c of ['vp9', 'vp8', 'av1'] as const) {
          if (await canEncodeVideo(c, dims)) {
            webm = c
            break
          }
        }
        // VP9／VP8 透明度：isConfigSupported 常回報不支援，但 Mediabunny 會另外編碼 alpha，
        // 所以只要有 VP9／VP8 就允許嘗試，輸出後一定解碼檢查（verifyAlpha），失敗再建議 PNG 序列
        alphaWebm = webm === 'vp9' || webm === 'vp8'
      } catch {
        // 不支援就走備援
      }
    }
    let recorder: string | null = null
    if (typeof MediaRecorder !== 'undefined') {
      for (const t of ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) {
        if (MediaRecorder.isTypeSupported(t)) {
          recorder = t
          break
        }
      }
    }
    const share = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function'
    return { webcodecs, mp4, webm, alphaWebm, recorder, share, offscreen: typeof OffscreenCanvas !== 'undefined' }
  })()
  return cached
}

/** 測試用：強制重新偵測 */
export function resetCaps() {
  cached = null
}

export const CODEC_LABEL: Record<string, string> = { avc: 'H.264', hevc: 'H.265', av1: 'AV1', vp9: 'VP9', vp8: 'VP8' }

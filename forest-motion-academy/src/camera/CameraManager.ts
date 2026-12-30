/**
 * 攝影機管理：只要求影像，不要求麥克風。
 * 影像只送進本機的 MediaPipe 辨識，不上傳、不錄影、不存檔。
 */
export type CameraError = 'denied' | 'notFound' | 'inUse' | 'insecure' | 'unsupported' | 'interrupted' | 'unknown'

export const CAMERA_ERROR_TEXT: Record<CameraError, string> = {
  denied: '沒有攝影機權限。請在瀏覽器網址列旁的設定中允許使用相機，再重新整理。',
  notFound: '找不到攝影機。請確認裝置有鏡頭，或接上 USB 攝影機。',
  inUse: '攝影機正被其他 App 使用中。請關閉視訊通話或其他相機 App 後再試一次。',
  insecure: '需要使用 HTTPS 網址才能開啟攝影機。',
  unsupported: '這個瀏覽器不支援攝影機。建議使用最新版 Safari、Chrome 或 Edge。',
  interrupted: '攝影機畫面中斷了，正在嘗試恢復…',
  unknown: '攝影機無法開啟，請重新整理後再試。',
}

export interface CameraOptions {
  facingMode?: 'user' | 'environment'
  deviceId?: string
  width?: number
  height?: number
}

export function mapCameraError(e: unknown): CameraError {
  const name = (e as { name?: string })?.name ?? ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return 'denied'
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return 'notFound'
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'inUse'
  if (name === 'SecurityError') return 'insecure'
  if (name === 'TypeError') return 'unsupported'
  return 'unknown'
}

export class CameraManager {
  stream: MediaStream | null = null
  video: HTMLVideoElement | null = null
  options: CameraOptions = { facingMode: 'user', width: 640, height: 480 }
  onInterrupted?: () => void
  private onEnded = () => this.onInterrupted?.()

  static supported() {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
  }

  async listDevices(): Promise<MediaDeviceInfo[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return []
    return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
  }

  async start(video: HTMLVideoElement, opts: CameraOptions = {}): Promise<void> {
    if (!window.isSecureContext) throw Object.assign(new Error('insecure'), { code: 'insecure' as CameraError })
    if (!CameraManager.supported()) throw Object.assign(new Error('unsupported'), { code: 'unsupported' as CameraError })
    this.stop()
    this.options = { ...this.options, ...opts }
    const { facingMode, deviceId, width, height } = this.options
    const want: MediaTrackConstraints = {
      width: { ideal: width },
      height: { ideal: height },
      frameRate: { ideal: 30, max: 30 },
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode }),
    }
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: want, audio: false })
    } catch (e) {
      // 解析度或鏡頭條件不符時，退回最寬鬆的設定再試一次
      if ((e as Error).name === 'OverconstrainedError') stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      else throw Object.assign(new Error(String(e)), { code: mapCameraError(e) })
    }
    this.stream = stream
    this.video = video
    // iOS Safari：必須 playsinline + muted 才能在頁面內自動播放
    video.setAttribute('playsinline', '')
    video.setAttribute('webkit-playsinline', '')
    video.muted = true
    video.autoplay = true
    video.srcObject = stream
    stream.getVideoTracks().forEach((t) => t.addEventListener('ended', this.onEnded))
    await video.play().catch(() => {})
    if (!video.videoWidth) await new Promise<void>((r) => video.addEventListener('loadedmetadata', () => r(), { once: true }))
  }

  /** 停止所有 MediaStreamTrack，鏡頭指示燈會熄滅 */
  stop() {
    this.stream?.getTracks().forEach((t) => {
      t.removeEventListener('ended', this.onEnded)
      t.stop()
    })
    this.stream = null
    if (this.video) {
      this.video.pause()
      this.video.srcObject = null
    }
  }

  get active() {
    return !!this.stream?.getVideoTracks().some((t) => t.readyState === 'live')
  }
}

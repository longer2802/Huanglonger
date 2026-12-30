import type { PoseLandmarker } from '@mediapipe/tasks-vision'
import { toDisplay, type PoseFrame } from './landmarks'

export type ModelVariant = 'lite' | 'full'
export type EngineError = 'modelLoad' | 'wasmLoad' | 'unknown'

/**
 * MediaPipe Pose Landmarker（VIDEO 模式）。
 * WASM 與模型檔都從本站 /wasm、/models 讀取（Apache-2.0），不使用第三方 CDN。
 * 先嘗試 GPU，失敗自動改用 CPU。
 */
export class PoseDetectionEngine {
  private lm: PoseLandmarker | null = null
  delegate: 'GPU' | 'CPU' | null = null
  model: ModelVariant = 'lite'
  numPoses = 1
  private lastTs = 0

  async load(model: ModelVariant, numPoses: number): Promise<void> {
    this.close()
    // 動態載入：首頁不需要下載 MediaPipe 程式
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision')
    let fileset
    try {
      fileset = await FilesetResolver.forVisionTasks('/wasm')
    } catch (e) {
      throw Object.assign(new Error('wasm ' + String(e)), { code: 'wasmLoad' as EngineError })
    }
    const opts = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: `/models/pose_landmarker_${model}.task`, delegate },
      runningMode: 'VIDEO' as const,
      numPoses,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
      outputSegmentationMasks: false,
    })
    let lastErr: unknown
    for (const d of ['GPU', 'CPU'] as const) {
      try {
        this.lm = await PoseLandmarker.createFromOptions(fileset, opts(d))
        this.delegate = d
        break
      } catch (e) {
        lastErr = e
      }
    }
    if (!this.lm) throw Object.assign(new Error('model ' + String(lastErr)), { code: 'modelLoad' as EngineError })
    this.model = model
    this.numPoses = numPoses
  }

  get ready() {
    return !!this.lm
  }

  /** 同步辨識一個影格（只處理最新影格，不排隊）。mirror：顯示是否鏡像 */
  detect(video: HTMLVideoElement, t: number, mirror: boolean): PoseFrame | null {
    if (!this.lm || video.readyState < 2 || !video.videoWidth) return null
    // MediaPipe 要求時間戳嚴格遞增
    const ts = Math.max(t, this.lastTs + 1)
    this.lastTs = ts
    let frame: PoseFrame | null = null
    this.lm.detectForVideo(video, ts, (res) => {
      frame = { t, poses: res.landmarks.map((l) => toDisplay(l, mirror)), aspect: video.videoWidth / video.videoHeight }
    })
    return frame
  }

  close() {
    this.lm?.close()
    this.lm = null
    this.delegate = null
  }
}

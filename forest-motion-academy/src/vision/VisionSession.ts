import { CameraManager, mapCameraError, type CameraError, type CameraOptions } from '../camera/CameraManager'
import { PoseDetectionEngine, type EngineError, type ModelVariant } from './PoseDetectionEngine'
import { PerformanceMonitor, adaptDecision } from './PerformanceMonitor'
import { PlayerTracker, type TrackedPlayer } from '../tracking/PlayerTracker'
import { GestureRecognizer, type GestureState } from '../gestures/GestureRecognizer'
import { DEFAULT_CALIB, type PlayerCalib } from '../calibration/types'
import { PERFORMANCE, type PerformanceMode } from './config'
import type { PoseFrame } from './landmarks'

export interface PlayerView extends TrackedPlayer {
  gesture: GestureState
}

export interface VisionSnapshot {
  t: number
  players: PlayerView[]
  /** 畫面中偵測到的人數 */
  detected: number
  frame: PoseFrame
}

export type VisionStatus = 'idle' | 'starting' | 'loadingModel' | 'running' | 'paused' | 'interrupted' | 'error'

export interface VisionError {
  kind: 'camera' | 'engine'
  code: CameraError | EngineError
}

type Listener = (s: VisionSnapshot) => void

/**
 * 整合 攝影機 → MediaPipe 辨識 → 平滑 → 玩家追蹤 → 手勢辨識 的單一入口。
 * - 只處理「最新」影格，辨識是同步的，不會累積過期任務。
 * - 支援 requestVideoFrameCallback（只在有新影格時辨識），否則用 requestAnimationFrame。
 * - 推論延遲過高時自動降低頻率或改用輕量模型。
 */
export class VisionSession {
  camera = new CameraManager()
  engine = new PoseDetectionEngine()
  perf = new PerformanceMonitor()
  tracker = new PlayerTracker(1)
  recognizers: GestureRecognizer[] = [new GestureRecognizer({ ...DEFAULT_CALIB })]
  status: VisionStatus = 'idle'
  error: VisionError | null = null
  mirror = true
  mode: PerformanceMode = 'standard'
  detectFps = PERFORMANCE.standard.detectFps
  slowDevice = false
  last: VisionSnapshot | null = null
  /** 測試模式：骨架資料來自自動測試注入（畫面會明確標示），不是攝影機 */
  testMode = false
  private listeners = new Set<Listener>()
  private statusListeners = new Set<() => void>()
  private video: HTMLVideoElement | null = null
  private loopId = 0
  private lastDetect = 0
  private slowSince: number | null = null
  private retries = 0

  subscribe(fn: Listener) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  onStatus(fn: () => void) {
    this.statusListeners.add(fn)
    return () => void this.statusListeners.delete(fn)
  }
  private setStatus(s: VisionStatus, err: VisionError | null = this.error) {
    this.status = s
    this.error = err
    this.statusListeners.forEach((f) => f())
  }

  setPlayers(n: number) {
    if (this.tracker.count !== n) this.tracker = new PlayerTracker(n)
    while (this.recognizers.length < n) this.recognizers.push(new GestureRecognizer({ ...DEFAULT_CALIB }))
    this.recognizers.length = n
    if (this.engine.ready && this.engine.numPoses !== n && this.video) void this.reloadModel(this.engine.model)
  }
  setCalib(i: number, c: PlayerCalib) {
    this.recognizers[i] = new GestureRecognizer(c)
  }
  calibOf(i: number) {
    return this.recognizers[i]?.calib ?? DEFAULT_CALIB
  }

  async start(video: HTMLVideoElement, players: number, opts: CameraOptions & { mode?: PerformanceMode } = {}) {
    this.video = video
    this.mode = opts.mode ?? this.mode
    const p = PERFORMANCE[this.mode]
    this.detectFps = p.detectFps
    this.setPlayers(players)
    this.setStatus('starting', null)
    try {
      this.camera.onInterrupted = () => this.handleInterrupt()
      await this.camera.start(video, { width: p.width, height: p.height, ...opts })
    } catch (e) {
      const code = (e as { code?: CameraError }).code ?? mapCameraError(e)
      this.setStatus('error', { kind: 'camera', code })
      return
    }
    if (!this.engine.ready || this.engine.numPoses !== players) {
      this.setStatus('loadingModel')
      try {
        await this.engine.load(p.model, players)
      } catch (e) {
        this.camera.stop()
        this.setStatus('error', { kind: 'engine', code: (e as { code?: EngineError }).code ?? 'unknown' })
        return
      }
    }
    this.retries = 0
    this.setStatus('running', null)
    this.loop()
  }

  private async reloadModel(model: ModelVariant) {
    const was = this.status
    this.setStatus('loadingModel')
    try {
      await this.engine.load(model, this.tracker.count)
      this.setStatus(was === 'loadingModel' ? 'running' : was)
    } catch {
      this.setStatus('error', { kind: 'engine', code: 'modelLoad' })
    }
  }

  private handleInterrupt() {
    if (this.status === 'idle') return
    this.setStatus('interrupted')
    // 鏡頭中斷（例如被其他 App 搶走、USB 拔掉）：每 2 秒嘗試恢復，最多 5 次
    const retry = () => {
      if (this.status !== 'interrupted' || !this.video) return
      if (this.retries++ >= 5) return this.setStatus('error', { kind: 'camera', code: 'interrupted' })
      this.camera
        .start(this.video)
        .then(() => {
          this.setStatus('running', null)
          this.loop()
        })
        .catch(() => setTimeout(retry, 2000))
    }
    setTimeout(retry, 1500)
  }

  pause() {
    if (this.status === 'running') this.setStatus('paused')
  }
  resume() {
    if (this.status === 'paused') {
      if (!this.camera.active) return this.handleInterrupt()
      this.setStatus('running')
      this.loop()
    }
  }

  private loop() {
    const id = ++this.loopId
    const v = this.video
    if (!v) return
    const useVfc = 'requestVideoFrameCallback' in v
    const step = (now: number) => {
      if (id !== this.loopId || this.status !== 'running') return
      this.perf.camera.tick(now)
      if (now - this.lastDetect >= 1000 / this.detectFps - 4) {
        this.lastDetect = now
        const t0 = performance.now()
        const frame = this.engine.detect(v, now, this.mirror)
        this.perf.latency(performance.now() - t0)
        if (frame && !this.testMode) this.process(frame)
        this.adapt(now)
      }
      schedule()
    }
    const schedule = () => {
      if (useVfc) (v as HTMLVideoElement & { requestVideoFrameCallback(cb: (now: number) => void): number }).requestVideoFrameCallback(step)
      else requestAnimationFrame(step)
    }
    schedule()
  }

  private adapt(now: number) {
    const d = adaptDecision(this.perf.latencyMs, this.detectFps, this.engine.model)
    if (!d) {
      this.slowSince = null
      return
    }
    this.slowSince ??= now
    if (now - this.slowSince < 3000) return
    this.slowSince = null
    if (d === 'liteModel') void this.reloadModel('lite')
    else if (d === 'lowerFps') this.detectFps = Math.max(10, this.detectFps - 5)
    else if (d === 'tooSlow') {
      this.slowDevice = true
      this.statusListeners.forEach((f) => f())
    }
  }

  /** 處理一個影格（攝影機辨識結果或測試注入） */
  process(frame: PoseFrame) {
    this.perf.detect.tick(frame.t)
    const tracked = this.tracker.update(frame.poses, frame.aspect, frame.t)
    const players = tracked.map((p, i) => ({ ...p, gesture: this.recognizers[i].update(p.reliable || p.status === 'outOfZone' ? p.body : null) }))
    const snap: VisionSnapshot = { t: frame.t, players, detected: frame.poses.length, frame }
    this.last = snap
    this.listeners.forEach((f) => f(snap))
  }

  /** 停止攝影機並釋放模型（離開遊戲頁面、遊戲結束時呼叫） */
  stop() {
    this.loopId++
    this.camera.stop()
    this.engine.close()
    this.video = null
    this.last = null
    this.testMode = false
    this.setStatus('idle', null)
  }
}

/** 全 App 共用一個辨識工作階段 */
export const vision = new VisionSession()

// 自動測試專用掛勾：只有以 VITE_TEST_HOOKS=1 建置時才存在，正式版不會包含
if (import.meta.env.VITE_TEST_HOOKS === '1' && typeof window !== 'undefined') {
  ;(window as unknown as { __fmaVision: unknown }).__fmaVision = {
    inject(poses: PoseFrame['poses'], t = performance.now(), aspect = 4 / 3) {
      vision.testMode = true
      if (vision.status !== 'running') {
        vision.status = 'running'
        vision.error = null
      }
      vision.process({ t, poses, aspect })
    },
    session: vision,
  }
}

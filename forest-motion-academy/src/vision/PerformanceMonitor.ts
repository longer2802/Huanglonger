/** 效能監控：各項 FPS 與推論延遲（以最近 2 秒的移動視窗計算） */
export class RateMeter {
  private ts: number[] = []
  tick(t: number) {
    this.ts.push(t)
    while (this.ts.length && t - this.ts[0] > 2000) this.ts.shift()
  }
  get fps() {
    if (this.ts.length < 2) return 0
    return ((this.ts.length - 1) * 1000) / (this.ts[this.ts.length - 1] - this.ts[0])
  }
}

export class PerformanceMonitor {
  camera = new RateMeter()
  detect = new RateMeter()
  render = new RateMeter()
  private lat: number[] = []
  latency(ms: number) {
    this.lat.push(ms)
    if (this.lat.length > 30) this.lat.shift()
  }
  get latencyMs() {
    return this.lat.length ? this.lat.reduce((a, b) => a + b, 0) / this.lat.length : 0
  }
  memoryMB(): number | null {
    const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
    return m ? m.usedJSHeapSize / 1048576 : null
  }
  /** 偵測影格平均間隔（毫秒），給搶答仲裁器調整確認時間與平手區間 */
  get frameIntervalMs() {
    const f = this.detect.fps
    return f > 0 ? 1000 / f : 50
  }
}

/**
 * 自動降載：推論延遲持續超過預算就逐步降低偵測頻率，再不行就改用輕量模型。
 * 回傳建議動作，由 VisionSession 執行。
 */
export function adaptDecision(latencyMs: number, detectFps: number, model: 'lite' | 'full'): 'lowerFps' | 'liteModel' | 'tooSlow' | null {
  const budget = 1000 / detectFps
  if (latencyMs < budget * 0.85) return null
  if (model === 'full') return 'liteModel'
  if (detectFps > 10) return 'lowerFps'
  if (latencyMs > 160) return 'tooSlow'
  return null
}

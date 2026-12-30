/** One Euro Filter：慢動作時強力平滑、快速動作時降低延遲（Casiez et al. 2012） */
export class OneEuro {
  private x?: number
  private dx = 0
  private t?: number
  constructor(
    private minCutoff = 1.6,
    private beta = 0.02,
    private dCutoff = 1,
  ) {}
  private alpha(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff)
    return 1 / (1 + tau / dt)
  }
  filter(value: number, tMs: number): number {
    if (this.x === undefined || this.t === undefined) {
      this.x = value
      this.t = tMs
      return value
    }
    const dt = Math.max(1e-3, (tMs - this.t) / 1000)
    this.t = tMs
    const dxRaw = (value - this.x) / dt
    this.dx = this.dx + this.alpha(this.dCutoff, dt) * (dxRaw - this.dx)
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx)
    this.x = this.x + this.alpha(cutoff, dt) * (value - this.x)
    return this.x
  }
  reset() {
    this.x = undefined
    this.t = undefined
    this.dx = 0
  }
}

/** 一整副骨架（33 點 × x、y）的平滑器 */
export class PoseSmoother {
  private fx: OneEuro[] = []
  private fy: OneEuro[] = []
  constructor(private cfg: { minCutoff: number; beta: number; dCutoff: number }) {}
  apply(pose: { x: number; y: number; v: number }[], t: number) {
    return pose.map((p, i) => {
      this.fx[i] ??= new OneEuro(this.cfg.minCutoff, this.cfg.beta, this.cfg.dCutoff)
      this.fy[i] ??= new OneEuro(this.cfg.minCutoff, this.cfg.beta, this.cfg.dCutoff)
      // 不可見的點不更新濾波器，避免把錯誤位置混進來
      if (p.v < 0.3) return p
      return { x: this.fx[i].filter(p.x, t), y: this.fy[i].filter(p.y, t), v: p.v }
    })
  }
  reset() {
    this.fx = []
    this.fy = []
  }
}

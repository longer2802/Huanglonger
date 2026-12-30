import type { Body } from '../vision/body'
import { GESTURE_CONFIG } from '../vision/config'

/** 一個漂浮答案的位置（顯示座標：x 為畫面寬度比例、y 為畫面高度比例） */
export interface Target {
  x: number
  y: number
  /** 半徑（畫面高度比例） */
  r: number
}

export interface Bounds {
  x0: number
  y0: number
  x1: number
  y1: number
}

/**
 * 依玩家手臂長度安排答案位置：放在肩膀周圍「伸手搆得到」的地方，
 * 避開題目區（上方）、畫面邊界與另一位玩家的區域，答案彼此不重疊。
 */
export function layoutTargets(b: Body, n: number, aspect: number, bounds: Bounds, zone: { x0: number; x1: number }): Target[] {
  const U = b.U
  const reach = U * 1.55 // 肩膀到手掌的距離（約 1.5～1.8 個肩寬）
  const r = Math.max(0.045, Math.min(0.09, U * 0.42))
  // 候選角度（0 = 正上方，順時針，單位度）；先放上方左右，再放兩側
  const angles = n <= 2 ? [-40, 40] : [-55, -18, 18, 55]
  const sx = b.shoulderC.x
  const sy = b.shoulderC.y - U * 0.25
  const zx0 = Math.max(bounds.x0, zone.x0) * aspect + r
  const zx1 = Math.min(bounds.x1, zone.x1) * aspect - r
  const y0 = bounds.y0 + r
  const y1 = bounds.y1 - r
  const out: Target[] = []
  for (let i = 0; i < n; i++) {
    const a = ((angles[i] ?? 0) * Math.PI) / 180
    let x = sx + Math.sin(a) * reach
    let y = sy - Math.cos(a) * reach
    x = Math.min(zx1, Math.max(zx0, x))
    y = Math.min(y1, Math.max(y0, y))
    out.push({ x, y, r })
  }
  // 互相推開，避免重疊
  for (let k = 0; k < 20; k++)
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const A = out[i], B = out[j]
        const d = Math.hypot(A.x - B.x, A.y - B.y)
        const min = A.r + B.r + 0.01
        if (d < min) {
          const push = (min - d) / 2 + 0.001
          const ux = d ? (A.x - B.x) / d : 1
          const uy = d ? (A.y - B.y) / d : 0
          A.x = Math.min(zx1, Math.max(zx0, A.x + ux * push))
          B.x = Math.min(zx1, Math.max(zx0, B.x - ux * push))
          A.y = Math.min(y1, Math.max(y0, A.y + uy * push))
          B.y = Math.min(y1, Math.max(y0, B.y - uy * push))
        }
      }
  return out.map((t) => ({ x: t.x / aspect, y: t.y, r: t.r }))
}

/** 手掌目前碰到哪個答案；兩隻手同時碰到不同答案時不判定（避免一次揮動觸發多個答案） */
export function touchedTarget(b: Body, targets: Target[], aspect: number): number | null {
  const hr = GESTURE_CONFIG.airTap.handRadiusU * b.U
  const hits = new Set<number>()
  for (const arm of [b.screenLeft, b.screenRight]) {
    if (arm.v < GESTURE_CONFIG.minVisibility) continue
    targets.forEach((t, i) => {
      if (Math.hypot(arm.hand.x - t.x * aspect, arm.hand.y - t.y) <= t.r + hr * 0.5) hits.add(i)
    })
  }
  return hits.size === 1 ? [...hits][0] : null
}

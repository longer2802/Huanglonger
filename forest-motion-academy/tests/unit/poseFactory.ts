import type { Pose } from '../../src/vision/landmarks'

/**
 * 測試專用：以參數產生人工的人體關鍵點（不是攝影機辨識結果）。
 * 座標為顯示座標（0～1），aspect 4:3。armL / armR 指「畫面左邊／右邊」那隻手。
 */
export type ArmPose = 'down' | 'up' | 'out' | 'head' | 'cross' | 'half'
export interface PoseSpec {
  cx?: number
  /** 肩寬（畫面高度比例） */
  U?: number
  armL?: ArmPose
  armR?: ArmPose
  leanDeg?: number
  squat?: number
  vis?: number
  /** 讓某些關鍵點不可見 */
  hide?: number[]
}
export const ASPECT = 4 / 3

export function makePose(s: PoseSpec = {}): Pose {
  const U = s.U ?? 0.16
  const cx = (s.cx ?? 0.5) * ASPECT
  const hipY = 0.62 + (s.squat ?? 0) * U * 1.6
  const torso = U * 1.6
  const lean = ((s.leanDeg ?? 0) * Math.PI) / 180
  const shC = { x: cx + Math.sin(lean) * torso, y: hipY - Math.cos(lean) * torso }
  const pts: { x: number; y: number }[] = Array.from({ length: 33 }, () => ({ x: cx, y: 0.5 }))
  const set = (i: number, x: number, y: number) => (pts[i] = { x, y })
  // 畫面左邊的肩膀：鏡像顯示時是人的左肩（landmark 11）
  const sL = { x: shC.x - U / 2, y: shC.y }
  const sR = { x: shC.x + U / 2, y: shC.y }
  set(11, sL.x, sL.y)
  set(12, sR.x, sR.y)
  const nose = { x: shC.x + Math.sin(lean) * U * 0.9, y: shC.y - U * 0.9 }
  set(0, nose.x, nose.y)
  for (const i of [1, 2, 3]) set(i, nose.x - 0.03 * U * i, nose.y - 0.15 * U)
  for (const i of [4, 5, 6]) set(i, nose.x + 0.03 * U * (i - 3), nose.y - 0.15 * U)
  set(7, nose.x - U * 0.35, nose.y)
  set(8, nose.x + U * 0.35, nose.y)
  const arm = (sh: { x: number; y: number }, side: -1 | 1, p: ArmPose, elbowI: number, wristI: number, pinkyI: number, indexI: number) => {
    const L = U * 0.85
    let e = { x: sh.x + side * 0.15 * U, y: sh.y + L }
    let w = { x: sh.x + side * 0.2 * U, y: sh.y + 2 * L }
    if (p === 'up') {
      e = { x: sh.x + side * 0.1 * U, y: sh.y - L }
      w = { x: sh.x + side * 0.15 * U, y: sh.y - 2 * L }
    } else if (p === 'out') {
      e = { x: sh.x + side * L, y: sh.y }
      w = { x: sh.x + side * 2 * L, y: sh.y + 0.05 * U }
    } else if (p === 'head') {
      // 摸頭：手腕在頭頂旁、手肘彎曲（手腕略高於鼻子但手臂沒有伸直）
      e = { x: sh.x + side * 0.6 * U, y: sh.y - 0.3 * U }
      w = { x: nose.x + side * 0.2 * U, y: nose.y - 0.6 * U }
    } else if (p === 'cross') {
      e = { x: sh.x + side * 0.1 * U, y: sh.y + L * 0.9 }
      w = { x: shC.x - side * 0.4 * U, y: sh.y + L * 0.7 }
    } else if (p === 'half') {
      e = { x: sh.x + side * 0.6 * U, y: sh.y }
      w = { x: sh.x + side * 0.7 * U, y: sh.y - 0.6 * U }
    }
    set(elbowI, e.x, e.y)
    set(wristI, w.x, w.y)
    set(pinkyI, w.x + (w.x - e.x) * 0.2, w.y + (w.y - e.y) * 0.2)
    set(indexI, w.x + (w.x - e.x) * 0.22, w.y + (w.y - e.y) * 0.22)
  }
  arm(sL, -1, s.armL ?? 'down', 13, 15, 17, 19)
  arm(sR, 1, s.armR ?? 'down', 14, 16, 18, 20)
  set(23, cx - U * 0.35, hipY)
  set(24, cx + U * 0.35, hipY)
  const kneeY = hipY + U * 1.5 * (1 - (s.squat ?? 0) * 0.5)
  set(25, cx - U * 0.35, kneeY)
  set(26, cx + U * 0.35, kneeY)
  set(27, cx - U * 0.35, Math.max(kneeY + 0.02, 0.62 + U * 3))
  set(28, cx + U * 0.35, Math.max(kneeY + 0.02, 0.62 + U * 3))
  const hide = new Set(s.hide ?? [])
  return pts.map((p, i) => ({ x: p.x / ASPECT, y: p.y, v: hide.has(i) ? 0.05 : (s.vis ?? 0.95) }))
}

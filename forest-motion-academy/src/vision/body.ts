import { GESTURE_CONFIG } from './config'
import { LM, type Point, type Pose } from './landmarks'

/** 以「畫面高度」為單位的 2D 點（x 已乘上寬高比，讓 x、y 同尺度） */
export interface V2 {
  x: number
  y: number
}

/** 一位玩家這一影格的身體量測（所有距離以畫面高度為單位） */
export interface Body {
  /** 主要關鍵點是否足夠可靠 */
  valid: boolean
  /** 不可靠的原因 */
  reason?: 'noShoulders' | 'tooSmall' | 'noHead'
  /** 肩寬，作為所有判定的單位 U */
  U: number
  nose: V2
  /** 畫面左側那隻手（鏡像顯示時就是玩家的左手） */
  screenLeft: Arm
  screenRight: Arm
  shoulderC: V2
  hipC: V2 | null
  /** 軀幹長度（肩中心到髖中心），看不到髖部時以 1.6U 估計 */
  torso: number
  /** 身體傾斜角（度），正值 = 往畫面右邊傾 */
  leanDeg: number
  /** 是否看得到膝蓋與腳踝（蹲下判定需要） */
  lowerVisible: boolean
  /** 身體外框（畫面比例 0～1） */
  box: { x0: number; y0: number; x1: number; y1: number }
  /** 身體中心 x（畫面比例 0～1） */
  cx: number
  /** 主要關鍵點平均可見度 */
  confidence: number
}

export interface Arm {
  shoulder: V2
  elbow: V2
  wrist: V2
  /** 手掌末端（食指根與小指根的中點，看不到時用手腕往手肘反方向延伸估計） */
  hand: V2
  /** 手腕可見度 */
  v: number
}

const vis = (p: Point | undefined) => (p ? p.v : 0)

export function measureBody(pose: Pose, aspect: number): Body {
  const P = (i: number): V2 => ({ x: pose[i].x * aspect, y: pose[i].y })
  const cfg = GESTURE_CONFIG
  const ls = pose[LM.leftShoulder]
  const rs = pose[LM.rightShoulder]
  const shouldersOk = vis(ls) >= cfg.minVisibility && vis(rs) >= cfg.minVisibility
  const L = { s: P(LM.leftShoulder), e: P(LM.leftElbow), w: P(LM.leftWrist), i: P(LM.leftIndex), p: P(LM.leftPinky), v: vis(pose[LM.leftWrist]) }
  const R = { s: P(LM.rightShoulder), e: P(LM.rightElbow), w: P(LM.rightWrist), i: P(LM.rightIndex), p: P(LM.rightPinky), v: vis(pose[LM.rightWrist]) }
  const U = Math.hypot(L.s.x - R.s.x, L.s.y - R.s.y)
  const shoulderC = { x: (L.s.x + R.s.x) / 2, y: (L.s.y + R.s.y) / 2 }
  const hipsOk = vis(pose[LM.leftHip]) >= cfg.minVisibility && vis(pose[LM.rightHip]) >= cfg.minVisibility
  const lh = P(LM.leftHip)
  const rh = P(LM.rightHip)
  const hipC = hipsOk ? { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 } : null
  const torso = hipC ? Math.max(U * 0.8, Math.hypot(hipC.x - shoulderC.x, hipC.y - shoulderC.y)) : U * 1.6
  // 傾斜角：髖中心→肩中心的向量與垂直線的夾角；看不到髖部時改用鼻子→肩中心（較不準，但坐姿也能用）
  const nose = P(LM.nose)
  let leanDeg = 0
  if (hipC) leanDeg = (Math.atan2(shoulderC.x - hipC.x, hipC.y - shoulderC.y) * 180) / Math.PI
  else leanDeg = (Math.atan2(nose.x - shoulderC.x, shoulderC.y - nose.y) * 180) / Math.PI * 0.6
  const arm = (a: typeof L): Arm => {
    const handOk = vis(pose[a === L ? LM.leftIndex : LM.rightIndex]) >= 0.3
    const hand = handOk
      ? { x: (a.i.x + a.p.x) / 2, y: (a.i.y + a.p.y) / 2 }
      : { x: a.w.x + (a.w.x - a.e.x) * 0.25, y: a.w.y + (a.w.y - a.e.y) * 0.25 }
    return { shoulder: a.s, elbow: a.e, wrist: a.w, hand, v: a.v }
  }
  // 以肩膀在畫面上的位置決定哪隻手是「畫面左邊的手」，鏡像開關不影響判定
  const [sl, sr] = L.s.x <= R.s.x ? [arm(L), arm(R)] : [arm(R), arm(L)]
  const core = [LM.nose, LM.leftShoulder, LM.rightShoulder, LM.leftHip, LM.rightHip].map((i) => vis(pose[i]))
  const confidence = core.reduce((a, b) => a + b, 0) / core.length
  const pts = [LM.nose, LM.leftShoulder, LM.rightShoulder, LM.leftWrist, LM.rightWrist, LM.leftHip, LM.rightHip, LM.leftKnee, LM.rightKnee].filter((i) => vis(pose[i]) >= 0.4)
  const xs = pts.map((i) => pose[i].x)
  const ys = pts.map((i) => pose[i].y)
  const box = pts.length ? { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) } : { x0: 0, y0: 0, x1: 0, y1: 0 }
  const lowerVisible = [LM.leftKnee, LM.rightKnee, LM.leftAnkle, LM.rightAnkle].every((i) => vis(pose[i]) >= cfg.minVisibility)
  const body: Body = { valid: true, U, nose, screenLeft: sl, screenRight: sr, shoulderC, hipC, torso, leanDeg, lowerVisible, box, cx: shoulderC.x / aspect, confidence }
  if (!shouldersOk) return { ...body, valid: false, reason: 'noShoulders' }
  if (U < cfg.minShoulderWidth) return { ...body, valid: false, reason: 'tooSmall' }
  if (vis(pose[LM.nose]) < cfg.minVisibility) return { ...body, valid: false, reason: 'noHead' }
  return body
}

export const dist = (a: V2, b: V2) => Math.hypot(a.x - b.x, a.y - b.y)

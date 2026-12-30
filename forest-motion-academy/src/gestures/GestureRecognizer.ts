import { GESTURE_CONFIG } from '../vision/config'
import { dist, type Arm, type Body } from '../vision/body'
import type { PlayerCalib } from '../calibration/types'

/**
 * 一位玩家當下的姿勢（互斥）。
 * - neutral：雙手放下、身體正直
 * - left / right：只舉起畫面左邊／右邊那隻手（四選一的 A / B）
 * - both：雙手舉高（C、是非題「對」）
 * - out：雙手往兩側水平張開（D、是非題「錯」）
 * - cross：雙手交叉在胸前（召喚暫停選單）
 * - other：介於之間、無法判定
 * - unknown：關鍵點不可靠，拒絕判定
 */
export type Posture = 'neutral' | 'left' | 'right' | 'both' | 'out' | 'cross' | 'other' | 'unknown'
export type Lean = 'left' | 'right' | 'center' | 'unknown'

export interface GestureState {
  posture: Posture
  lean: Lean
  /** 至少一隻手舉起（搶答用，含遲滯） */
  raised: boolean
  /** 雙手都確實放下（搶答重新觸發、作答前回到中立都需要） */
  down: boolean
  squat: boolean
  /** 傾斜角（已扣除個人中立角） */
  leanDeg: number
}

const UNKNOWN: GestureState = { posture: 'unknown', lean: 'unknown', raised: false, down: false, squat: false, leanDeg: 0 }

/** 手肘內角（度），180 = 完全伸直 */
export function elbowAngle(a: Arm) {
  const u = { x: a.shoulder.x - a.elbow.x, y: a.shoulder.y - a.elbow.y }
  const v = { x: a.wrist.x - a.elbow.x, y: a.wrist.y - a.elbow.y }
  const c = (u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y) || 1)
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI
}

/** 有狀態的手勢辨識器：每位玩家一個，用遲滯（hysteresis）避免門檻附近反覆跳動 */
export class GestureRecognizer {
  private armUp = { l: false, r: false }
  private leanState: Lean = 'center'
  private squatState = false
  constructor(public calib: PlayerCalib) {}

  reset() {
    this.armUp = { l: false, r: false }
    this.leanState = 'center'
    this.squatState = false
  }

  /** 手腕高於基準多少 U（基準：站姿為鼻子，坐姿為肩膀） */
  private heightU(b: Body, a: Arm) {
    const ref = this.calib.seated ? a.shoulder.y : b.nose.y
    return (ref - a.wrist.y) / b.U
  }

  private updateArm(b: Body, a: Arm, was: boolean) {
    if (a.v < GESTURE_CONFIG.minVisibility) return false
    const h = this.heightU(b, a)
    // 手臂要伸展：排除「摸頭」「抓頭髮」這類手在頭旁邊但手肘彎曲的動作
    const ext = dist(a.shoulder, a.wrist) / b.U
    const extOk = ext >= (this.calib.seated ? 0.9 : GESTURE_CONFIG.raise.minExtensionU)
    // 手肘角度：舉手時手臂接近伸直；摸頭時手肘彎成 90 度左右
    const ang = elbowAngle(a)
    const straightOk = ang >= (this.calib.seated ? GESTURE_CONFIG.raise.minElbowDegSeated : GESTURE_CONFIG.raise.minElbowDeg)
    if (was) return h > this.calib.raiseExitU && ext >= 0.8 && ang >= (this.calib.seated ? 75 : 95)
    return h > this.calib.raiseEnterU && extOk && straightOk
  }

  update(b: Body | null): GestureState {
    if (!b || !b.valid) {
      this.reset()
      return UNKNOWN
    }
    const cfg = GESTURE_CONFIG
    const l = this.updateArm(b, b.screenLeft, this.armUp.l)
    const r = this.updateArm(b, b.screenRight, this.armUp.r)
    this.armUp = { l, r }
    const U = b.U
    const armDown = (a: Arm) => a.v >= cfg.minVisibility && a.wrist.y > a.shoulder.y + cfg.raise.downBelowShoulderU * U
    // 手腕看不到（垂在畫面外或被身體擋住）且也沒有舉起，視為放下
    const armDownOrHidden = (a: Arm) => armDown(a) || (a.v < cfg.minVisibility && a.elbow.y > a.shoulder.y)
    const out = (a: Arm, side: -1 | 1) =>
      a.v >= cfg.minVisibility &&
      Math.abs(a.wrist.y - a.shoulder.y) < cfg.armsOut.maxVerticalU * U &&
      (a.wrist.x - a.shoulder.x) * side > cfg.armsOut.minOutwardU * U
    const outL = out(b.screenLeft, -1)
    const outR = out(b.screenRight, 1)
    const mid = b.shoulderC.x
    const chestTop = b.shoulderC.y
    const chestBottom = b.hipC ? b.hipC.y : b.shoulderC.y + b.torso
    const inChest = (a: Arm) => a.v >= cfg.minVisibility && a.wrist.y > chestTop && a.wrist.y < chestBottom
    const cross = inChest(b.screenLeft) && inChest(b.screenRight) && b.screenLeft.wrist.x > mid + 0.15 * U && b.screenRight.wrist.x < mid - 0.15 * U

    let posture: Posture
    // 雙手動作優先於單手判定
    if (l && r) posture = 'both'
    else if (outL && outR) posture = 'out'
    else if (cross) posture = 'cross'
    else if (l && armDownOrHidden(b.screenRight)) posture = 'left'
    else if (r && armDownOrHidden(b.screenLeft)) posture = 'right'
    else if (armDownOrHidden(b.screenLeft) && armDownOrHidden(b.screenRight)) posture = 'neutral'
    else posture = 'other'

    // 傾斜（含遲滯）
    const deg = b.leanDeg - this.calib.leanNeutralDeg
    const { leanEnterDeg: en, leanExitDeg: ex } = this.calib
    if (this.leanState === 'center') this.leanState = deg > en ? 'right' : deg < -en ? 'left' : 'center'
    else if (this.leanState === 'right') this.leanState = deg < ex ? (deg < -en ? 'left' : 'center') : 'right'
    else this.leanState = deg > -ex ? (deg > en ? 'right' : 'center') : 'left'

    // 蹲下：需看得到下半身，且有站姿校正
    let squat = false
    if (b.lowerVisible && b.hipC && this.calib.standHipY !== null) {
      const drop = (b.hipC.y - this.calib.standHipY) / b.torso
      const th = cfg.squat.dropTorsoRatio
      this.squatState = this.squatState ? drop > th * 0.6 : drop > th
      squat = this.squatState
    } else this.squatState = false

    return {
      posture,
      lean: this.leanState,
      raised: l || r,
      down: armDownOrHidden(b.screenLeft) && armDownOrHidden(b.screenRight),
      squat,
      leanDeg: deg,
    }
  }
}

/**
 * 「維持某個動作一段時間才確認」的進度追蹤器（四選一、是非題、左右選邊、暫停手勢共用）。
 * - 必須先看到一次 neutral 才開始接受（armed），避免上一階段的動作直接變成作答
 * - 動作中斷時進度平滑退回，不會瞬間歸零
 * - 完成後鎖定，不會重複觸發，需呼叫 reset() 才能再次使用
 */
export class HoldTracker<K extends string> {
  progress = 0
  current: K | null = null
  done: K | null = null
  armed: boolean
  private last?: number
  constructor(
    private holdMs: number,
    private decayRate: number = GESTURE_CONFIG.select.decayRate,
    requireNeutral = true,
  ) {
    this.armed = !requireNeutral
  }
  reset(requireNeutral = true) {
    this.progress = 0
    this.current = null
    this.done = null
    this.armed = !requireNeutral
    this.last = undefined
  }
  /** candidate：這一影格符合的選項（null = 沒有）；neutral：這一影格是否處於中立姿勢 */
  update(candidate: K | null, neutral: boolean, t: number): K | null {
    const dt = this.last === undefined ? 0 : Math.min(200, t - this.last)
    this.last = t
    if (this.done) return null
    if (!this.armed) {
      if (neutral) this.armed = true
      return null
    }
    if (candidate && candidate === this.current) {
      this.progress = Math.min(1, this.progress + dt / this.holdMs)
    } else if (candidate && this.current === null) {
      this.current = candidate
      this.progress = 0
    } else {
      // 動作改變或中斷：進度退回；退到 0 才允許換成另一個選項
      this.progress = Math.max(0, this.progress - (dt / this.holdMs) * this.decayRate)
      if (this.progress === 0) this.current = candidate
    }
    if (this.current && this.progress >= 1) {
      this.done = this.current
      return this.done
    }
    return null
  }
}

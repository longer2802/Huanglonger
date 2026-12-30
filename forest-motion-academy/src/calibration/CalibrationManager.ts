import { DEFAULT_CALIB, SEATED_CALIB, type PlayerCalib } from './types'
import { GestureRecognizer } from '../gestures/GestureRecognizer'
import type { TrackedPlayer, Zone } from '../tracking/PlayerTracker'
import { GESTURE_CONFIG } from '../vision/config'

export type CalibStep = 'position' | 'visible' | 'handsDown' | 'raiseLeft' | 'raiseRight' | 'bothUp' | 'leanLeft' | 'leanRight' | 'done'

export const STEP_TEXT: Record<CalibStep, string> = {
  position: '請站在指定區域',
  visible: '請確認頭部和雙手都在畫面裡',
  handsDown: '請放下雙手',
  raiseLeft: '請舉起左手（畫面左邊那隻）',
  raiseRight: '請舉起右手（畫面右邊那隻）',
  bothUp: '請雙手舉高',
  leanLeft: '請身體向左傾斜',
  leanRight: '請身體向右傾斜',
  done: '校正完成',
}

export type CalibHint =
  | 'moveBack'
  | 'moveCloser'
  | 'moveLeft'
  | 'moveRight'
  | 'lowLight'
  | 'handsOut'
  | 'noPlayer'
  | 'noSecond'
  | 'overlap'
  | null

export const HINT_TEXT: Record<Exclude<CalibHint, null>, string> = {
  moveBack: '請往後退一點',
  moveCloser: '請靠近鏡頭一點',
  moveLeft: '請往左移動',
  moveRight: '請往右移動',
  lowLight: '看不清楚身體，可能光線不足，請開燈或面向光源',
  handsOut: '雙手超出畫面了，請往後退或站到中間',
  noPlayer: '還沒有偵測到玩家，請站到鏡頭前',
  noSecond: '尚未偵測到第二位玩家',
  overlap: '兩位玩家靠太近了，請各自站回自己的區域',
}

const HOLD_MS = 600

/**
 * 單一玩家的校正流程。只在記憶體中記錄比例數值（不保存任何影像）。
 * 簡易／坐姿模式跳過傾斜步驟並放寬舉手門檻。
 */
export class PlayerCalibration {
  step: CalibStep = 'position'
  hint: CalibHint = null
  private holdStart: number | null = null
  private rec = new GestureRecognizer({ ...DEFAULT_CALIB, raiseEnterU: 0.3, raiseExitU: 0.1, leanEnterDeg: 6, leanExitDeg: 3 })
  private neutralLean: number[] = []
  private raiseH: number[] = []
  private leanL: number[] = []
  private leanR: number[] = []
  private hipY: number[] = []
  result: PlayerCalib | null = null

  constructor(
    private zone: Zone,
    public seated = false,
  ) {
    if (seated) this.rec.calib = { ...SEATED_CALIB }
  }

  private get order(): CalibStep[] {
    return this.seated
      ? ['position', 'visible', 'handsDown', 'raiseLeft', 'raiseRight', 'bothUp', 'done']
      : ['position', 'visible', 'handsDown', 'raiseLeft', 'raiseRight', 'bothUp', 'leanLeft', 'leanRight', 'done']
  }
  get progress() {
    return this.order.indexOf(this.step) / (this.order.length - 1)
  }

  private next() {
    this.step = this.order[this.order.indexOf(this.step) + 1]
    this.holdStart = null
    if (this.step === 'done') this.result = this.finish()
  }

  /** 位置與畫面相關的即時提示 */
  static positionHint(p: TrackedPlayer, zone: Zone, single: boolean): CalibHint {
    const b = p.body
    if (!b) return 'noPlayer'
    if (p.status === 'overlap') return 'overlap'
    if (!b.valid || b.confidence < 0.55) return 'lowLight'
    const width = b.box.x1 - b.box.x0
    // 肩寬佔畫面高度比例：太大表示太近，太小表示太遠
    if (b.U > 0.32 || b.box.y0 < 0.02) return 'moveBack'
    if (b.U < (single ? 0.075 : 0.06)) return 'moveCloser'
    const zc = (zone.x0 + zone.x1) / 2
    const half = (zone.x1 - zone.x0) / 2
    if (b.cx < zc - half * 0.6) return 'moveRight'
    if (b.cx > zc + half * 0.6) return 'moveLeft'
    if (width > 0.95) return 'moveBack'
    return null
  }

  private handsInFrame(p: TrackedPlayer) {
    const pose = p.pose
    if (!pose) return false
    // 舉高雙手時手腕不能超出畫面（y < 0.02）或左右邊界
    return [15, 16].every((i) => pose[i].v >= GESTURE_CONFIG.minVisibility && pose[i].x > 0.02 && pose[i].x < 0.98 && pose[i].y > 0.02)
  }

  update(p: TrackedPlayer, t: number, single: boolean): CalibStep {
    if (this.step === 'done') return this.step
    const b = p.body
    const g = this.rec.update(b)
    const posHint = PlayerCalibration.positionHint(p, this.zone, single)
    this.hint = posHint
    let ok = false
    switch (this.step) {
      case 'position':
        ok = posHint === null
        break
      case 'visible':
        ok = posHint === null && !!b && b.valid
        break
      case 'handsDown':
        ok = posHint === null && g.posture === 'neutral'
        if (ok && b) {
          this.neutralLean.push(b.leanDeg)
          if (b.hipC && b.lowerVisible) this.hipY.push(b.hipC.y)
        }
        break
      case 'raiseLeft':
        ok = g.posture === 'left'
        if (ok && b) this.raiseH.push(((this.seated ? b.screenLeft.shoulder.y : b.nose.y) - b.screenLeft.wrist.y) / b.U)
        break
      case 'raiseRight':
        ok = g.posture === 'right'
        if (ok && b) this.raiseH.push(((this.seated ? b.screenRight.shoulder.y : b.nose.y) - b.screenRight.wrist.y) / b.U)
        break
      case 'bothUp':
        ok = g.posture === 'both'
        if (!this.handsInFrame(p) && b?.valid) this.hint = 'handsOut'
        break
      case 'leanLeft':
        ok = g.lean === 'left'
        if (ok && b) this.leanL.push(b.leanDeg)
        break
      case 'leanRight':
        ok = g.lean === 'right'
        if (ok && b) this.leanR.push(b.leanDeg)
        break
    }
    if (!ok) this.holdStart = null
    else {
      this.holdStart ??= t
      if (t - this.holdStart >= HOLD_MS) this.next()
    }
    return this.step
  }

  /** 讓家長跳過校正（使用預設門檻） */
  skip() {
    this.step = 'done'
    this.result = this.finish()
  }

  private finish(): PlayerCalib {
    const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN)
    const base = this.seated ? SEATED_CALIB : DEFAULT_CALIB
    const neutral = avg(this.neutralLean)
    const leanNeutralDeg = isFinite(neutral) ? neutral : 0
    const h = avg(this.raiseH)
    // 舉手門檻：取個人實際舉手高度的一半，並限制在合理範圍
    const raiseEnterU = isFinite(h) ? clamp(h * 0.5, this.seated ? 0.1 : 0.3, this.seated ? 0.6 : 0.9) : base.raiseEnterU
    const raiseExitU = this.seated ? raiseEnterU - 0.3 : raiseEnterU * 0.4
    const lc = GESTURE_CONFIG.lean
    const maxLean = Math.min(Math.abs(avg(this.leanL) - leanNeutralDeg), Math.abs(avg(this.leanR) - leanNeutralDeg))
    const leanEnterDeg = isFinite(maxLean) ? clamp(maxLean * lc.calibratedRatio, lc.minDeg, lc.maxDeg) : base.leanEnterDeg
    const hy = avg(this.hipY)
    return { raiseEnterU, raiseExitU, leanNeutralDeg, leanEnterDeg, leanExitDeg: leanEnterDeg * 0.55, standHipY: isFinite(hy) ? hy : null, seated: this.seated }
  }
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

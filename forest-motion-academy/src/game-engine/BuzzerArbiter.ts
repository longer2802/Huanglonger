import { GESTURE_CONFIG } from '../vision/config'

/**
 * 搶答仲裁器：決定誰最先有效舉手。
 *
 * 公平性設計：
 * 1. 開放搶答時還舉著手的玩家不能搶（必須先放下，再舉起）。
 * 2. 第一次看到舉手的影格時間記為「候選時間」；持續 confirmMs 才算有效，有效後仍以候選時間比先後。
 * 3. 同一影格所有玩家一起更新，最後才判定，處理順序不影響結果。
 * 4. 有人確認後再等一個平手區間，讓差距在 tieWindow 內的玩家也能完成確認，然後一起判定平手。
 * 5. 低 FPS 時自動放寬：確認時間與平手區間都至少涵蓋兩個影格間隔。
 */
export interface BuzzInput {
  /** 這一影格是否有舉手（已含遲滯） */
  raised: boolean
  /** 這一影格雙手是否確實放下 */
  down: boolean
  /** 這一影格是否可判定（追蹤可靠、未重疊、在站位區內） */
  reliable: boolean
}

export interface BuzzResult {
  /** 取得答題權的玩家（平手時多於一位） */
  winners: number[]
  /** 每位勝出者的候選時間 */
  times: Record<number, number>
  /** 判定時使用的平手區間 */
  tieWindowMs: number
}

interface Slot {
  armed: boolean
  candidate: number | null
  confirmed: number | null
}

export class BuzzerArbiter {
  private slots: Slot[] = []
  private openedAt = 0
  private firstConfirmAt: number | null = null
  private result: BuzzResult | null = null
  /** 搶答開放前（倒數期間）就舉手的玩家，用來提示「請先放下」 */
  earlyRaise = new Set<number>()

  constructor(
    private players: number,
    private frameIntervalMs = () => 33,
  ) {
    this.reset()
  }

  reset() {
    this.slots = Array.from({ length: this.players }, () => ({ armed: false, candidate: null, confirmed: null }))
    this.firstConfirmAt = null
    this.result = null
    this.earlyRaise.clear()
  }

  get confirmMs() {
    const c = GESTURE_CONFIG.buzzer
    return Math.min(c.confirmMaxMs, Math.max(c.confirmMinMs, this.frameIntervalMs() * 2.5))
  }
  get tieWindowMs() {
    return Math.max(GESTURE_CONFIG.buzzer.tieWindowMs, this.frameIntervalMs() * 2)
  }

  /** 倒數期間持續呼叫：記錄誰提前舉手（僅提示用，不給分） */
  watchEarly(inputs: BuzzInput[]) {
    inputs.forEach((x, i) => x.raised && x.reliable && this.earlyRaise.add(i))
  }

  open(t: number) {
    this.reset()
    this.openedAt = t
  }

  /** 每個偵測影格呼叫一次，傳入所有玩家的狀態；判定完成時回傳結果 */
  update(t: number, inputs: BuzzInput[]): BuzzResult | null {
    if (this.result) return this.result
    const confirmMs = this.confirmMs
    // 第一步：更新每位玩家的狀態（不在這裡判定先後）
    inputs.forEach((x, i) => {
      const s = this.slots[i]
      if (!s || s.confirmed !== null) return
      if (!x.reliable) {
        // 追蹤不可靠時取消尚未確認的候選，但不取消已經放下的「準備好」狀態
        s.candidate = null
        return
      }
      if (!s.armed) {
        if (x.down && !x.raised) s.armed = true
        return
      }
      if (x.raised) {
        if (s.candidate === null) s.candidate = t
        if (t - s.candidate >= confirmMs) s.confirmed = s.candidate
      } else s.candidate = null
    })
    // 第二步：所有人更新完才判定
    const confirmed = this.slots.map((s, i) => ({ i, t: s.confirmed })).filter((x): x is { i: number; t: number } => x.t !== null)
    if (!confirmed.length) return null
    const first = Math.min(...confirmed.map((c) => c.t))
    this.firstConfirmAt ??= t
    const tie = this.tieWindowMs
    // 等到「最早候選時間 + 平手區間 + 確認時間」，讓差距在平手區間內的對手也能完成確認
    const pendingRival = this.slots.some((s) => s.confirmed === null && s.candidate !== null && s.candidate - first <= tie)
    if (t < first + tie + confirmMs && pendingRival) return null
    const winners = confirmed.filter((c) => c.t - first <= tie)
    this.result = {
      winners: winners.map((w) => w.i).sort((a, b) => a - b),
      times: Object.fromEntries(winners.map((w) => [w.i, w.t - this.openedAt])),
      tieWindowMs: tie,
    }
    return this.result
  }

  /** 是否已有人確認、正在等平手區間（BUZZER_PENDING） */
  get pending() {
    return this.firstConfirmAt !== null && !this.result
  }
  isArmed(i: number) {
    return this.slots[i]?.armed ?? false
  }
}

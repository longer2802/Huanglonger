import { BuzzerArbiter } from './BuzzerArbiter'
import { applyOutcome, newScore, type Outcome, type PlayerScore } from './scoring'
import type { AnswerRecord, GameConfig, GameEvent, GameState, PauseReason, PlayerInput, PreparedQuestion } from './types'
import { HoldTracker } from '../gestures/GestureRecognizer'
import { GESTURE_CONFIG } from '../vision/config'
import { mulberry32, shuffle } from '../utils/random'
import type { Question } from '../types/question'

const COUNTDOWN_STEP = 900
const LOCKED_MS = 1300
const CHECKING_MS = 900
const RESET_MAX_MS = 5000
const LEFT_PAUSE_MS = GESTURE_CONFIG.tracking.lostAfterMs
const RESUME_STABLE_MS = 1000
export const BOSS_HP = 1000
export const BOSS_SHIELDS = 5
export const BOSS_STAGES = ['森林草原', '神秘湖泊', '山洞探險', '星空森林', '最終挑戰'] as const

/** 這一題每位玩家的作答狀態 */
interface Slot {
  hold: HoldTracker<string>
  answered: number | null
  ms: number | null
  /** 本題可作答時間內追蹤不可靠的累積時間（判斷感應失敗用） */
  unreliableMs: number
}

/**
 * 遊戲狀態機（純邏輯，不碰 DOM、攝影機或聲音，方便自動測試）。
 * 每個偵測影格呼叫 tick(t, inputs)；語音朗讀完成時呼叫 readDone()。
 */
export class GameSession {
  state: GameState = 'READY'
  scores: PlayerScore[]
  records: AnswerRecord[] = []
  index = -1
  current: PreparedQuestion | null = null
  /** 目前有作答權的玩家 */
  answering: number[] = []
  /** 搶答勝出者（含平手） */
  lockedPlayers: number[] = []
  stealing = false
  countdown = 0
  pauseReason: PauseReason | null = null
  boss = { hp: BOSS_HP, shields: BOSS_SHIELDS, teamStreak: 0 }
  /** 進入目前狀態的時間 */
  enteredAt = 0
  /** 目前狀態的時限（毫秒），供畫面顯示倒數 */
  limitMs = 0
  slots: Slot[] = []
  buzzer: BuzzerArbiter
  private rnd: () => number
  private readDoneFlag = false
  private readDeadline = 0
  private pausedFrom: { state: GameState; elapsed: number } | null = null
  private pauseHold: HoldTracker<'resume' | 'end'>
  private nextHold: HoldTracker<'next'>
  private pauseGesture: HoldTracker<'pause'>[]
  private allReliableSince: number | null = null
  private missingSince: (number | null)[]
  private lastT = 0
  private lastInputs: PlayerInput[] = []
  private turnCount: number[]
  private listeners = new Set<(e: GameEvent) => void>()
  /** 依每位玩家各自計算的題數 */
  readonly total: number

  constructor(
    public cfg: GameConfig,
    frameInterval: () => number = () => 33,
  ) {
    const n = cfg.players.length
    this.scores = cfg.players.map(() => newScore())
    this.buzzer = new BuzzerArbiter(n, frameInterval)
    this.rnd = mulberry32(cfg.seed ?? Date.now())
    this.pauseHold = new HoldTracker(1500, 2, false)
    this.nextHold = new HoldTracker(1000)
    this.pauseGesture = cfg.players.map(() => new HoldTracker<'pause'>(GESTURE_CONFIG.pause.holdMs, 3, false))
    this.missingSince = cfg.players.map(() => null)
    this.turnCount = cfg.players.map(() => 0)
    this.total = cfg.mode === 'coop' ? cfg.questions.reduce((a, q) => a + q.length, 0) : cfg.questions[0]?.length ?? 0
  }

  on(fn: (e: GameEvent) => void) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  private emit(e: GameEvent) {
    this.listeners.forEach((f) => f(e))
  }
  private go(s: GameState, t: number, limitMs = 0) {
    this.state = s
    this.enteredAt = t
    this.limitMs = limitMs
    this.emit({ type: 'state', state: s })
  }

  get players() {
    return this.cfg.players.length
  }
  get elapsed() {
    return this.lastT - this.enteredAt
  }
  get stage() {
    return Math.min(BOSS_STAGES.length - 1, Math.floor(((BOSS_HP - this.boss.hp) / BOSS_HP) * BOSS_STAGES.length))
  }

  /** 開始遊戲（校正完成後呼叫） */
  start(t: number) {
    this.lastT = t
    this.nextQuestion(t)
  }

  // ───────────────────────── 出題 ─────────────────────────

  private pickQuestion(): { q: Question; turn: number | null } | null {
    if (this.cfg.mode === 'coop') {
      const n = this.players
      // 輪流出題；某位玩家題目用完就跳過他
      for (let k = 0; k < n; k++) {
        const p = (this.index + k) % n
        const q = this.cfg.questions[p]?.[this.turnCount[p]]
        if (q) {
          this.turnCount[p]++
          return { q, turn: p }
        }
      }
      return null
    }
    const q = this.cfg.questions[0]?.[this.index]
    return q ? { q, turn: null } : null
  }

  /** 依遊戲模式準備選項：洗牌、二選一時只留正解與一個干擾選項；是非題順序固定（對／錯） */
  prepare(q: Question, turn: number | null): PreparedQuestion {
    let options: string[]
    if (q.questionType === 'truefalse') options = ['對', '錯']
    else {
      const wrong = shuffle(
        q.options.filter((o) => o !== q.correctAnswer),
        this.rnd,
      )
      const two = this.cfg.mode === 'lean' || this.cfg.twoChoice || q.questionType === 'choice2'
      const keep = two ? 1 : Math.min(3, wrong.length)
      options = shuffle([q.correctAnswer, ...wrong.slice(0, keep)], this.rnd)
    }
    return { q, options, correctIndex: options.indexOf(q.correctAnswer), turn }
  }

  private nextQuestion(t: number) {
    this.index++
    const picked = this.pickQuestion()
    const bossDone = this.cfg.mode === 'coop' && (this.boss.hp <= 0 || this.boss.shields <= 0)
    if (!picked || bossDone) {
      this.current = null
      this.nextHold.reset(true)
      this.go('FINISHED', t)
      this.emit({ type: 'finished' })
      return
    }
    this.current = this.prepare(picked.q, picked.turn)
    this.answering = []
    this.lockedPlayers = []
    this.stealing = false
    this.go('NEXT_QUESTION', t)
    this.startReading(t)
  }

  /** 朗讀內容：題目＋選項；英文單字用 en-US 語音，聽力題只唸英文 */
  speechSegments(p: PreparedQuestion): { text: string; lang: 'zh' | 'en' }[] {
    const q = p.q
    const isLatin = (s: string) => /^[\x20-\x7e’]+$/.test(s)
    const opt = (o: string) => ({ text: o, lang: isLatin(o) ? ('en' as const) : ('zh' as const) })
    const segs: { text: string; lang: 'zh' | 'en' }[] = []
    if (q.unit === '英文聽力' && q.speakText) {
      segs.push({ text: '請聽', lang: 'zh' }, { text: q.speakText, lang: 'en' }, { text: '再聽一次', lang: 'zh' }, { text: q.speakText, lang: 'en' })
    } else {
      segs.push({ text: q.question.replace(/＿＿/g, '空格'), lang: isLatin(q.question) ? 'en' : 'zh' })
      if (q.lang === 'en' && q.speakText && !isLatin(q.question)) segs.push({ text: q.speakText, lang: 'en' })
    }
    if (q.questionType === 'truefalse') segs.push({ text: '對，還是錯？', lang: 'zh' })
    else {
      const labels = this.cfg.mode === 'lean' ? ['左邊', '右邊'] : ['A', 'B', 'C', 'D']
      p.options.forEach((o, i) => segs.push({ text: labels[i], lang: 'zh' }, opt(o)))
    }
    return segs
  }

  private startReading(t: number) {
    const p = this.current!
    const segments = this.speechSegments(p)
    this.readDoneFlag = false
    // 語音朗讀異常時的保護：最長等待時間到了就繼續，遊戲不會卡在朗讀階段
    const len = segments.reduce((a, s) => a + s.text.length * (s.lang === 'en' ? 0.35 : 1), 0)
    const maxMs = Math.min(20000, 2500 + len * 260)
    this.readDeadline = t + maxMs
    this.go('READING', t, maxMs)
    this.emit({ type: 'read', segments })
  }

  /** 語音朗讀結束（或語音關閉）時由畫面呼叫 */
  readDone() {
    this.readDoneFlag = true
  }

  // ───────────────────────── 作答 ─────────────────────────

  private openAnswering(t: number, players: number[], steal: boolean) {
    this.answering = players
    this.stealing = steal
    this.slots = this.cfg.players.map(() => ({ hold: new HoldTracker<string>(this.holdMs()), answered: null, ms: null, unreliableMs: 0 }))
    // 開放作答的這一刻已經是中立姿勢的玩家，直接視為準備好
    players.forEach((pl) => {
      const inp = this.lastInputs[pl]
      if (inp && this.candidate(inp).neutral) this.slots[pl].hold.armed = true
    })
    // 搶答後需要先回到中立姿勢，避免剛剛舉手的動作直接變成作答
    const needReset = this.cfg.mode === 'buzzer' || steal
    if (needReset && !this.cfg.manual) this.go('RESET_GESTURE', t, RESET_MAX_MS)
    else this.go('ANSWERING', t, this.cfg.answerTimeoutMs)
  }

  private holdMs() {
    if (this.cfg.mode === 'lean') return GESTURE_CONFIG.select.leanHoldMs
    if (this.cfg.mode === 'airtap') return GESTURE_CONFIG.airTap.dwellMs
    return GESTURE_CONFIG.select.holdMs
  }

  /** 把這一影格的手勢轉成「目前比出的選項」 */
  candidate(inp: PlayerInput): { cand: number | null; neutral: boolean } {
    const g = inp.gesture
    const p = this.current
    if (!p || !inp.reliable) return { cand: null, neutral: false }
    const n = p.options.length
    const tf = p.q.questionType === 'truefalse'
    if (this.cfg.mode === 'airtap') return { cand: inp.tap !== null && inp.tap < n ? inp.tap : null, neutral: inp.tap === null }
    if (this.cfg.mode === 'lean') {
      const cand = g.lean === 'left' ? 0 : g.lean === 'right' ? 1 : null
      return { cand, neutral: g.lean === 'center' }
    }
    if (tf) {
      const no = this.cfg.tfVariant === 'squat' ? g.squat : g.posture === 'out'
      const cand = g.posture === 'both' && !g.squat ? 0 : no ? 1 : null
      return { cand, neutral: g.posture === 'neutral' && !g.squat }
    }
    const map: Record<string, number> = n === 2 ? { left: 0, right: 1 } : { left: 0, right: 1, both: 2, out: 3 }
    const cand = map[g.posture] ?? null
    return { cand, neutral: g.posture === 'neutral' }
  }

  /** 手動模式或家長觸控作答 */
  manualAnswer(player: number, index: number, t = this.lastT) {
    if (this.state !== 'ANSWERING' || !this.answering.includes(player)) return
    const s = this.slots[player]
    if (!s || s.answered !== null) return
    s.answered = index
    s.ms = t - this.enteredAt
    this.afterAnswer(t)
  }

  /** 手動模式搶答（觸控按鈕） */
  manualBuzz(player: number, t = this.lastT) {
    if (this.state !== 'BUZZER_OPEN') return
    this.lock([player], t)
  }

  private lock(players: number[], t: number) {
    this.lockedPlayers = players
    players.forEach((p) => this.scores[p].buzzWins++)
    this.go('PLAYER_LOCKED', t, LOCKED_MS)
    this.emit({ type: 'locked', players })
  }

  private afterAnswer(t: number) {
    if (this.answering.every((p) => this.slots[p].answered !== null)) this.check(t)
  }

  private check(t: number) {
    const p = this.current!
    const timedOut: number[] = []
    for (const pl of this.answering) {
      const s = this.slots[pl]
      if (s.answered === null) {
        // 可作答時間大半都追蹤不到 → 感應失敗（不算學科錯題）
        const outcome: Outcome = s.unreliableMs > this.cfg.answerTimeoutMs * 0.5 ? 'sensorFail' : 'noAnswer'
        applyOutcome(this.scores[pl], outcome, this.cfg.rules)
        this.record(pl, null, false, outcome, null, t)
        timedOut.push(pl)
        continue
      }
      const correct = s.answered === p.correctIndex
      const outcome: Outcome = correct ? (this.stealing ? 'steal' : 'correct') : 'wrong'
      const { gained, bonus } = applyOutcome(this.scores[pl], outcome, this.cfg.rules)
      this.record(pl, p.options[s.answered], correct, outcome, s.ms, t)
      this.emit({ type: 'answer', player: pl, index: s.answered, correct, gained, bonus, steal: this.stealing })
      if (correct && bonus) this.emit({ type: 'streak', player: pl, streak: this.scores[pl].streak })
      if (this.cfg.mode === 'coop') this.bossResult(correct)
    }
    if (timedOut.length) {
      this.emit({ type: 'timeout', players: timedOut })
      if (this.cfg.mode === 'coop') this.bossResult(false)
    }
    this.go('CHECKING', t, CHECKING_MS)
  }

  private bossResult(correct: boolean) {
    const b = this.boss
    if (correct) {
      b.teamStreak++
      const special = b.teamStreak % 3 === 0
      b.hp = Math.max(0, b.hp - (special ? 200 : 100))
      this.emit({ type: 'boss', kind: special ? 'special' : 'hit', hp: b.hp, shields: b.shields })
    } else {
      b.teamStreak = 0
      b.shields = Math.max(0, b.shields - 1)
      this.emit({ type: 'boss', kind: 'counter', hp: b.hp, shields: b.shields })
    }
  }

  private record(player: number, choice: string | null, correct: boolean, outcome: Outcome, ms: number | null, t: number) {
    this.records.push({ q: this.current!.q, player, choice, correct, outcome, ms, mode: this.cfg.mode, at: t })
  }

  /** 檢查完：答錯且還有其他玩家可補答 → 開放補答；否則顯示解析 */
  private afterCheck(t: number) {
    const p = this.current!
    const anyCorrect = this.answering.some((pl) => this.slots[pl].answered === p.correctIndex)
    if (this.cfg.mode === 'buzzer' && !this.stealing && !anyCorrect && this.answering.length) {
      const others = this.cfg.players.map((_, i) => i).filter((i) => !this.answering.includes(i))
      if (others.length) {
        this.openAnswering(t, others, true)
        return
      }
    }
    if (this.cfg.mode === 'buzzer' && !this.stealing) {
      // 沒搶到的玩家記為「搶答失敗」（只供統計，不算錯題）
      this.cfg.players.forEach((_, i) => {
        if (!this.lockedPlayers.includes(i) && this.lockedPlayers.length) this.record(i, null, false, 'buzzLost', null, t)
      })
    }
    this.nextHold.reset(true)
    this.go('EXPLANATION', t, this.cfg.explanationMs)
  }

  // ───────────────────────── 暫停 ─────────────────────────

  pause(reason: PauseReason, t = this.lastT) {
    if (this.state === 'PAUSED' || this.state === 'FINISHED') return
    this.pausedFrom = { state: this.state, elapsed: t - this.enteredAt }
    this.pauseReason = reason
    this.pauseHold.reset(false)
    this.state = 'PAUSED'
    this.emit({ type: 'state', state: 'PAUSED' })
    this.emit({ type: 'paused', reason })
  }

  resume(t = this.lastT) {
    if (this.state !== 'PAUSED' || !this.pausedFrom) return
    const { state, elapsed } = this.pausedFrom
    this.pausedFrom = null
    this.pauseReason = null
    // 恢復時間軸：倒數與時限從暫停時的位置繼續
    this.state = state
    this.enteredAt = t - elapsed
    if (state === 'READING') this.readDeadline = t + Math.max(1500, this.limitMs - elapsed)
    if (state === 'BUZZER_OPEN' || state === 'BUZZER_PENDING') {
      this.buzzer.open(t)
    }
    this.pauseGesture.forEach((h) => h.reset(false))
    this.emit({ type: 'state', state })
    this.emit({ type: 'resumed' })
  }

  /** 結束遊戲（家長按結束或暫停選單選擇結束） */
  finish(t = this.lastT) {
    this.nextHold.reset(true)
    this.go('FINISHED', t)
    this.emit({ type: 'finished' })
  }

  // ───────────────────────── 主迴圈 ─────────────────────────

  tick(t: number, inputs: PlayerInput[]) {
    const dt = Math.min(200, Math.max(0, t - this.lastT))
    this.lastT = t
    this.lastInputs = inputs
    const s = this.state
    if (s === 'FINISHED') {
      // 體感選擇再玩一次：雙手舉高維持
      const g = inputs.find((i) => i.reliable && i.gesture.posture === 'both')
      if (this.nextHold.update(g ? 'next' : null, inputs.every((i) => !i.reliable || i.gesture.posture === 'neutral'), t)) this.emit({ type: 'replay' })
      return
    }
    if (s === 'PAUSED') return this.tickPaused(t, inputs)
    if (!this.cfg.manual && this.checkPresence(t, inputs)) return
    if (!this.cfg.manual) {
      // 雙手交叉胸前 2 秒 → 暫停選單（與答題手勢不衝突）
      for (let i = 0; i < inputs.length; i++) {
        const r = this.pauseGesture[i].update(inputs[i].reliable && inputs[i].gesture.posture === 'cross' ? 'pause' : null, true, t)
        if (r) {
          this.pauseGesture[i].reset(false)
          return this.pause('gesture', t)
        }
      }
    }

    switch (s) {
      case 'READING':
        if (this.readDoneFlag || t >= this.readDeadline) {
          if (this.cfg.mode === 'buzzer') {
            this.countdown = 3
            this.go('COUNTDOWN', t, COUNTDOWN_STEP * 3)
            this.emit({ type: 'countdown', n: 3 })
          } else {
            const players = this.cfg.mode === 'coop' ? [this.current!.turn ?? 0] : this.cfg.players.map((_, i) => i)
            this.openAnswering(t, players, false)
          }
        }
        break
      case 'COUNTDOWN': {
        this.buzzer.watchEarly(inputs.map((i) => ({ raised: i.gesture.raised, down: i.gesture.down, reliable: i.reliable })))
        const n = 3 - Math.floor((t - this.enteredAt) / COUNTDOWN_STEP)
        if (n <= 0) {
          this.buzzer.open(t)
          // 開放的這一刻已經放下手的玩家立即可搶（仍舉著手的必須先放下）
          this.buzzer.update(t, inputs.map((i) => ({ raised: i.gesture.raised, down: i.gesture.down, reliable: i.reliable })))
          this.go('BUZZER_OPEN', t, this.cfg.buzzTimeoutMs)
          this.emit({ type: 'buzzOpen' })
        } else if (n !== this.countdown) {
          this.countdown = n
          this.emit({ type: 'countdown', n })
        }
        break
      }
      case 'BUZZER_OPEN':
      case 'BUZZER_PENDING': {
        if (this.cfg.manual) {
          if (t - this.enteredAt > this.cfg.buzzTimeoutMs) this.buzzTimeout(t)
          break
        }
        const r = this.buzzer.update(
          t,
          inputs.map((i) => ({ raised: i.gesture.raised, down: i.gesture.down, reliable: i.reliable })),
        )
        if (r) this.lock(r.winners, t)
        else if (this.buzzer.pending && s === 'BUZZER_OPEN') {
          this.state = 'BUZZER_PENDING'
          this.emit({ type: 'state', state: 'BUZZER_PENDING' })
        } else if (t - this.enteredAt > this.cfg.buzzTimeoutMs && !this.buzzer.pending) this.buzzTimeout(t)
        break
      }
      case 'PLAYER_LOCKED':
        if (t - this.enteredAt >= LOCKED_MS) this.openAnswering(t, this.lockedPlayers, false)
        break
      case 'RESET_GESTURE': {
        let allArmed = true
        for (const pl of this.answering) {
          const { cand, neutral } = this.candidate(inputs[pl])
          this.slots[pl].hold.update(cand === null ? null : String(cand), neutral, t)
          if (!this.slots[pl].hold.armed) allArmed = false
        }
        if (allArmed || t - this.enteredAt >= RESET_MAX_MS) {
          this.answering.forEach((pl) => (this.slots[pl].hold.armed = true))
          this.go('ANSWERING', t, this.cfg.answerTimeoutMs)
        }
        break
      }
      case 'ANSWERING': {
        if (!this.cfg.manual) {
          for (const pl of this.answering) {
            const slot = this.slots[pl]
            if (slot.answered !== null) continue
            if (!inputs[pl]?.reliable) slot.unreliableMs += dt
            const { cand, neutral } = this.candidate(inputs[pl])
            const done = slot.hold.update(cand === null ? null : String(cand), neutral, t)
            if (done !== null) {
              slot.answered = Number(done)
              slot.ms = t - this.enteredAt
            }
          }
          this.afterAnswer(t)
        }
        if (this.state === 'ANSWERING' && t - this.enteredAt >= this.cfg.answerTimeoutMs) this.check(t)
        break
      }
      case 'CHECKING':
        if (t - this.enteredAt >= CHECKING_MS) this.afterCheck(t)
        break
      case 'EXPLANATION': {
        // 舉手（雙手）確認繼續，或時間到自動下一題
        const g = inputs.some((i) => i.reliable && i.gesture.posture === 'both')
        const neutral = inputs.every((i) => !i.reliable || i.gesture.posture === 'neutral')
        const r = this.cfg.manual ? null : this.nextHold.update(g ? 'next' : null, neutral, t)
        if (r || t - this.enteredAt >= this.cfg.explanationMs) this.nextQuestion(t)
        break
      }
    }
  }

  /** 畫面上的「下一題」按鈕 */
  skipExplanation(t = this.lastT) {
    if (this.state === 'EXPLANATION') this.nextQuestion(t)
  }

  private buzzTimeout(t: number) {
    // 沒有人搶答：所有人記為未作答（不扣分、不進錯題本），直接看解析
    this.cfg.players.forEach((_, i) => {
      applyOutcome(this.scores[i], 'noAnswer', this.cfg.rules)
      this.record(i, null, false, 'noAnswer', null, t)
    })
    this.emit({ type: 'timeout', players: this.cfg.players.map((_, i) => i) })
    this.nextHold.reset(true)
    this.go('EXPLANATION', t, this.cfg.explanationMs)
  }

  /** 玩家離開畫面超過 1.2 秒 → 自動暫停 */
  private checkPresence(t: number, inputs: PlayerInput[]): boolean {
    const active = ['READING', 'COUNTDOWN', 'BUZZER_OPEN', 'BUZZER_PENDING', 'PLAYER_LOCKED', 'RESET_GESTURE', 'ANSWERING']
    if (!active.includes(this.state)) return false
    // 合作模式只需要輪到的玩家在場
    const needed = this.cfg.mode === 'coop' && this.current?.turn != null ? [this.current.turn] : this.cfg.players.map((_, i) => i)
    for (const i of needed) {
      if (inputs[i]?.present) this.missingSince[i] = null
      else {
        this.missingSince[i] ??= t
        if (t - this.missingSince[i]! >= LEFT_PAUSE_MS) {
          this.pause('playerLeft', t)
          return true
        }
      }
    }
    return false
  }

  private tickPaused(t: number, inputs: PlayerInput[]) {
    if (this.pauseReason === 'playerLeft') {
      // 所有人都回到站位且穩定 1 秒 → 自動繼續
      const ok = inputs.every((i) => i.reliable)
      if (ok) {
        this.allReliableSince ??= t
        if (t - this.allReliableSince >= RESUME_STABLE_MS) {
          this.allReliableSince = null
          this.missingSince = this.missingSince.map(() => null)
          this.resume(t)
        }
      } else this.allReliableSince = null
      return
    }
    if (this.pauseReason !== 'camera' && !this.cfg.manual) {
      // 暫停選單：雙手舉高 = 繼續，雙手張開 = 結束
      const anyBoth = inputs.some((i) => i.reliable && i.gesture.posture === 'both')
      const anyOut = inputs.some((i) => i.reliable && i.gesture.posture === 'out')
      const r = this.pauseHold.update(anyBoth ? 'resume' : anyOut ? 'end' : null, true, t)
      if (r === 'resume') this.resume(t)
      else if (r === 'end') this.finish(t)
    }
  }
}

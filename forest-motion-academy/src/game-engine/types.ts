import type { GestureState } from '../gestures/GestureRecognizer'
import type { GameModeId, Question } from '../types/question'
import type { Outcome, ScoreRules } from './scoring'

export type GameState =
  | 'WAITING'
  | 'CALIBRATING'
  | 'READY'
  | 'READING'
  | 'COUNTDOWN'
  | 'BUZZER_OPEN'
  | 'BUZZER_PENDING'
  | 'PLAYER_LOCKED'
  | 'RESET_GESTURE'
  | 'ANSWERING'
  | 'CHECKING'
  | 'EXPLANATION'
  | 'NEXT_QUESTION'
  | 'FINISHED'
  | 'PAUSED'

export type PauseReason = 'manual' | 'gesture' | 'playerLeft' | 'camera'

export interface PlayerSetup {
  name: string
  color: string
  grade: number
  profileId?: string
  character?: string
}

export interface GameConfig {
  mode: GameModeId
  players: PlayerSetup[]
  /** 每位玩家的題目佇列（合作打怪時依各自年級出題；其他模式所有玩家共用 questions[0]） */
  questions: Question[][]
  rules: ScoreRules
  /** 低年級二選一 */
  twoChoice: boolean
  /** 是非王：手臂模式或運動模式（蹲下 = 錯） */
  tfVariant: 'arms' | 'squat'
  answerTimeoutMs: number
  buzzTimeoutMs: number
  explanationMs: number
  /** 手動模式：沒有攝影機時用觸控／鍵盤作答（畫面會明確標示） */
  manual: boolean
  seed?: number
}

export interface PlayerInput {
  reliable: boolean
  present: boolean
  gesture: GestureState
  /** 空中拍答案：手掌目前碰到哪個答案（由 airtap 版面計算） */
  tap: number | null
}

export interface PreparedQuestion {
  q: Question
  options: string[]
  correctIndex: number
  /** 合作模式：輪到哪位玩家 */
  turn: number | null
}

export interface AnswerRecord {
  q: Question
  player: number
  choice: string | null
  correct: boolean
  outcome: Outcome
  /** 從開放作答到確認答案的時間 */
  ms: number | null
  mode: GameModeId
  at: number
}

export type GameEvent =
  | { type: 'state'; state: GameState }
  | { type: 'read'; segments: { text: string; lang: 'zh' | 'en' }[] }
  | { type: 'countdown'; n: number }
  | { type: 'buzzOpen' }
  | { type: 'locked'; players: number[] }
  | { type: 'answer'; player: number; index: number; correct: boolean; gained: number; bonus: number; steal: boolean }
  | { type: 'timeout'; players: number[] }
  | { type: 'streak'; player: number; streak: number }
  | { type: 'boss'; kind: 'hit' | 'special' | 'counter'; hp: number; shields: number }
  | { type: 'paused'; reason: PauseReason }
  | { type: 'resumed' }
  | { type: 'finished' }
  | { type: 'replay' }

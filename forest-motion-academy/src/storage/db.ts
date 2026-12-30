import Dexie, { type Table } from 'dexie'
import type { Outcome } from '../game-engine/scoring'
import type { GameModeId, Question, Subject } from '../types/question'

/** 本機玩家檔案：只有暱稱、年級、角色與代表色，不需要真實姓名或生日 */
export interface Profile {
  id: string
  nickname: string
  grade: number
  character: string
  color: string
  createdAt: number
}

/** 一局遊戲的摘要 */
export interface SessionRow {
  id: string
  profileId: string
  at: number
  mode: GameModeId
  subject: Subject | 'mixed'
  total: number
  correct: number
  wrong: number
  noAnswer: number
  sensorFail: number
  buzzWins: number
  bestStreak: number
  score: number
  avgMs: number | null
  together: boolean
  bossDefeated?: boolean
}

/** 每一次作答 */
export interface AnswerRow {
  id?: number
  profileId: string
  sessionId: string
  at: number
  questionId: string
  subject: Subject
  unit: string
  knowledgePoint: string
  outcome: Outcome
  choice: string | null
  correct: boolean
  ms: number | null
  mode: GameModeId
}

/** 錯題本（只收「知識答錯」，不收感應失敗、未作答、沒搶到） */
export interface WrongRow {
  key: string // profileId|questionId
  profileId: string
  question: Question
  choice: string | null
  firstWrongAt: number
  lastWrongAt: number
  times: number
  /** 間隔複習：0=當日、1=1天、2=3天、3=7天、4=14天、5=已完成 */
  stage: number
  dueAt: number
  mastered: boolean
}

export interface CustomBank {
  id: string
  name: string
  createdAt: number
}

export interface CustomQuestionRow extends Question {
  bankId: string
  updatedAt: number
}

export interface RewardRow {
  profileId: string
  seeds: number
  sun: number
  water: number
  stars: number
  /** 已種下的植物：成長值 0～100 */
  plants: { id: string; kind: string; growth: number; plantedAt: number }[]
  badges: string[]
  decorations: string[]
}

class FmaDB extends Dexie {
  profiles!: Table<Profile, string>
  sessions!: Table<SessionRow, string>
  answers!: Table<AnswerRow, number>
  wrong!: Table<WrongRow, string>
  banks!: Table<CustomBank, string>
  custom!: Table<CustomQuestionRow, string>
  rewards!: Table<RewardRow, string>
  constructor() {
    super('forest-motion-academy')
    this.version(1).stores({
      profiles: 'id, createdAt',
      sessions: 'id, profileId, at',
      answers: '++id, profileId, sessionId, at, subject, knowledgePoint, outcome',
      wrong: 'key, profileId, dueAt, mastered',
      banks: 'id',
      custom: 'id, bankId, updatedAt',
      rewards: 'profileId',
    })
  }
}

export const db = new FmaDB()

export const uid = () => (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36))

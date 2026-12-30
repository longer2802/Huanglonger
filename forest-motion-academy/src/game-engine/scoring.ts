/** 計分規則（家長可在設定中修改） */
export interface ScoreRules {
  correct: number
  streak3Bonus: number
  streak5Bonus: number
  wrong: number
  steal: number
  timeout: number
}

export const DEFAULT_RULES: ScoreRules = { correct: 100, streak3Bonus: 50, streak5Bonus: 100, wrong: 0, steal: 50, timeout: 0 }

/** 答題結果分類：只有 wrong 會進錯題本；感應失敗、未作答、沒搶到都不算學科錯誤 */
export type Outcome = 'correct' | 'wrong' | 'noAnswer' | 'sensorFail' | 'buzzLost' | 'steal'

export interface PlayerScore {
  score: number
  streak: number
  bestStreak: number
  correct: number
  wrong: number
  noAnswer: number
  sensorFail: number
  buzzWins: number
}

export const newScore = (): PlayerScore => ({ score: 0, streak: 0, bestStreak: 0, correct: 0, wrong: 0, noAnswer: 0, sensorFail: 0, buzzWins: 0 })

/** 套用一次答題結果，回傳本次得分與是否觸發連擊獎勵 */
export function applyOutcome(s: PlayerScore, o: Outcome, r: ScoreRules): { gained: number; bonus: number } {
  let gained = 0
  let bonus = 0
  if (o === 'correct' || o === 'steal') {
    gained = o === 'correct' ? r.correct : r.steal
    s.correct++
    s.streak++
    s.bestStreak = Math.max(s.bestStreak, s.streak)
    if (s.streak === 3) bonus = r.streak3Bonus
    else if (s.streak > 0 && s.streak % 5 === 0) bonus = r.streak5Bonus
  } else if (o === 'wrong') {
    gained = -Math.abs(r.wrong)
    s.wrong++
    s.streak = 0
  } else if (o === 'noAnswer') {
    gained = r.timeout
    s.noAnswer++
    s.streak = 0
  } else if (o === 'sensorFail') {
    // 感應失敗不扣分也不中斷連擊
    s.sensorFail++
  }
  s.score = Math.max(0, s.score + gained + bonus)
  return { gained, bonus }
}

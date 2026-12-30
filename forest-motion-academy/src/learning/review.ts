/** 間隔複習：答錯後安排當日、1 天、3 天、7 天、14 天後複習 */
export const REVIEW_DAYS = [0, 1, 3, 7, 14] as const
const DAY = 86400000

export interface ReviewState {
  stage: number
  dueAt: number
  mastered: boolean
}

/** 答錯（或複習時又答錯）：回到第 0 階段，當日就要複習 */
export function onWrong(now: number): ReviewState {
  return { stage: 0, dueAt: now, mastered: false }
}

/** 複習時答對：進到下一階段；完成 14 天後的複習就算熟練 */
export function onReviewCorrect(s: ReviewState, now: number): ReviewState {
  const next = s.stage + 1
  if (next >= REVIEW_DAYS.length) return { stage: REVIEW_DAYS.length, dueAt: Infinity, mastered: true }
  return { stage: next, dueAt: startOfDay(now) + REVIEW_DAYS[next] * DAY, mastered: false }
}

export function isDue(s: ReviewState, now: number) {
  return !s.mastered && s.dueAt <= now
}

export function startOfDay(t: number) {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export const STAGE_TEXT = ['今天複習', '1 天後', '3 天後', '7 天後', '14 天後', '已熟練']

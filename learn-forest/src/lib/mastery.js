import { addDays, daysBetween } from './dates.js'

export const REVIEW_INTERVALS = [1, 3, 7, 14, 30]

// 答錯縮短、獨立答對延長、提示後答對維持
export function nextReview(stage, result, today) {
  let s = stage ?? 0
  if (result === 'correct_independent') s = Math.min(s + 1, REVIEW_INTERVALS.length - 1)
  else if (result === 'wrong' || result === 'viewed_solution') s = 0
  return { stage: s, date: addDays(today, REVIEW_INTERVALS[s]) }
}

/**
 * 掌握程度必須根據跨日期的真實作答紀錄。一次答對不可直接判定為完全掌握。
 * attempts: [{ result, answer_day }]（已送出的作答，依時間排序）
 */
export function masteryOf(attempts) {
  const graded = attempts.filter(a => a.result && a.result !== 'pending_parent')
  if (graded.length === 0) return 'insufficient'
  const last = graded[graded.length - 1]
  const indepDays = [...new Set(graded.filter(a => a.result === 'correct_independent').map(a => a.answer_day))].sort()
  const correct = r => ['correct_independent', 'correct_with_hint', 'parent_assisted'].includes(r)
  if (!correct(last.result)) return 'weak'
  const lastTwo = graded.slice(-2)
  if (indepDays.length >= 3 && daysBetween(indepDays[0], indepDays[indepDays.length - 1]) >= 7 && lastTwo.every(a => a.result === 'correct_independent')) return 'stable'
  if (indepDays.length >= 2 && last.result === 'correct_independent') return 'initial'
  return 'reviewing'
}

// 完成率 = 已完成訂正的唯一題目數 / 需要訂正的唯一題目數 × 100%
export function progressOf(questionIds, statuses, isDone) {
  const ids = [...new Set(questionIds)]
  if (ids.length === 0) return { total: 0, done: 0, left: 0, pct: 0 }
  const done = ids.filter(id => isDone(statuses[id])).length
  return { total: ids.length, done, left: ids.length - done, pct: Math.round((done / ids.length) * 1000) / 10 }
}

// 考前出卷：預設 40% 歷史錯題、30% 重複錯誤觀念、20% AI 類似題、10% 已掌握抽查
export function mixCounts(total, ratio = { history: 0.4, repeat: 0.3, ai: 0.2, mastered: 0.1 }) {
  const keys = Object.keys(ratio)
  const raw = keys.map(k => total * ratio[k])
  const out = Object.fromEntries(keys.map((k, i) => [k, Math.floor(raw[i])]))
  let left = total - Object.values(out).reduce((a, b) => a + b, 0)
  const order = keys.map((k, i) => [k, raw[i] - Math.floor(raw[i])]).sort((a, b) => b[1] - a[1])
  for (let i = 0; left > 0; i++, left--) out[order[i % order.length][0]]++
  return out
}

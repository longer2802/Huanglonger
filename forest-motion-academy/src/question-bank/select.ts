import { builtinQuestions } from './builtin'
import { generateMath, generateMathTF } from '../generators/math'
import type { GameModeId, Question, Subject } from '../types/question'
import { mulberry32, shuffle } from '../utils/random'

export interface SelectOptions {
  grade: number
  /** 'mixed' = 綜合（五科混合） */
  subject: Subject | 'mixed'
  unit?: string | null
  difficulty?: 1 | 2 | 3 | null
  count: number
  mode: GameModeId
  /** 裝置沒有語音或語音關閉時，排除需要聽發音的題目 */
  speech: boolean
  custom?: Question[]
  /** 使用自訂題庫（只出自訂題） */
  customOnly?: boolean
  /** 最近出過的題目，盡量避開 */
  recent?: Set<string>
  seed?: number
}

/** 一、二年級的自然、社會整合為生活課程 */
export function subjectsFor(grade: number): Subject[] {
  return grade <= 2 ? ['chinese', 'math', 'english', 'life'] : ['chinese', 'math', 'english', 'science', 'social']
}

const needsAudio = (q: Question) => q.unit === '英文聽力'

function compatible(q: Question, mode: GameModeId) {
  if (mode === 'truefalse') return q.questionType === 'truefalse'
  if (mode === 'airtap' || mode === 'choice') return q.questionType !== 'truefalse'
  return true
}

/**
 * 依設定選題：年級優先，不夠時往下一個年級補（不會出比玩家年級更難的題目）；
 * 數學題不足時用動態出題補足；同一局不重複。
 */
export function selectQuestions(o: SelectOptions): Question[] {
  const rnd = mulberry32(o.seed ?? Date.now())
  const subjects: Subject[] = o.subject === 'mixed' ? subjectsFor(o.grade) : [o.subject === 'life' && o.grade > 2 ? 'science' : o.subject]
  const base = o.customOnly ? (o.custom ?? []) : [...builtinQuestions(), ...(o.custom ?? [])]
  const ok = (q: Question) =>
    subjects.includes(q.subject) &&
    compatible(q, o.mode) &&
    (o.speech || !needsAudio(q)) &&
    (!o.unit || q.unit === o.unit) &&
    (!o.difficulty || q.difficulty === o.difficulty)
  const picked: Question[] = []
  const seen = new Set<string>()
  const take = (list: Question[], n: number) => {
    // 最近出過的題目排在後面
    const fresh = shuffle(list.filter((q) => !o.recent?.has(q.id)), rnd)
    const stale = shuffle(list.filter((q) => o.recent?.has(q.id)), rnd)
    for (const q of [...fresh, ...stale]) {
      if (picked.length >= n) break
      if (seen.has(q.id) || seen.has(q.question)) continue
      seen.add(q.id)
      seen.add(q.question)
      picked.push(q)
    }
  }
  if (o.customOnly) {
    take(base.filter((q) => compatible(q, o.mode) && (o.speech || !needsAudio(q))), o.count)
    return picked
  }
  // 綜合模式：各科平均分配
  const per = Math.ceil(o.count / subjects.length)
  for (const s of shuffle(subjects, rnd)) {
    const target = Math.min(o.count, picked.length + per)
    for (let g = o.grade; g >= 1 && picked.length < target; g--) take(base.filter((q) => ok(q) && q.subject === s && q.grade === g), target)
    if (s === 'math') {
      // 數學：用動態出題補足（題目由公式計算）
      let guard = 0
      while (picked.length < target && guard++ < 200) {
        const q = o.mode === 'truefalse' ? generateMathTF(o.grade, rnd) : generateMath(o.grade, rnd)
        if (!o.unit || q.unit === o.unit) take([q], target)
      }
    }
  }
  // 其他科題目不夠時，用數學動態題補足總題數
  let guard = 0
  while (picked.length < o.count && guard++ < 300) take([o.mode === 'truefalse' ? generateMathTF(o.grade, rnd) : generateMath(o.grade, rnd)], o.count)
  return shuffle(picked, rnd).slice(0, o.count)
}

/** 某年級某科可選的單元 */
export function unitsFor(grade: number, subject: Subject | 'mixed'): string[] {
  if (subject === 'mixed') return []
  const set = new Set(builtinQuestions().filter((q) => q.subject === subject && q.grade <= grade).map((q) => q.unit))
  return [...set]
}

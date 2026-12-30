import type { AnswerRow } from '../storage/db'
import type { Subject } from '../types/question'
import { startOfDay } from './review'

/** 只有真正作答的題目才算進正確率；感應失敗、沒搶到、未作答分開統計 */
const counted = (a: AnswerRow) => a.outcome === 'correct' || a.outcome === 'wrong' || a.outcome === 'steal'

export interface Analytics {
  total: number
  answered: number
  bySubject: { subject: Subject; correct: number; total: number; rate: number }[]
  last7: { day: number; correct: number; total: number }[]
  topWrong: { knowledgePoint: string; subject: Subject; count: number }[]
  units: { subject: Subject; unit: string; correct: number; total: number; mastery: number }[]
  noAnswer: number
  sensorFail: number
  buzzLost: number
}

export function analyze(rows: AnswerRow[], now = Date.now()): Analytics {
  const ans = rows.filter(counted)
  const subj = new Map<Subject, { c: number; t: number }>()
  for (const a of ans) {
    const s = subj.get(a.subject) ?? { c: 0, t: 0 }
    s.t++
    if (a.correct) s.c++
    subj.set(a.subject, s)
  }
  const today = startOfDay(now)
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const day = today - (6 - i) * 86400000
    const list = ans.filter((a) => a.at >= day && a.at < day + 86400000)
    return { day, total: list.length, correct: list.filter((a) => a.correct).length }
  })
  const kp = new Map<string, { subject: Subject; count: number }>()
  for (const a of ans.filter((a) => !a.correct)) {
    const k = kp.get(a.knowledgePoint) ?? { subject: a.subject, count: 0 }
    k.count++
    kp.set(a.knowledgePoint, k)
  }
  const um = new Map<string, { subject: Subject; unit: string; c: number; t: number }>()
  for (const a of ans) {
    const key = a.subject + '|' + a.unit
    const u = um.get(key) ?? { subject: a.subject, unit: a.unit, c: 0, t: 0 }
    u.t++
    if (a.correct) u.c++
    um.set(key, u)
  }
  return {
    total: rows.length,
    answered: ans.length,
    bySubject: [...subj].map(([subject, s]) => ({ subject, correct: s.c, total: s.t, rate: s.t ? s.c / s.t : 0 })),
    last7,
    topWrong: [...kp].map(([knowledgePoint, v]) => ({ knowledgePoint, ...v })).sort((a, b) => b.count - a.count).slice(0, 5),
    // 熟練度：答題 3 次以上才計算，避免一題就下結論
    units: [...um.values()].filter((u) => u.t >= 3).map((u) => ({ subject: u.subject, unit: u.unit, correct: u.c, total: u.t, mastery: u.c / u.t })).sort((a, b) => a.mastery - b.mastery),
    noAnswer: rows.filter((a) => a.outcome === 'noAnswer').length,
    sensorFail: rows.filter((a) => a.outcome === 'sensorFail').length,
    buzzLost: rows.filter((a) => a.outcome === 'buzzLost').length,
  }
}

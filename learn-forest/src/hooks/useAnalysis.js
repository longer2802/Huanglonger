import { useQuery } from '@tanstack/react-query'
import { db } from '@/api/db'
import { isDone, SUBJECTS } from '@/lib/constants'
import { addDays, taipeiDay } from '@/lib/dates'
import { tagName } from '@/lib/tags'

// 所有統計數據都來自資料庫中的真實紀錄
export function useAnalysis(childId) {
  return useQuery({
    queryKey: ['analysis', childId],
    queryFn: async () => {
      const today = taipeiDay()
      const from = addDays(today, -29)
      const [wqs, kp, attempts, reports] = await Promise.all([
        db.WrongQuestions.filter({ child_id: childId }, '-created_date', 500),
        db.KnowledgeProgress.filter({ child_id: childId }, '-wrong_question_count', 200),
        db.AnswerAttempts.filter({ child_id: childId, status: 'submitted', answer_day: { $gte: from } }, 'answered_at', 1000),
        db.LearningReports.filter({ child_id: childId }, '-created_date', 1),
      ])
      const bySubject = SUBJECTS.map(s => ({ name: s, count: wqs.filter(w => w.subject === s).length })).filter(r => r.count)
      const days = Array.from({ length: 30 }, (_, i) => addDays(from, i))
      const doneByDay = Object.fromEntries(days.map(d => [d, new Set()]))
      for (const a of attempts) if (isDone(a.result) && doneByDay[a.answer_day]) doneByDay[a.answer_day].add(a.question_id)
      const daily = days.map(d => ({ day: d.slice(5).replace('-', '/'), count: doneByDay[d].size }))
      const graded = attempts.filter(a => a.result && a.result !== 'pending_parent')
      const indep = graded.filter(a => a.result === 'correct_independent').length
      const hinted = graded.filter(a => (a.hints_used ?? 0) > 0).length
      const topTags = kp.slice(0, 10).map(k => ({ name: tagName(k.tag_id), count: k.wrong_question_count, id: k.tag_id }))
      // 兩種重複錯誤分開統計
      const repeatSame = wqs.filter(w => (w.wrong_count ?? 0) >= 2).sort((a, b) => b.wrong_count - a.wrong_count)
      const crossExam = kp.filter(k => (k.cross_exam_count ?? 0) >= 2).sort((a, b) => b.cross_exam_count - a.cross_exam_count)
      const focus = kp.filter(k => ['weak', 'reviewing', 'insufficient'].includes(k.mastery)).sort((a, b) => b.cross_exam_count - a.cross_exam_count || b.wrong_question_count - a.wrong_question_count).slice(0, 6)
      return { wqs, kp, bySubject, daily, graded: graded.length, indepRate: graded.length ? Math.round((indep / graded.length) * 100) : null, hintRate: graded.length ? Math.round((hinted / graded.length) * 100) : null, topTags, repeatSame, crossExam, focus, report: reports[0] ?? null }
    },
  })
}

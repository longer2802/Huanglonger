import { useQuery } from '@tanstack/react-query'
import { db } from '@/api/db'
import { isDone } from '@/lib/constants'
import { taipeiDay } from '@/lib/dates'

export function useHomeData(childId) {
  return useQuery({
    queryKey: ['home', childId],
    enabled: !!childId,
    queryFn: async () => {
      const today = taipeiDay()
      const [todayAttempts, uncorrected, due, exams, weak, corrected, activeSessions] = await Promise.all([
        db.AnswerAttempts.filter({ child_id: childId, answer_day: today, status: 'submitted' }, '-answered_at', 500),
        db.WrongQuestions.count({ child_id: childId, corrected: false }),
        db.WrongQuestions.count({ child_id: childId, corrected: true, next_review_date: { $lte: today } }),
        db.Exams.filter({ child_id: childId }, '-created_date', 5),
        db.KnowledgeProgress.filter({ child_id: childId, mastery: { $in: ['weak', 'reviewing', 'insufficient'] } }, '-cross_exam_count', 3),
        db.WrongQuestions.count({ child_id: childId, corrected: true }),
        db.CorrectionSessions.filter({ child_id: childId, status: 'active' }, '-updated_date', 5),
      ])
      const doneToday = new Set(todayAttempts.filter(a => isDone(a.result)).map(a => a.wrong_question_id)).size
      const remaining = uncorrected + due
      const need = doneToday + remaining
      return { doneToday, remaining, need, pct: need ? Math.round((doneToday / need) * 1000) / 10 : 0, due, exams, weak, corrected, activeSessions }
    },
  })
}

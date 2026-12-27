import { useQuery } from '@tanstack/react-query'
import { db } from '@/api/db'

export function useSessionData(sessionId) {
  return useQuery({
    queryKey: ['session', sessionId],
    queryFn: async () => {
      const session = await db.CorrectionSessions.get(sessionId)
      const qs = session.question_ids.length ? await db.Questions.filter({ id: { $in: session.question_ids } }, 'created_date', 500) : []
      const byId = Object.fromEntries(qs.map(q => [q.id, q]))
      const questions = session.question_ids.map(id => byId[id]).filter(Boolean)
      const pageIds = [...new Set(questions.map(q => q.page_id).filter(Boolean))]
      const pages = pageIds.length ? await db.ExamPages.filter({ id: { $in: pageIds } }, 'page_number', 100) : []
      const drafts = await db.AnswerAttempts.filter({ session_id: sessionId, status: 'draft' }, '-updated_date', 500)
      return { session, questions, pages: Object.fromEntries(pages.map(p => [p.id, p])), drafts: Object.fromEntries(drafts.map(d => [d.question_id, d])) }
    },
    staleTime: Infinity,
  })
}

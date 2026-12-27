import { useQuery } from '@tanstack/react-query'
import { db } from '@/api/db'

export function usePaper(paperId) {
  return useQuery({
    queryKey: ['paper', paperId],
    queryFn: async () => {
      const paper = await db.PracticePapers.get(paperId)
      const qs = paper.question_ids.length ? await db.Questions.filter({ id: { $in: paper.question_ids } }, 'created_date', 200) : []
      const byId = Object.fromEntries(qs.map(q => [q.id, q]))
      const questions = paper.question_ids.map(id => byId[id]).filter(Boolean)
      const wqs = await db.WrongQuestions.filter({ question_id: { $in: paper.question_ids } }, 'created_date', 200)
      return { paper, questions, wqMap: Object.fromEntries(wqs.map(w => [w.question_id, w])) }
    },
  })
}

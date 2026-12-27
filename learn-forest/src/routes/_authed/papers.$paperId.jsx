import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { PenLine, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { db } from '@/api/db'
import { QUESTION_TYPES } from '@/lib/constants'
import { createSession } from '@/lib/workflows'
import { usePaper } from '@/hooks/usePaper'
import Loading from '@/components/lf/Loading'
import { useChild } from '@/lib/child-context'

export const Route = createFileRoute('/_authed/papers/$paperId')({ head: () => ({ meta: [{ title: '複習考卷｜訂正小森林' }] }), component: Page })

function Page() {
  const { paperId } = Route.useParams()
  const { isChild } = useChild()
  const nav = useNavigate()
  const { data, isPending } = usePaper(paperId)
  if (isPending) return <Loading />
  const { paper, questions, wqMap } = data
  const start = async () => {
    let sid = paper.session_id
    if (!sid) {
      const s = await createSession({ child_id: paper.child_id, paper_id: paper.id, kind: 'practice', mode: 'clean', title: paper.title, questions, wqMap })
      await db.PracticePapers.update(paper.id, { session_id: s.id }); sid = s.id
    }
    nav({ to: '/correct/$sessionId', params: { sessionId: sid } })
  }
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-2xl font-bold">{paper.title}</h1>
      {paper.notice && <p className="rounded-xl bg-secondary/40 px-3 py-2 text-sm">{paper.notice}</p>}
      <div className="flex flex-wrap gap-2">
        <Button className="h-14 px-6 text-base" onClick={start}><PenLine className="h-5 w-5" />在平板上作答</Button>
        {!isChild && <Button asChild variant="outline" className="h-14"><Link to="/papers/$paperId/print" params={{ paperId }} search={{ part: 'blank' }}><Printer className="h-4 w-4" />列印空白考卷</Link></Button>}
        {!isChild && <Button asChild variant="outline" className="h-14"><Link to="/papers/$paperId/print" params={{ paperId }} search={{ part: 'answers' }}><Printer className="h-4 w-4" />列印答案詳解</Link></Button>}
      </div>
      <ol className="space-y-2">{questions.map((q, i) => <li key={q.id} className="lf-card flex gap-3 p-4"><span className="font-bold">{i + 1}.</span><div className="min-w-0"><p className="line-clamp-2">{q.question_text ?? '（原卷題目）'}</p><p className="text-xs text-muted-foreground">{q.subject}・{QUESTION_TYPES[q.question_type]}{q.source === 'ai_similar' ? '・AI 練習題' : ''}</p></div></li>)}</ol>
    </div>
  )
}

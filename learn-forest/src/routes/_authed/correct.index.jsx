import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, ClipboardCheck, PencilLine, PlayCircle } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { db } from '@/api/db'
import { useChild } from '@/lib/child-context'
import { fmtDate } from '@/lib/dates'
import EmptyState from '@/components/lf/EmptyState'
import Loading from '@/components/lf/Loading'
import PageHeader from '@/components/lf/PageHeader'

export const Route = createFileRoute('/_authed/correct/')({ head: () => ({ meta: [{ title: '訂正｜訂正小森林' }] }), component: Page })

const KIND = { exam: '考卷訂正', review: '智慧複習', practice: '錯題練習', similar: '相似題練習' }

function Page() {
  const { childId, isChild } = useChild()
  const q = useQuery({
    queryKey: ['sessions', childId],
    queryFn: async () => {
      const [active, done, toConfirm] = await Promise.all([
        db.CorrectionSessions.filter({ child_id: childId, status: 'active' }, '-updated_date', 30),
        db.CorrectionSessions.filter({ child_id: childId, status: 'done' }, '-updated_date', 10),
        db.Exams.filter({ child_id: childId, recognition_status: { $in: ['recognized', 'manual', 'failed'] } }, '-created_date', 10),
      ])
      return { active, done, toConfirm }
    },
  })
  if (q.isPending) return <Loading />
  const { active, done, toConfirm } = q.data
  return (
    <div className="space-y-6">
      <PageHeader title="訂正任務" subtitle="一題一題慢慢來，完成的題目會自動存進錯題本" />
      {!isChild && toConfirm.length > 0 && (
        <section><h2 className="mb-2 font-heading text-lg font-bold">等待家長確認錯題</h2>
          <ul className="grid gap-3 sm:grid-cols-2">{toConfirm.map(e => <li key={e.id}><Link to="/exams/$examId" params={{ examId: e.id }} className="lf-card flex items-center gap-3 p-4 hover:border-primary"><ClipboardCheck className="h-6 w-6 text-orange-500" /><div><p className="font-medium">{e.subject}・{e.title}</p><p className="text-xs text-muted-foreground">{fmtDate(e.exam_date)}</p></div></Link></li>)}</ul>
        </section>
      )}
      <section><h2 className="mb-2 font-heading text-lg font-bold">進行中</h2>
        {active.length === 0 ? <EmptyState icon={PencilLine} title="目前沒有進行中的訂正">{isChild ? '請家長先拍考卷，或到錯題本練習。' : '拍攝考卷並確認錯題後，就可以開始訂正。'}</EmptyState> : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {active.map(s => (
              <li key={s.id}><Link to="/correct/$sessionId" params={{ sessionId: s.id }} className="lf-card block p-4 hover:border-primary">
                <div className="flex items-center gap-2"><PlayCircle className="h-5 w-5 text-primary" /><p className="font-medium">{s.title}</p></div>
                <p className="mt-1 text-xs text-muted-foreground">{KIND[s.kind]}・{s.completed_count}/{s.question_ids.length} 題</p>
                <Progress value={s.progress} className="mt-2 h-2" />
              </Link></li>
            ))}
          </ul>
        )}
      </section>
      {done.length > 0 && (
        <section><h2 className="mb-2 font-heading text-lg font-bold">最近完成</h2>
          <ul className="space-y-2">{done.map(s => <li key={s.id}><Link to="/correct/$sessionId/done" params={{ sessionId: s.id }} className="flex min-h-12 items-center gap-2 rounded-2xl px-3 hover:bg-muted"><CheckCircle2 className="h-5 w-5 text-primary" />{s.title}<span className="ml-auto text-xs text-muted-foreground">{fmtDate(s.ended_at)}</span></Link></li>)}</ul>
        </section>
      )}
    </div>
  )
}

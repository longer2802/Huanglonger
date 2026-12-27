import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { CalendarCheck, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { db } from '@/api/db'
import { useChild } from '@/lib/child-context'
import { taipeiDay } from '@/lib/dates'
import { REVIEW_INTERVALS } from '@/lib/mastery'
import { startPractice } from '@/lib/workflows'
import EmptyState from '@/components/lf/EmptyState'
import Loading from '@/components/lf/Loading'
import PageHeader from '@/components/lf/PageHeader'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_authed/review')({ head: () => ({ meta: [{ title: '智慧複習｜訂正小森林' }] }), component: Page })

function Page() {
  const { childId } = useChild()
  const nav = useNavigate()
  const [n, setN] = useState(10)
  const [busy, setBusy] = useState(false)
  const today = taipeiDay()
  const q = useQuery({
    queryKey: ['review', childId, today],
    queryFn: async () => {
      const due = (await db.WrongQuestions.filter({ child_id: childId, next_review_date: { $lte: today } }, 'next_review_date', 300)).filter(w => w.corrected || w.in_review_list)
      return due.sort((a, b) => (a.next_review_date ?? '').localeCompare(b.next_review_date ?? '') || (b.wrong_count ?? 0) - (a.wrong_count ?? 0))
    },
  })
  if (q.isPending) return <Loading />
  const start = async () => {
    setBusy(true)
    try { const pick = q.data.slice(0, n); const s = await startPractice(childId, pick, 'review', `今日複習（${pick.length} 題）`); nav({ to: '/correct/$sessionId', params: { sessionId: s.id } }) } catch (e) { toast.error(e.message); setBusy(false) }
  }
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader title="智慧複習" subtitle={`複習週期：第 ${REVIEW_INTERVALS.join('、')} 天。答錯會縮短，獨立答對會延長。`} />
      {q.data.length === 0 ? <EmptyState icon={CalendarCheck} title="今天沒有需要複習的題目">完成訂正的錯題會依照週期回來複習。</EmptyState> : (
        <div className="lf-card space-y-4 p-5">
          <p className="text-lg">今日待複習 <b className="text-primary">{q.data.length}</b> 題</p>
          <div className="grid grid-cols-4 gap-2">
            {[5, 10, 15].map(v => <button key={v} onClick={() => setN(v)} className={cn('h-14 rounded-2xl border text-lg font-semibold', n === v ? 'border-primary bg-primary text-primary-foreground' : 'bg-card')}>{v} 題</button>)}
            <Input type="number" min={1} max={50} aria-label="自訂題數" className="h-14 text-center text-lg" value={[5, 10, 15].includes(n) ? '' : n} placeholder="自訂" onChange={e => setN(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} />
          </div>
          <Button className="h-14 w-full text-base" disabled={busy} onClick={start}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}開始複習 {Math.min(n, q.data.length)} 題</Button>
        </div>
      )}
    </div>
  )
}

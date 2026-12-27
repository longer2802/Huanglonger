import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { FilePlus2, Files } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { db } from '@/api/db'
import { useChild } from '@/lib/child-context'
import { fmtDate } from '@/lib/dates'
import EmptyState from '@/components/lf/EmptyState'
import Loading from '@/components/lf/Loading'
import PageHeader from '@/components/lf/PageHeader'

export const Route = createFileRoute('/_authed/papers/')({ head: () => ({ meta: [{ title: '考前複習｜訂正小森林' }] }), component: Page })

function Page() {
  const { childId, isChild } = useChild()
  const q = useQuery({ queryKey: ['papers', childId], queryFn: () => db.PracticePapers.filter({ child_id: childId }, '-created_date', 50) })
  return (
    <div className="space-y-4">
      <PageHeader title="考前複習" subtitle="從錯題本一鍵出考卷，可在平板作答或列印" action={!isChild && <Button asChild className="h-12"><Link to="/papers/new"><FilePlus2 className="h-4 w-4" />考前一鍵出考卷</Link></Button>} />
      <Button asChild variant="outline" className="h-12"><Link to="/review">今日智慧複習</Link></Button>
      {q.isPending ? <Loading /> : q.data.length === 0 ? <EmptyState icon={Files} title="還沒有複習考卷" /> : (
        <ul className="grid gap-3 sm:grid-cols-2">{q.data.map(p => <li key={p.id}><Link to="/papers/$paperId" params={{ paperId: p.id }} className="lf-card block p-4 hover:border-primary"><p className="font-medium">{p.title}</p><p className="text-sm text-muted-foreground">{p.question_ids.length} 題・{fmtDate(p.created_date)}</p></Link></li>)}</ul>
      )}
    </div>
  )
}

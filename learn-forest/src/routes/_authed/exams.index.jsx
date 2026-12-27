import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Camera, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { db } from '@/api/db'
import { useChild } from '@/lib/child-context'
import { fmtDate } from '@/lib/dates'
import ExamThumb from '@/components/exams/ExamThumb'
import EmptyState from '@/components/lf/EmptyState'
import Loading from '@/components/lf/Loading'
import PageHeader from '@/components/lf/PageHeader'
import ParentOnly from '@/components/lf/ParentOnly'

export const Route = createFileRoute('/_authed/exams/')({ head: () => ({ meta: [{ title: '考卷｜訂正小森林' }] }), component: Page })

const STATUS = { uploaded: '已上傳', recognizing: 'AI 辨識中', recognized: '等待家長確認', failed: '辨識失敗', manual: '手動框選', confirmed: '已確認' }

function Page() {
  const { childId } = useChild()
  const q = useQuery({ queryKey: ['exams', childId], queryFn: () => db.Exams.filter({ child_id: childId }, '-exam_date', 100) })
  return (
    <ParentOnly>
      <PageHeader title="考卷" action={<Button asChild className="h-12"><Link to="/exams/new"><Camera className="h-4 w-4" />拍攝考卷</Link></Button>} />
      {q.isPending ? <Loading /> : q.data.length === 0 ? <EmptyState icon={FileText} title="還沒有考卷">拍下老師批改過的考卷，系統會幫你找出錯題。</EmptyState> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {q.data.map(e => (
            <li key={e.id}>
              <Link to="/exams/$examId" params={{ examId: e.id }} className="lf-card flex gap-3 p-3 hover:border-primary">
                <ExamThumb exam={e} className="h-24 w-[72px]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{e.title}</p>
                  <p className="text-sm text-muted-foreground">{e.subject}・{e.grade}・{e.exam_type}</p>
                  <p className="text-sm text-muted-foreground">{fmtDate(e.exam_date)}・{STATUS[e.recognition_status] ?? ''}</p>
                  <div className="mt-2 flex items-center gap-2"><Progress value={e.progress ?? 0} className="h-2" /><span className="text-xs">{e.corrected_count ?? 0}/{e.wrong_count ?? 0}</span></div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </ParentOnly>
  )
}

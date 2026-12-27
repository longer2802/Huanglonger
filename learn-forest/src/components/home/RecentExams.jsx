import { Link } from '@tanstack/react-router'
import { FileText } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { fmtDate } from '@/lib/dates'
import ExamThumb from '@/components/exams/ExamThumb'

export default function RecentExams({ exams, hidden }) {
  if (hidden) return null
  return (
    <section className="lf-card p-5">
      <div className="mb-3 flex items-center justify-between"><h2 className="font-heading text-lg font-bold">最近考卷</h2><Link to="/exams" className="text-sm text-primary">全部</Link></div>
      {exams.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground"><FileText className="mx-auto mb-2 h-8 w-8 text-primary" />還沒有考卷，先拍一張吧。</p> : (
        <ul className="space-y-3">
          {exams.map(e => (
            <li key={e.id}>
              <Link to="/exams/$examId" params={{ examId: e.id }} className="flex items-center gap-3 rounded-2xl p-1 hover:bg-muted">
                <ExamThumb exam={e} className="h-16 w-12" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{e.subject}・{e.title}</p>
                  <p className="text-xs text-muted-foreground">{fmtDate(e.exam_date)}・錯 {e.wrong_count ?? 0} 題</p>
                  <Progress value={e.progress ?? 0} className="mt-1.5 h-2" />
                </div>
                <span className="w-12 text-right text-sm font-semibold">{Math.round(e.progress ?? 0)}%</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

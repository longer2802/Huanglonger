import { useEffect } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { BookMarked, Home, RotateCcw, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { db } from '@/api/db'
import { isDone } from '@/lib/constants'
import { tagName } from '@/lib/tags'
import { parseJSON, startPractice } from '@/lib/workflows'
import { progressOf } from '@/lib/mastery'
import ForestArt from '@/components/lf/ForestArt'
import Loading from '@/components/lf/Loading'

export const Route = createFileRoute('/_authed/correct/$sessionId_/done')({ head: () => ({ meta: [{ title: '完成訂正｜訂正小森林' }] }), component: Page })

function Page() {
  const { sessionId } = Route.useParams()
  const nav = useNavigate()
  const q = useQuery({
    queryKey: ['done', sessionId],
    queryFn: async () => {
      const s = await db.CorrectionSessions.get(sessionId)
      const ids = (s.wrong_question_ids ?? []).filter(Boolean)
      const wqs = ids.length ? await db.WrongQuestions.filter({ id: { $in: ids } }, 'created_date', 500) : []
      return { s, wqs }
    },
  })
  const s = q.data?.s
  const st = parseJSON(s?.statuses, {})
  const p = s ? progressOf(s.question_ids, st, isDone) : null
  useEffect(() => {
    if (s && s.status !== 'done' && p.left === 0) db.CorrectionSessions.update(s.id, { status: 'done', ended_at: new Date().toISOString() })
  }, [s, p?.left])
  if (q.isPending) return <Loading />
  const vals = Object.values(st)
  const indep = vals.filter(v => v === 'correct_independent').length
  const hinted = vals.filter(v => v === 'correct_with_hint' || v === 'viewed_solution').length
  const mins = Math.max(1, Math.round((s.active_seconds ?? 0) / 60))
  const weak = [...new Set(q.data.wqs.filter(w => w.mastery === 'weak' || (w.wrong_count ?? 0) > 0).flatMap(w => w.knowledge_tags ?? []))]
  const again = async () => { try { const ns = await startPractice(s.child_id, q.data.wqs, 'practice', `再練一次：${s.title}`, s.mode); nav({ to: '/correct/$sessionId', params: { sessionId: ns.id } }) } catch (e) { toast.error(e.message) } }
  return (
    <div className="mx-auto max-w-xl space-y-5 text-center">
      <ForestArt stage="sprout" className="mx-auto w-56" />
      <h1 className="font-heading text-3xl font-bold">{p.left === 0 ? '恭喜完成訂正！' : '今天先到這裡'}</h1>
      <p className="text-muted-foreground">{s.title}</p>
      <div className="lf-card grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
        <div><p className="text-2xl font-bold">{p.done}/{p.total}</p><p className="text-xs text-muted-foreground">完成題數</p></div>
        <div><p className="text-2xl font-bold text-primary">{indep}</p><p className="text-xs text-muted-foreground">獨立答對</p></div>
        <div><p className="text-2xl font-bold">{hinted}</p><p className="text-xs text-muted-foreground">提示後答對</p></div>
        <div><p className="text-2xl font-bold">{mins} 分</p><p className="text-xs text-muted-foreground">本次學習時間</p></div>
      </div>
      {weak.length > 0 && <div className="lf-card p-4 text-left"><p className="mb-2 font-medium">還需要加強的觀念</p><div className="flex flex-wrap gap-2">{weak.map(t => <span key={t} className="rounded-full bg-orange-100 px-3 py-1 text-sm text-orange-800">{tagName(t)}</span>)}</div></div>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Button className="h-14" onClick={again}><RotateCcw className="h-4 w-4" />重新練習</Button>
        <Button asChild variant="outline" className="h-14"><Link to="/wrongbook"><BookMarked className="h-4 w-4" />查看錯題本</Link></Button>
        <Button asChild variant="outline" className="h-14"><Link to="/wrongbook" search={{ similar: 1 }}><Sparkles className="h-4 w-4" />練習類似題</Link></Button>
        <Button asChild variant="ghost" className="h-14"><Link to="/"><Home className="h-4 w-4" />回到首頁</Link></Button>
      </div>
    </div>
  )
}

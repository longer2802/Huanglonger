import { useMemo, useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { BookMarked, Loader2, Play, Sparkles, Star } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { db } from '@/api/db'
import { generateSimilar } from '@/lib/ai-fns'
import { useChild } from '@/lib/child-context'
import { MASTERY } from '@/lib/constants'
import { fmtDate, taipeiDay } from '@/lib/dates'
import { KNOWLEDGE_TAGS, tagName } from '@/lib/tags'
import { createSession, startPractice } from '@/lib/workflows'
import Filters from '@/components/wrongbook/Filters'
import EmptyState from '@/components/lf/EmptyState'
import Loading from '@/components/lf/Loading'
import PageHeader from '@/components/lf/PageHeader'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_authed/wrongbook/')({
  validateSearch: s => ({ similar: s.similar ? 1 : undefined }),
  head: () => ({ meta: [{ title: '錯題本｜訂正小森林' }] }),
  component: Page,
})

const TABS = [
  ['all', '全部錯題', () => true],
  ['todo', '尚未訂正', w => !w.corrected],
  ['done', '已經訂正', w => w.corrected],
  ['repeat', '反覆答錯', w => (w.wrong_count ?? 0) >= 2],
  ['due', '需要複習', (w, t) => w.corrected && w.next_review_date && w.next_review_date <= t],
  ['mastered', '已經掌握', w => w.mastery === 'initial' || w.mastery === 'stable'],
  ['fav', '我的收藏', w => w.favorite || w.in_review_list],
]

function Page() {
  const { childId, isChild } = useChild()
  const search = Route.useSearch()
  const nav = useNavigate()
  const similarFn = useServerFn(generateSimilar)
  const [tab, setTab] = useState('all')
  const [f, setF] = useState({})
  const [sel, setSel] = useState([])
  const [busy, setBusy] = useState('')
  const q = useQuery({
    queryKey: ['wrongbook', childId],
    queryFn: async () => {
      const wqs = await db.WrongQuestions.filter({ child_id: childId }, '-created_date', 500)
      const ids = wqs.map(w => w.question_id)
      const qs = ids.length ? await db.Questions.filter({ id: { $in: ids } }, 'created_date', 500) : []
      return { wqs, qmap: Object.fromEntries(qs.map(x => [x.id, x])) }
    },
  })
  const today = taipeiDay()
  const list = useMemo(() => {
    if (!q.data) return []
    const test = TABS.find(t => t[0] === tab)[2]
    const unitTags = f.unit ? KNOWLEDGE_TAGS.filter(t => t.unit === f.unit).map(t => t.tag_id) : null
    return q.data.wqs.filter(w => test(w, today)
      && (!f.subject || w.subject === f.subject) && (!f.grade || w.grade === f.grade)
      && (!f.tag || (w.knowledge_tags ?? []).includes(f.tag)) && (!unitTags || (w.knowledge_tags ?? []).some(t => unitTags.includes(t)))
      && (!f.minWrong || (w.wrong_count ?? 0) >= Number(f.minWrong))
      && (!f.from || (w.exam_date ?? w.created_date?.slice(0, 10)) >= f.from) && (!f.to || (w.exam_date ?? w.created_date?.slice(0, 10)) <= f.to))
  }, [q.data, tab, f, today])
  const selected = list.filter(w => sel.includes(w.id))
  const practice = async () => {
    setBusy('p')
    try { const s = await startPractice(childId, selected.length ? selected : list.slice(0, 10), 'practice', `錯題練習（${(selected.length || Math.min(10, list.length))} 題）`); nav({ to: '/correct/$sessionId', params: { sessionId: s.id } }) } catch (e) { toast.error(e.message) } finally { setBusy('') }
  }
  const similar = async () => {
    const picks = (selected.length ? selected : list).slice(0, 5)
    if (!picks.length) return toast.message('請先勾選題目')
    setBusy('s')
    const r = await similarFn({ data: { questionIds: picks.map(w => w.question_id), perQuestion: picks.length > 2 ? 1 : 2 } })
    setBusy('')
    if (r?.error) return toast.error(r.error)
    if (!r.created.length) return toast.error('AI 產生的題目沒有通過答案驗算，未建立練習。')
    if (r.dropped) toast.message(`有 ${r.dropped} 題沒有通過答案驗算，已自動移除。`)
    const qs = await db.Questions.filter({ id: { $in: r.created } }, 'created_date', 50)
    const s = await createSession({ child_id: childId, kind: 'similar', mode: 'clean', title: 'AI 相似題練習', questions: qs })
    nav({ to: '/correct/$sessionId', params: { sessionId: s.id } })
  }
  if (q.isPending) return <Loading />
  return (
    <div className="space-y-4">
      <PageHeader title="錯題本" subtitle="所有確認過的錯題都會永久保存，訂正後也保留歷史" />
      {search.similar && <p className="rounded-xl bg-secondary/40 px-3 py-2 text-sm">勾選最多 5 題，按「練習相似題」由 AI 出同觀念的新題目（會使用 AI 次數，並經過答案驗算）。</p>}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map(([id, label]) => <Button key={id} variant={tab === id ? 'default' : 'outline'} className="h-11 shrink-0 rounded-full" onClick={() => setTab(id)}>{label}</Button>)}
      </div>
      <Filters f={f} setF={setF} />
      <div className="sticky top-16 z-10 flex flex-wrap items-center gap-2 rounded-2xl bg-background/95 py-2 backdrop-blur">
        <span className="text-sm text-muted-foreground">{list.length} 題{sel.length ? `，已選 ${selected.length} 題` : ''}</span>
        <Button className="ml-auto h-12" disabled={!list.length || !!busy} onClick={practice}>{busy === 'p' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}{selected.length ? '批次練習' : '練習前 10 題'}</Button>
        <Button variant="outline" className="h-12" disabled={!list.length || !!busy} onClick={similar}>{busy === 's' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}練習相似題</Button>
      </div>
      {list.length === 0 ? <EmptyState icon={BookMarked} title="這個分類沒有錯題" /> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map(w => {
            const qq = q.data.qmap[w.question_id]
            return (
              <li key={w.id} className={cn('lf-card flex gap-3 p-4', sel.includes(w.id) && 'border-primary')}>
                <Checkbox className="mt-1 h-6 w-6" checked={sel.includes(w.id)} onCheckedChange={v => setSel(s => (v ? [...s, w.id] : s.filter(x => x !== w.id)))} aria-label="選取" />
                <Link to="/wrongbook/$wqId" params={{ wqId: w.id }} className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><p className="font-medium">{w.subject}・第 {qq?.question_number ?? '?'} 題</p>{w.favorite && <Star className="h-4 w-4 fill-secondary text-secondary" />}
                    <span className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-xs ${MASTERY[w.mastery ?? 'insufficient'].cls}`}>{MASTERY[w.mastery ?? 'insufficient'].label}</span></div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{qq?.question_text ?? '（原卷題目）'}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{w.exam_title}・{fmtDate(w.exam_date)}・{(w.knowledge_tags ?? []).map(tagName).join('、') || '未標記觀念'}</p>
                  <p className="mt-1 text-xs">作答 {w.attempt_count ?? 0} 次・答錯 {w.wrong_count ?? 0} 次・獨立答對 {w.independent_correct_count ?? 0} 次{!isChild && w.next_review_date ? `・下次複習 ${fmtDate(w.next_review_date)}` : ''}</p>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

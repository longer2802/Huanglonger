import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { CalendarPlus, FileImage, Loader2, Play, Sparkles, Star } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { db } from '@/api/db'
import { generateSimilar } from '@/lib/ai-fns'
import { useChild } from '@/lib/child-context'
import { MASTERY, STATUS_LABEL } from '@/lib/constants'
import { fmtDate, taipeiDay } from '@/lib/dates'
import { tagName } from '@/lib/tags'
import { createSession, startPractice } from '@/lib/workflows'
import { useSignedUrl } from '@/hooks/useSignedUrl'
import QuestionView from '@/components/correct/QuestionView'
import Loading from '@/components/lf/Loading'

export const Route = createFileRoute('/_authed/wrongbook/$wqId')({ head: () => ({ meta: [{ title: '錯題｜訂正小森林' }] }), component: Page })

function Page() {
  const { wqId } = Route.useParams()
  const { isChild } = useChild()
  const nav = useNavigate()
  const qc = useQueryClient()
  const similarFn = useServerFn(generateSimilar)
  const [view, setView] = useState('original')
  const [showPage, setShowPage] = useState(false)
  const [busy, setBusy] = useState('')
  const d = useQuery({
    queryKey: ['wq', wqId],
    queryFn: async () => {
      const w = await db.WrongQuestions.get(wqId)
      const q = await db.Questions.get(w.question_id)
      const page = q.page_id ? await db.ExamPages.get(q.page_id) : null
      const attempts = await db.AnswerAttempts.filter({ wrong_question_id: wqId, status: 'submitted' }, '-answered_at', 100)
      return { w, q, page, attempts }
    },
  })
  const pageUrl = useSignedUrl(showPage ? d.data?.page?.file_uri : null)
  const [note, setNote] = useState(null)
  if (d.isPending) return <Loading />
  const { w, q, page, attempts } = d.data
  const upd = async patch => { await db.WrongQuestions.update(w.id, patch); qc.invalidateQueries({ queryKey: ['wq', wqId] }); qc.invalidateQueries({ queryKey: ['wrongbook'] }) }
  const redo = async () => { const s = await startPractice(w.child_id, [w], 'practice', `重新作答：${w.subject} 第 ${q.question_number ?? ''} 題`, page ? 'original' : 'clean'); nav({ to: '/correct/$sessionId', params: { sessionId: s.id } }) }
  const similar = async () => {
    setBusy('s')
    const r = await similarFn({ data: { questionIds: [q.id], perQuestion: 3 } })
    setBusy('')
    if (r?.error) return toast.error(r.error)
    if (!r.created.length) return toast.error('AI 產生的題目沒有通過答案驗算。')
    const qs = await db.Questions.filter({ id: { $in: r.created } }, 'created_date', 10)
    const s = await createSession({ child_id: w.child_id, kind: 'similar', mode: 'clean', title: `相似題：${tagName(w.knowledge_tags?.[0] ?? '') || w.subject}`, questions: qs })
    nav({ to: '/correct/$sessionId', params: { sessionId: s.id } })
  }
  const answer = q.verified_answer ?? q.teacher_answer
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="space-y-4">
        <div className="flex items-center gap-2"><h1 className="font-heading text-2xl font-bold">{w.subject}・第 {q.question_number ?? '?'} 題</h1>
          <button aria-label="收藏" className="lf-tap grid place-items-center" onClick={() => upd({ favorite: !w.favorite })}><Star className={`h-6 w-6 ${w.favorite ? 'fill-secondary text-secondary' : 'text-muted-foreground'}`} /></button></div>
        <p className="text-sm text-muted-foreground">{w.exam_title}・{fmtDate(w.exam_date)}・{w.grade}</p>
        <div className="lf-card p-4"><QuestionView q={q} page={page} mode={view} setMode={setView} canEditMasks={false} onMasks={() => {}} /></div>
        <div className="flex flex-wrap gap-2">
          <Button className="h-12" onClick={redo}><Play className="h-4 w-4" />重新作答</Button>
          {page && <Button variant="outline" className="h-12" onClick={() => setShowPage(true)}><FileImage className="h-4 w-4" />查看原始考卷</Button>}
          <Button variant="outline" className="h-12" disabled={!!busy} onClick={similar}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}練習相似題</Button>
          <Button variant="outline" className="h-12" onClick={() => upd({ in_review_list: !w.in_review_list, next_review_date: w.in_review_list ? w.next_review_date : taipeiDay() })}><CalendarPlus className="h-4 w-4" />{w.in_review_list ? '移出複習清單' : '加入複習清單'}</Button>
        </div>
      </section>
      <section className="space-y-4">
        <div className="lf-card space-y-2 p-5 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">掌握程度</span><span className={`rounded-full px-2 py-0.5 text-xs ${MASTERY[w.mastery ?? 'insufficient'].cls}`}>{MASTERY[w.mastery ?? 'insufficient'].label}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">知識觀念</span><span>{(w.knowledge_tags ?? []).map(tagName).join('、') || '—'}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">錯誤原因</span><span>{w.error_type ?? '尚待確認'}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">原始錯誤答案</span><span>{w.original_answer || '—'}</span></div>
          {!isChild && <div className="flex justify-between"><span className="text-muted-foreground">正確答案</span><span className="font-semibold">{answer || '尚未設定'}</span></div>}
          <div className="flex justify-between"><span className="text-muted-foreground">累計</span><span>作答 {w.attempt_count ?? 0}・答錯 {w.wrong_count ?? 0}・獨立答對 {w.independent_correct_count ?? 0}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">最近作答／下次複習</span><span>{fmtDate(w.last_answered_at) || '—'}／{fmtDate(w.next_review_date) || '—'}</span></div>
        </div>
        {!isChild && (q.explanation || q.hints?.[2]) && <div className="lf-card p-5"><p className="mb-1 font-medium">解題說明</p><p className="whitespace-pre-wrap text-sm">{q.hints?.[2] ?? q.explanation}</p></div>}
        {!isChild && (
          <div className="lf-card p-5"><p className="mb-2 font-medium">家長備註</p>
            <Textarea rows={3} value={note ?? w.parent_note ?? ''} onChange={e => setNote(e.target.value)} />
            <Button className="mt-2 h-11" disabled={note == null} onClick={async () => { await upd({ parent_note: note }); setNote(null); toast.success('已儲存') }}>儲存備註</Button>
          </div>
        )}
        <div className="lf-card p-5"><p className="mb-2 font-medium">歷史作答</p>
          {attempts.length === 0 ? <p className="text-sm text-muted-foreground">還沒有作答紀錄。</p> : (
            <ul className="divide-y text-sm">{attempts.map(a => <li key={a.id} className="flex items-center gap-3 py-2"><span className="w-24 text-muted-foreground">{fmtDate(a.answered_at)}</span><span className="flex-1 truncate">{a.answer_text || (a.strokes ? '（手寫）' : '—')}</span><span className="rounded-full bg-muted px-2 py-0.5 text-xs">{STATUS_LABEL[a.result]}</span></li>)}</ul>
          )}
        </div>
      </section>
      <Dialog open={showPage} onOpenChange={setShowPage}><DialogContent className="max-h-[92vh] max-w-4xl overflow-auto"><DialogHeader><DialogTitle>原始考卷</DialogTitle></DialogHeader>{pageUrl.data ? <img src={pageUrl.data} alt="原始考卷" className="w-full" /> : <Loading />}</DialogContent></Dialog>
    </div>
  )
}

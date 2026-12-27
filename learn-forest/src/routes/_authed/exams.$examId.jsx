import { useEffect, useRef, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { AlertTriangle, PencilLine, RefreshCw, SquareDashedMousePointer, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { db } from '@/api/db'
import { recognizePage, reanalyzeQuestion } from '@/lib/ai-fns'
import { deleteExamCascade, startExamCorrection } from '@/lib/workflows'
import { fmtDate } from '@/lib/dates'
import ExamCanvas from '@/components/exams/ExamCanvas'
import MarkLegend from '@/components/exams/MarkLegend'
import QuestionEditor from '@/components/exams/QuestionEditor'
import RecognitionProgress from '@/components/exams/RecognitionProgress'
import StartCorrection from '@/components/exams/StartCorrection'
import Loading from '@/components/lf/Loading'
import ParentOnly from '@/components/lf/ParentOnly'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_authed/exams/$examId')({
  validateSearch: s => ({ recognize: s.recognize ? Number(s.recognize) : undefined }),
  head: () => ({ meta: [{ title: '確認錯題｜訂正小森林' }] }),
  component: Page,
})

function Page() {
  const { examId } = Route.useParams()
  const search = Route.useSearch()
  const nav = useNavigate()
  const qc = useQueryClient()
  const mobile = useIsMobile()
  const recognize = useServerFn(recognizePage)
  const reanalyze = useServerFn(reanalyzeQuestion)
  const data = useQuery({
    queryKey: ['exam', examId],
    queryFn: async () => {
      const [exam, pages, questions] = await Promise.all([db.Exams.get(examId), db.ExamPages.filter({ exam_id: examId }, 'page_number', 20), db.Questions.filter({ exam_id: examId, source: { $ne: 'ai_similar' } }, 'created_date', 500)])
      return { exam, pages, questions }
    },
  })
  const [pageIdx, setPageIdx] = useState(0)
  const [selected, setSelected] = useState(null)
  const [tool, setTool] = useState(null)
  const [running, setRunning] = useState(null)
  const [reId, setReId] = useState(null)
  const started = useRef(false)
  const refresh = () => qc.invalidateQueries({ queryKey: ['exam', examId] })

  const runRecognition = async (force = false) => {
    const pages = data.data.pages.filter(p => p.ai_consent && (force || p.ai_status === 'none' || p.ai_status === 'failed'))
    for (const [i, p] of pages.entries()) {
      setRunning({ label: `第 ${p.page_number} 頁，共 ${data.data.pages.length} 頁`, done: false })
      const r = await recognize({ data: { pageId: p.id, force } })
      if (r?.error) toast.error(r.error)
      else if (r?.count != null) toast.success(`第 ${p.page_number} 頁找到 ${r.count} 題`)
      setRunning({ label: '', done: i === pages.length - 1 })
    }
    setRunning(null)
    refresh()
  }
  useEffect(() => {
    if (search.recognize && data.data && !started.current) { started.current = true; nav({ to: '.', search: {}, replace: true }); runRecognition() }
  }, [search.recognize, data.data]) // eslint-disable-line react-hooks/exhaustive-deps

  if (data.isPending) return <Loading />
  const { exam, pages, questions } = data.data
  const page = pages[pageIdx]
  const pageQs = questions.filter(q => q.page_id === page?.id)
  const sel = questions.find(q => q.id === selected)
  const counts = { total: questions.length, wrong: questions.filter(q => q.mark_state === 'wrong' || q.mark_state === 'corrected').length, review: questions.filter(q => q.mark_state === 'review' || q.mark_state === 'blank').length }

  const saveQ = async q => {
    const { id, created_date, updated_date, created_by_id, created_by, ...rest } = q // eslint-disable-line no-unused-vars
    await db.Questions.update(id, rest)
    await db.Exams.update(exam.id, { total_questions: counts.total, wrong_count: counts.wrong, pending_count: counts.review })
    toast.success('已儲存')
    refresh()
  }
  const onRect = async r => {
    if (tool === 'add') {
      const q = await db.Questions.create({ exam_id: exam.id, page_id: page.id, child_id: exam.child_id, source: 'manual', subject: exam.subject, grade: exam.grade, question_number: String(pageQs.length + 1), question_type: 'other', question_bbox: r, answer_bbox: null, masks: [], mark_state: 'wrong', is_wrong: true, requires_review: false, error_type: '尚待確認', knowledge_tags: [], options: [] })
      setTool(null); setSelected(q.id); toast.success('已新增錯題，請補上答案與觀念'); refresh()
    } else if (tool === 'mask' && sel) {
      await db.Questions.update(sel.id, { masks: [...(sel.masks ?? []), r] }); refresh()
    }
  }
  const onReanalyze = async () => {
    setReId(sel.id)
    const r = await reanalyze({ data: { questionId: sel.id } })
    setReId(null)
    if (r?.error) toast.error(r.error); else { toast.success('已重新分析'); refresh() }
  }
  const start = async mode => {
    try { const s = await startExamCorrection(exam, mode); nav({ to: '/correct/$sessionId', params: { sessionId: s.id } }) } catch (e) { toast.error(e.message) }
  }
  const editor = sel && (
    <QuestionEditor question={sel} subject={exam.subject} onSave={saveQ} reanalyzing={reId === sel.id} onReanalyze={onReanalyze}
      maskTool={tool === 'mask'} setMaskTool={v => setTool(v ? 'mask' : null)}
      onDelete={async () => { await db.Questions.delete(sel.id); setSelected(null); refresh() }} />
  )

  return (
    <ParentOnly>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="font-heading text-2xl font-bold">{exam.title}</h1><p className="text-sm text-muted-foreground">{exam.subject}・{exam.grade}・{exam.exam_type}・{fmtDate(exam.exam_date)}</p></div>
        <Button variant="ghost" className="h-12 text-destructive" onClick={async () => { if (confirm('刪除這份考卷與所有相關錯題、作答紀錄？')) { await deleteExamCascade(exam.id); nav({ to: '/exams' }) } }}><Trash2 className="h-4 w-4" />刪除考卷</Button>
      </div>

      {running && <div className="mb-4"><RecognitionProgress pageLabel={running.label} done={running.done} /></div>}
      {!running && pages.some(p => p.ai_status === 'failed') && (
        <div className="lf-card mb-4 border-orange-300 bg-orange-50 p-4 text-sm">
          <p className="flex items-center gap-2 font-medium"><AlertTriangle className="h-4 w-4 text-orange-600" />部分頁面 AI 辨識失敗（考卷圖片已保留）</p>
          {pages.filter(p => p.ai_status === 'failed').map(p => <p key={p.id} className="mt-1">第 {p.page_number} 頁：{p.ai_error}</p>)}
          <div className="mt-3 flex flex-wrap gap-2"><Button className="h-12" onClick={() => runRecognition(true)}><RefreshCw className="h-4 w-4" />重新辨識</Button><Button variant="outline" className="h-12" onClick={() => setTool('add')}><SquareDashedMousePointer className="h-4 w-4" />手動框選錯題</Button></div>
        </div>
      )}
      {!running && pages.every(p => !p.ai_consent) && exam.recognition_status !== 'confirmed' && (
        <div className="lf-card mb-4 p-4 text-sm">這份考卷沒有送交 AI。請用「框選新增錯題」在照片上圈出要訂正的題目。
          <Button variant="link" className="h-auto px-1" onClick={async () => { if (confirm('確認圖片已遮蔽個資，並同意送交 AI 辨識？（每頁算 1 次 AI 使用）')) { for (const p of pages) await db.ExamPages.update(p.id, { ai_consent: true }); await data.refetch(); runRecognition() } }}>改用 AI 辨識</Button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {pages.map((p, i) => <Button key={p.id} variant={i === pageIdx ? 'default' : 'outline'} className="h-11" onClick={() => { setPageIdx(i); setSelected(null) }}>第 {p.page_number} 頁</Button>)}
            <Button variant={tool === 'add' ? 'default' : 'outline'} className="ml-auto h-11" onClick={() => setTool(tool === 'add' ? null : 'add')}><SquareDashedMousePointer className="h-4 w-4" />{tool === 'add' ? '請在考卷上拖曳…' : '框選新增錯題'}</Button>
          </div>
          {tool === 'mask' && <p className="rounded-xl bg-secondary/40 px-3 py-2 text-sm">拖曳框住要遮蔽的答案或老師批改痕跡。原始考卷不會被修改。</p>}
          <MarkLegend />
          {page && <ExamCanvas page={page} questions={pageQs} selectedId={selected} onSelect={setSelected} tool={tool} onRect={onRect} showMasks />}
        </div>
        <aside className="space-y-4">
          <div className="lf-card p-5">
            <div className="grid grid-cols-3 text-center">
              <div><p className="text-2xl font-bold">{counts.total}</p><p className="text-xs text-muted-foreground">本次共幾題</p></div>
              <div><p className="text-2xl font-bold text-red-600">{counts.wrong}</p><p className="text-xs text-muted-foreground">需要訂正</p></div>
              <div><p className="text-2xl font-bold text-orange-500">{counts.review}</p><p className="text-xs text-muted-foreground">等待確認</p></div>
            </div>
            <StartCorrection disabled={!counts.wrong || !!running} pending={counts.review} onStart={start} />
          </div>
          {!mobile && (sel ? <div className="lf-card p-5">{editor}</div> : <div className="lf-card p-5 text-sm text-muted-foreground"><PencilLine className="mb-2 h-5 w-5 text-primary" />點選考卷上的題目框，可以修改題目、答案與觀念。</div>)}
          <QuestionList questions={pageQs} selected={selected} onSelect={setSelected} />
        </aside>
      </div>
      {mobile && <Sheet open={!!sel} onOpenChange={o => !o && setSelected(null)}><SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-3xl"><SheetHeader><SheetTitle className="sr-only">編輯題目</SheetTitle></SheetHeader>{editor}</SheetContent></Sheet>}
    </ParentOnly>
  )
}

function QuestionList({ questions, selected, onSelect }) {
  const dot = { wrong: 'bg-red-600', correct: 'bg-emerald-600', review: 'bg-orange-500', blank: 'bg-gray-500', corrected: 'bg-blue-600' }
  if (!questions.length) return null
  return (
    <div className="lf-card p-3">
      <p className="px-2 pb-2 text-sm font-medium">本頁題目</p>
      <ul className="max-h-80 overflow-y-auto">
        {questions.map(q => (
          <li key={q.id}><button onClick={() => onSelect(q.id)} className={cn('flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm hover:bg-muted', selected === q.id && 'bg-muted')}>
            <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', dot[q.mark_state] ?? 'bg-orange-500')} />
            <span className="w-8 font-semibold">{q.question_number ?? '?'}</span><span className="truncate">{q.question_text ?? '（未辨識文字）'}</span>
          </button></li>
        ))}
      </ul>
    </div>
  )
}

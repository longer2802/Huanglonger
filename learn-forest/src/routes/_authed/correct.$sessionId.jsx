import { useCallback, useEffect, useRef, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { ChevronLeft, ChevronRight, HandHelping, Loader2, ScanText, Send } from 'lucide-react'
import { toast } from 'sonner'
import confetti from 'canvas-confetti'
import { Button } from '@/components/ui/button'
import { db, core } from '@/api/db'
import { generateHints, recognizeHandwriting } from '@/lib/ai-fns'
import { useChild } from '@/lib/child-context'
import { isDone } from '@/lib/constants'
import { grade } from '@/lib/grading'
import { progressOf } from '@/lib/mastery'
import { parseJSON, submitAttempt } from '@/lib/workflows'
import { useSessionData } from '@/hooks/useSessionData'
import AnswerInput from '@/components/correct/AnswerInput'
import CorrectionHeader from '@/components/correct/CorrectionHeader'
import FeedbackPanel from '@/components/correct/FeedbackPanel'
import QuestionView from '@/components/correct/QuestionView'
import Loading from '@/components/lf/Loading'

export const Route = createFileRoute('/_authed/correct/$sessionId')({ head: () => ({ meta: [{ title: '訂正中｜訂正小森林' }] }), component: Page })

const draftKey = (s, q) => `lf.draft.${s}.${q}`

function Page() {
  const { sessionId } = Route.useParams()
  const { data, isPending } = useSessionData(sessionId)
  if (isPending) return <Loading />
  if (!data.questions.length) return <p className="py-10 text-center text-muted-foreground">這個訂正沒有題目。</p>
  return <Correction initial={data} />
}

function Correction({ initial }) {
  const nav = useNavigate()
  const qc = useQueryClient()
  const { isChild } = useChild()
  const hintsFn = useServerFn(generateHints)
  const hwFn = useServerFn(recognizeHandwriting)
  const [session, setSession] = useState(initial.session)
  const [questions, setQuestions] = useState(initial.questions)
  const statuses = parseJSON(session.statuses, {})
  const firstOpen = Math.max(0, questions.findIndex(q => !isDone(statuses[q.id])))
  const [idx, setIdx] = useState(firstOpen)
  const q = questions[idx]
  const [text, setText] = useState('')
  const [strokes, setStrokes] = useState([])
  const [fb, setFb] = useState({}) // { [qid]: { state, wrongs, hintLevel } }
  const [hints, setHints] = useState({})
  const [busy, setBusy] = useState('')
  const [view, setView] = useState(session.mode === 'original' ? 'original' : 'clean')
  const drafts = useRef(initial.drafts)
  const padRef = useRef(null)
  const dirty = useRef(false)
  const p = progressOf(session.question_ids, statuses, isDone)
  const cur = fb[q.id] ?? { state: null, wrongs: 0, hintLevel: 0 }

  // 載入草稿：先看本機，再看伺服器
  useEffect(() => {
    const local = parseJSON(localStorage.getItem(draftKey(session.id, q.id)), null)
    const server = drafts.current[q.id]
    setText(local?.text ?? server?.answer_text ?? '')
    setStrokes(local?.strokes ?? parseJSON(server?.strokes, []))
    dirty.current = false
  }, [q.id, session.id])

  const saveLocal = (t, s) => { dirty.current = true; localStorage.setItem(draftKey(session.id, q.id), JSON.stringify({ text: t, strokes: s })) }
  const setTextD = t => { setText(t); saveLocal(t, strokes) }
  const setStrokesD = s => { setStrokes(s); saveLocal(text, s) }

  const flushDraft = useCallback(async () => {
    if (!dirty.current) return
    dirty.current = false
    const body = { child_id: session.child_id, session_id: session.id, question_id: q.id, answer_text: text, strokes: JSON.stringify(strokes).slice(0, 200000), status: 'draft' }
    const d = drafts.current[q.id]
    drafts.current[q.id] = d ? await db.AnswerAttempts.update(d.id, body) : await db.AnswerAttempts.create(body)
  }, [q.id, session, text, strokes])

  // 每完成一題或離開頁面前儲存；學習時間只計算畫面可見時
  useEffect(() => {
    let last = Date.now(), acc = 0
    const tick = () => { if (document.visibilityState === 'visible') acc += (Date.now() - last) / 1000; last = Date.now() }
    const flushTime = () => { tick(); const add = Math.round(acc); acc = 0; if (add > 0) db.CorrectionSessions.update(session.id, { active_seconds: (session.active_seconds ?? 0) + add }).then(s => setSession(x => ({ ...x, active_seconds: s.active_seconds }))) }
    const vis = () => { tick(); if (document.visibilityState === 'hidden') { flushTime(); flushDraft() } }
    const t = setInterval(flushTime, 30000)
    document.addEventListener('visibilitychange', vis)
    window.addEventListener('pagehide', vis)
    return () => { clearInterval(t); flushTime(); document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', vis) }
  }, [session.id, flushDraft]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = async i => { await flushDraft(); setIdx(Math.max(0, Math.min(questions.length - 1, i))) }

  const loadHints = async () => {
    if (hints[q.id] || q.hints?.length >= 3) return hints[q.id] ?? q.hints
    setBusy('hints')
    const r = await hintsFn({ data: { questionId: q.id } })
    setBusy('')
    if (r?.error) { toast.message(r.error); return null }
    setHints(h => ({ ...h, [q.id]: r.hints }))
    return r.hints
  }
  const showHint = async () => {
    const level = cur.hintLevel + 1
    setFb(f => ({ ...f, [q.id]: { ...cur, hintLevel: level } }))
    if (level >= 1) await loadHints()
  }

  const record = async (result, gradedBy) => {
    const d = drafts.current[q.id]
    const r = await submitAttempt({ session, question: q, answerText: text, strokes: strokes.length ? JSON.stringify(strokes).slice(0, 200000) : '', result, hintsUsed: cur.hintLevel, gradedBy, draftId: d?.id })
    delete drafts.current[q.id]
    localStorage.removeItem(draftKey(session.id, q.id))
    dirty.current = false
    setSession(r.session)
    qc.invalidateQueries({ queryKey: ['home'] })
    return r
  }

  const finishIfDone = r => {
    if (r.progress.left === 0) {
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.7 }, colors: ['#34785D', '#F6C968', '#EF9565'] })
      setTimeout(() => nav({ to: '/correct/$sessionId/done', params: { sessionId: session.id } }), 1200)
    }
  }

  const submit = async () => {
    let answer = text.trim()
    if (!answer && padRef.current && !padRef.current.isEmpty() && !['choice', 'true_false'].includes(q.question_type)) {
      // 只有手寫時，交給家長批改；若要 AI 辨識需另外按「辨識手寫」
      setBusy('submit')
      const r = await record('pending_parent', 'program')
      setBusy(''); setFb(f => ({ ...f, [q.id]: { ...cur, state: 'pending' } })); finishIfDone(r)
      return
    }
    if (!answer) return toast.message('先寫下答案再送出喔')
    setBusy('submit')
    const g = grade(q, answer)
    if (g.verdict === 'unknown') {
      const r = await record('pending_parent', 'program')
      setFb(f => ({ ...f, [q.id]: { ...cur, state: 'pending' } })); setBusy(''); finishIfDone(r)
      return
    }
    if (g.verdict === 'correct') {
      const result = cur.hintLevel >= 3 ? 'viewed_solution' : cur.hintLevel > 0 || cur.wrongs > 0 ? 'correct_with_hint' : 'correct_independent'
      const r = await record(result, 'program')
      setFb(f => ({ ...f, [q.id]: { ...cur, state: 'correct' } })); setBusy('')
      confetti({ particleCount: 30, spread: 45, origin: { y: 0.8 }, colors: ['#34785D', '#F6C968'] })
      finishIfDone(r)
      return
    }
    await record('wrong', 'program')
    const wrongs = cur.wrongs + 1
    const hintLevel = Math.max(cur.hintLevel, Math.min(wrongs, 3))
    setFb(f => ({ ...f, [q.id]: { state: 'wrong', wrongs, hintLevel } })); setBusy('')
    await loadHints()
  }

  const parentGrade = async verdict => {
    setBusy('submit')
    if (verdict === 'correct') {
      const r = await record(cur.hintLevel >= 3 ? 'viewed_solution' : cur.hintLevel > 0 ? 'correct_with_hint' : 'correct_independent', 'parent')
      setFb(f => ({ ...f, [q.id]: { ...cur, state: 'correct' } })); finishIfDone(r)
    } else {
      await record('wrong', 'parent')
      setFb(f => ({ ...f, [q.id]: { ...cur, state: 'wrong', wrongs: cur.wrongs + 1, hintLevel: Math.max(cur.hintLevel, Math.min(cur.wrongs + 1, 3)) } }))
    }
    setBusy('')
  }
  const assisted = async () => { setBusy('submit'); const r = await record('parent_assisted', 'parent'); setFb(f => ({ ...f, [q.id]: { ...cur, state: 'correct' } })); setBusy(''); finishIfDone(r) }

  const readHandwriting = async () => {
    if (!padRef.current || padRef.current.isEmpty()) return toast.message('手寫板上還沒有內容')
    setBusy('hw')
    const blob = await padRef.current.toBlob()
    const { file_uri } = await core.UploadPrivateFile({ file: new File([blob], 'handwriting.png', { type: 'image/png' }) })
    const r = await hwFn({ data: { questionId: q.id, fileUri: file_uri } })
    setBusy('')
    if (r?.error) return toast.error(r.error)
    if (!r.text || r.confidence < 0.6) return toast.message('字跡不太確定，請用鍵盤輸入或交給家長批改。')
    setTextD(r.text); toast.success(`辨識結果：${r.text}（請確認後再送出）`)
  }

  const saveMasks = async masks => { await db.Questions.update(q.id, { masks }); setQuestions(qs => qs.map(x => (x.id === q.id ? { ...x, masks } : x))) }
  const done = isDone(statuses[q.id])

  return (
    <div className="space-y-4">
      <CorrectionHeader title={session.title} index={idx} total={questions.length} progress={p} statuses={statuses} ids={session.question_ids} onJump={go} />
      <div className="grid gap-5 md:grid-cols-2">
        <section className="lf-card p-4"><QuestionView q={q} page={initial.pages[q.page_id]} mode={view} setMode={setView} canEditMasks={!isChild} onMasks={saveMasks} /></section>
        <section className="space-y-4">
          <div className="lf-card space-y-4 p-4">
            {done && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">這一題已完成訂正，可以再練一次（不會重複計算進度）。</p>}
            <AnswerInput q={q} text={text} setText={setTextD} strokes={strokes} setStrokes={setStrokesD} padRef={padRef} disabled={busy === 'submit'} />
            <div className="flex flex-wrap gap-2">
              <Button className="h-14 flex-1 text-base" disabled={!!busy} onClick={submit}>{busy === 'submit' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}送出答案</Button>
              {!['choice', 'true_false'].includes(q.question_type) && <Button variant="outline" className="h-14" disabled={!!busy} onClick={readHandwriting}>{busy === 'hw' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanText className="h-4 w-4" />}辨識手寫</Button>}
            </div>
          </div>
          <div className="lf-card p-4">
            <FeedbackPanel q={q} state={cur.state} hintLevel={cur.hintLevel} hints={hints[q.id] ?? q.hints} loadingHints={busy === 'hints'} onShowHint={showHint} isChild={isChild} onParentGrade={parentGrade} />
            {!isChild && cur.state !== 'correct' && <Button variant="ghost" className="mt-2 h-12" onClick={assisted}><HandHelping className="h-4 w-4" />家長協助完成</Button>}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="h-12 flex-1" disabled={idx === 0} onClick={() => go(idx - 1)}><ChevronLeft className="h-4 w-4" />上一題</Button>
            {idx < questions.length - 1
              ? <Button variant="outline" className="h-12 flex-1" onClick={() => go(idx + 1)}>下一題<ChevronRight className="h-4 w-4" /></Button>
              : <Button variant="secondary" className="h-12 flex-1" onClick={async () => { await flushDraft(); nav({ to: '/correct/$sessionId/done', params: { sessionId: session.id } }) }}>查看成果</Button>}
          </div>
        </section>
      </div>
    </div>
  )
}

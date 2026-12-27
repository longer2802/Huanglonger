import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { BarChart3, FileText, Loader2, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { generateReport } from '@/lib/ai-fns'
import { useChild } from '@/lib/child-context'
import { MASTERY } from '@/lib/constants'
import { fmtDate } from '@/lib/dates'
import { tagName } from '@/lib/tags'
import { startPractice } from '@/lib/workflows'
import { useAnalysis } from '@/hooks/useAnalysis'
import BarBlock from '@/components/analysis/BarBlock'
import Stat from '@/components/analysis/Stat'
import EmptyState from '@/components/lf/EmptyState'
import Loading from '@/components/lf/Loading'
import PageHeader from '@/components/lf/PageHeader'
import ParentOnly from '@/components/lf/ParentOnly'

export const Route = createFileRoute('/_authed/analysis')({ head: () => ({ meta: [{ title: '學習分析｜訂正小森林' }] }), component: Page })

function Page() {
  const { child } = useChild()
  const nav = useNavigate()
  const qc = useQueryClient()
  const reportFn = useServerFn(generateReport)
  const [busy, setBusy] = useState(false)
  const { data, isPending } = useAnalysis(child.id)
  if (isPending) return <Loading />
  const drill = async tagId => {
    const wqs = data.wqs.filter(w => (w.knowledge_tags ?? []).includes(tagId)).sort((a, b) => (b.wrong_count ?? 0) - (a.wrong_count ?? 0)).slice(0, 10)
    try { const s = await startPractice(child.id, wqs, 'practice', `加強練習：${tagName(tagId)}`); nav({ to: '/correct/$sessionId', params: { sessionId: s.id } }) } catch (e) { toast.error(e.message) }
  }
  const makeReport = async () => {
    setBusy(true)
    const r = await reportFn({ data: { childId: child.id } })
    setBusy(false)
    if (r?.error) toast.error(r.error); else qc.invalidateQueries({ queryKey: ['analysis', child.id] })
  }
  if (!data.wqs.length) return <ParentOnly><PageHeader title="學習分析" /><EmptyState icon={BarChart3} title="尚需更多練習紀錄">確認第一份考卷的錯題後，這裡會開始累積分析。</EmptyState></ParentOnly>
  return (
    <ParentOnly>
      <PageHeader title="學習分析" subtitle={`${child.nickname}・統計來自實際作答紀錄`} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="錯題總數" value={data.wqs.length} hint={`已訂正 ${data.wqs.filter(w => w.corrected).length} 題`} />
        <Stat label="獨立答對率（30 天）" value={data.indepRate == null ? '—' : `${data.indepRate}%`} hint={`共 ${data.graded} 次作答`} />
        <Stat label="提示使用比例" value={data.hintRate == null ? '—' : `${data.hintRate}%`} />
        <Stat label="同題重複答錯" value={`${data.repeatSame.length} 題`} hint="同一道題答錯 2 次以上" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="lf-card p-5"><h2 className="mb-2 font-heading text-lg font-bold">各科錯題分布</h2><BarBlock data={data.bySubject} x="name" y="count" /></section>
        <section className="lf-card p-5"><h2 className="mb-2 font-heading text-lg font-bold">最近 30 天完成訂正</h2><BarBlock data={data.daily} x="day" y="count" /></section>
        <section className="lf-card p-5"><h2 className="mb-2 font-heading text-lg font-bold">最常犯錯的十大觀念</h2>{data.topTags.length ? <BarBlock data={data.topTags} x="name" y="count" layout="vertical" height={Math.max(160, data.topTags.length * 34)} /> : <p className="text-sm text-muted-foreground">尚未標記觀念。</p>}</section>
        <section className="lf-card p-5">
          <h2 className="font-heading text-lg font-bold">目前需要加強的觀念</h2>
          <p className="mb-3 text-xs text-muted-foreground">掌握程度依跨日期的作答紀錄判斷，一次答對不算完全掌握。</p>
          <ul className="space-y-2">{data.focus.map(k => (
            <li key={k.id} className="flex items-center gap-2">
              <span className={`w-28 shrink-0 rounded-full px-2 py-0.5 text-center text-xs ${MASTERY[k.mastery].cls}`}>{MASTERY[k.mastery].label}</span>
              <span className="flex-1 text-sm">{k.subject}・{tagName(k.tag_id)}</span>
              <Button size="sm" className="h-10" onClick={() => drill(k.tag_id)}><Zap className="h-4 w-4" />立即加強練習</Button>
            </li>
          ))}{!data.focus.length && <p className="text-sm text-muted-foreground">目前沒有待加強的觀念。</p>}</ul>
        </section>
        <section className="lf-card p-5">
          <h2 className="font-heading text-lg font-bold">同一道題目重複答錯</h2>
          <p className="mb-2 text-xs text-muted-foreground">同一題訂正時答錯 2 次以上（與下方「跨考卷」分開統計）</p>
          <ul className="divide-y text-sm">{data.repeatSame.slice(0, 8).map(w => <li key={w.id} className="flex justify-between py-2"><span>{w.subject}・{w.exam_title}</span><span className="font-semibold">{w.wrong_count} 次</span></li>)}{!data.repeatSame.length && <li className="py-2 text-muted-foreground">沒有</li>}</ul>
        </section>
        <section className="lf-card p-5">
          <h2 className="font-heading text-lg font-bold">不同考卷出現相同觀念的錯誤</h2>
          <p className="mb-2 text-xs text-muted-foreground">同一個觀念在 2 份以上考卷出錯</p>
          <ul className="divide-y text-sm">{data.crossExam.slice(0, 8).map(k => <li key={k.id} className="flex justify-between py-2"><span>{k.subject}・{tagName(k.tag_id)}</span><span className="font-semibold">{k.cross_exam_count} 份考卷・{k.wrong_question_count} 題</span></li>)}{!data.crossExam.length && <li className="py-2 text-muted-foreground">尚需更多考卷紀錄</li>}</ul>
        </section>
      </div>

      <section className="lf-card mt-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-heading text-lg font-bold">家長學習報告</h2>
          <Button variant="outline" className="h-12" disabled={busy} onClick={makeReport}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}產生新報告（使用 1 次 AI）</Button></div>
        {data.report ? (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-muted-foreground">{fmtDate(data.report.created_date)} 產生・數字由資料庫計算，AI 只負責撰寫文字</p>
            <p className="whitespace-pre-wrap leading-relaxed">{data.report.summary}</p>
            {data.report.suggestion_tag && <Button className="h-12" onClick={() => drill(data.report.suggestion_tag)}><Zap className="h-4 w-4" />立即加強練習：{tagName(data.report.suggestion_tag)}</Button>}
          </div>
        ) : <p className="mt-2 text-sm text-muted-foreground">還沒有報告。</p>}
      </section>
    </ParentOnly>
  )
}

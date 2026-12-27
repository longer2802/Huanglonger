import { useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { usePaper } from '@/hooks/usePaper'
import { useSignedUrl } from '@/hooks/useSignedUrl'
import { useQuery } from '@tanstack/react-query'
import { db } from '@/api/db'
import Loading from '@/components/lf/Loading'
import ParentOnly from '@/components/lf/ParentOnly'

export const Route = createFileRoute('/_authed/papers/$paperId_/print')({
  validateSearch: s => ({ part: s.part === 'answers' ? 'answers' : undefined }),
  head: () => ({ meta: [{ title: '列印考卷｜訂正小森林' }] }),
  component: Page,
})

function Crop({ q }) {
  const page = useQuery({ queryKey: ['pg', q.page_id], enabled: !!q.page_id, queryFn: () => db.ExamPages.get(q.page_id) })
  const url = useSignedUrl(page.data?.file_uri)
  const b = q.question_bbox
  if (!b || !url.data) return null
  const ratio = (b.w * (page.data.width ?? 1000)) / (b.h * (page.data.height ?? 1400))
  const pos = m => ({ left: `${((m.x - b.x) / b.w) * 100}%`, top: `${((m.y - b.y) / b.h) * 100}%`, width: `${(m.w / b.w) * 100}%`, height: `${(m.h / b.h) * 100}%` })
  return (
    <div className="relative my-2 w-full max-w-[16cm] overflow-hidden border" style={{ aspectRatio: ratio }}>
      <img src={url.data} alt="" className="absolute max-w-none" style={{ width: `${100 / b.w}%`, left: `${(-b.x / b.w) * 100}%`, top: `${(-b.y / b.h) * 100}%` }} />
      {(q.masks ?? []).map((m, i) => <div key={i} className="absolute bg-white" style={pos(m)} />)}
    </div>
  )
}

// A4 友善列印：使用瀏覽器列印或另存 PDF
function Page() {
  const { paperId } = Route.useParams()
  const { part } = Route.useSearch()
  const answers = part === 'answers'
  const { data, isPending } = usePaper(paperId)
  useEffect(() => { document.documentElement.classList.add('print-a4'); return () => document.documentElement.classList.remove('print-a4') }, [])
  if (isPending) return <Loading />
  const { paper, questions } = data
  return (
    <ParentOnly>
      <style>{'@page { size: A4; margin: 14mm; } @media print { header, nav { display: none !important; } main { padding: 0 !important; max-width: none !important; } .md\\:pl-24 { padding-left: 0 !important; } }'}</style>
      <div className="no-print mb-4 flex gap-2"><Button className="h-12" onClick={() => window.print()}><Printer className="h-4 w-4" />列印或另存 PDF</Button></div>
      <article className="mx-auto max-w-[19cm] bg-white p-6 text-black print:p-0">
        <h1 className="text-center text-2xl font-bold">{paper.title}{answers ? '｜答案詳解' : ''}</h1>
        {!answers && <p className="mt-2 text-right text-sm">日期：＿＿＿＿＿＿<span className="ml-6" />得分：＿＿＿＿</p>}
        <ol className="mt-6 space-y-6">
          {questions.map((q, i) => (
            <li key={q.id} className="break-inside-avoid">
              <p className="font-semibold">{i + 1}. {q.source === 'ai_similar' && <span className="text-xs font-normal">［AI 練習題］</span>}</p>
              {q.question_text ? <p className="whitespace-pre-wrap">{q.question_text}</p> : <Crop q={q} />}
              {q.options?.length > 0 && <ul className="ml-4 mt-1">{q.options.map((o, j) => <li key={j}>{q.question_type === 'choice' && !/^\s*[(（]?[A-E]/.test(o) ? `(${'ABCDE'[j]}) ` : ''}{o}</li>)}</ul>}
              {answers ? (
                <div className="mt-2 rounded border border-gray-300 p-2 text-sm"><p><b>答案：</b>{q.verified_answer ?? q.teacher_answer ?? '（尚未設定）'}</p>{(q.hints?.[2] ?? q.explanation) && <p className="mt-1 whitespace-pre-wrap"><b>詳解：</b>{q.hints?.[2] ?? q.explanation}</p>}</div>
              ) : <div className="mt-2 h-24 border-b border-dashed border-gray-400" />}
            </li>
          ))}
        </ol>
      </article>
    </ParentOnly>
  )
}

'use client'
import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, Info, Loader2, RefreshCw, TriangleAlert } from 'lucide-react'
import { TAG_LABEL, type NewsItem, type NewsTag } from '@/lib/news'
import { hm } from '@/lib/time'

type Res = { items: NewsItem[]; sources?: { name: string; ok: boolean; error?: string }[]; fetchedAt?: number; error?: string }
const FILTERS: [NewsTag | 'all', string][] = [
  ['all', '全部'],
  ['hov', '高乘載'],
  ['ramp', '匝道管制'],
  ['closure', '封閉施工'],
]
const TAG_CLS: Record<NewsTag, string> = {
  hov: 'bg-[#7C3AED]/12 text-[#6D28D9] dark:text-[#C4B5FD]',
  ramp: 'bg-warn/25 text-[#7a5b00] dark:text-warn',
  closure: 'bg-jam/12 text-jam',
}
const md = (t: number) => new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric' }).format(t)

export default function NewsList() {
  const [res, setRes] = useState<Res | null>(null)
  const [busy, setBusy] = useState(true)
  const [f, setF] = useState<NewsTag | 'all'>('all')
  const [n, setN] = useState(0)

  useEffect(() => {
    let alive = true
    fetch('/api/news')
      .then((r) => r.json())
      .then((j: Res) => alive && setRes(j))
      .catch(() => alive && setRes({ items: [], error: '網路連線失敗，請稍後再試' }))
      .finally(() => alive && setBusy(false))
    return () => {
      alive = false
    }
  }, [n])

  const list = useMemo(() => (res?.items ?? []).filter((x) => f === 'all' || x.tags.includes(f)), [res, f])
  const count = (t: NewsTag | 'all') => (res?.items ?? []).filter((x) => t === 'all' || x.tags.includes(t)).length
  const failed = res?.sources?.filter((s) => !s.ok) ?? []

  return (
    <>
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="消息分類">
        {FILTERS.map(([k, l]) => (
          <button key={k} type="button" className="chip" aria-pressed={f === k} onClick={() => setF(k)}>
            {l}
            {res && <span className="ml-1 opacity-70">{count(k)}</span>}
          </button>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between text-sm sub">
        <span>{res?.fetchedAt ? `${hm(res.fetchedAt)} 更新` : ''}</span>
        <button
          type="button"
          className="btn btn-ghost !min-h-9 !px-3 text-sm"
          onClick={() => {
            setBusy(true)
            setN(n + 1)
          }}
          disabled={busy}
        >
          <RefreshCw size={16} className={busy ? 'animate-spin' : ''} aria-hidden /> 重新整理
        </button>
      </div>
      {busy && !res && (
        <p className="mt-6 flex items-center justify-center gap-2 sub" role="status">
          <Loader2 className="animate-spin" aria-hidden /> 讀取官方公告中…
        </p>
      )}
      {res?.error && (
        <p className="card mt-3 flex items-start gap-2 p-4 font-semibold" role="alert">
          <TriangleAlert className="shrink-0 text-jam" aria-hidden /> {res.error}
        </p>
      )}
      {failed.length > 0 && !res?.error && (
        <p className="mt-2 rounded-xl bg-warn/20 px-3 py-2 text-sm" role="status">
          部分來源暫時無法取得：{failed.map((s) => s.name).join('、')}，下面只列出其他來源的消息。
        </p>
      )}
      {res && !res.error && !list.length && <p className="card mt-3 p-4 sub">目前沒有{f === 'all' ? '相關' : TAG_LABEL[f]}消息。</p>}
      <ul className="mt-2 space-y-2">
        {list.map((x) => (
          <li key={x.id} className="card p-3">
            <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
              {x.tags.map((t) => (
                <span key={t} className={`rounded px-1.5 py-0.5 font-bold ${TAG_CLS[t]}`}>
                  {TAG_LABEL[t]}
                </span>
              ))}
              <span className="sub">
                {x.source}・{md(x.at)} 發布{x.until ? `・到 ${md(x.until)}` : ''}
              </span>
            </div>
            <h2 className="mt-1.5 font-black leading-snug">{x.title}</h2>
            <p className="mt-1 text-[15px] leading-relaxed">{x.summary}</p>
            {x.url && (
              <a href={x.url} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-sm font-bold text-hwgreen underline">
                看官方公告 <ExternalLink size={14} aria-hidden />
              </a>
            )}
          </li>
        ))}
      </ul>
      <section className="card mt-4 p-4 text-sm" aria-labelledby="news-notes">
        <h2 id="news-notes" className="flex items-center gap-1 font-black">
          <Info size={17} aria-hidden /> 資料說明
        </h2>
        <ul className="mt-1 list-disc space-y-1 pl-5 sub">
          <li>來源：交通部高速公路局官網 RSS（最新消息、道路施工封閉）與交通部公路局消息（經 TDX）。每 10 分鐘更新一次。</li>
          <li>只節錄與高乘載、匝道、封閉有關的原文句子，沒有改寫；實際管制請以官方公告與現場告示為準。</li>
          <li>連假的高乘載與匝道管制，通常在連假前幾天才隨交通疏導新聞稿公布；還沒公布時這裡就不會出現。</li>
        </ul>
      </section>
    </>
  )
}

import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { Loader2, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { db } from '@/api/db'
import { generateSimilar } from '@/lib/ai-fns'
import { useChild } from '@/lib/child-context'
import { filterPool, planPaper } from '@/lib/paper'
import Filters from '@/components/wrongbook/Filters'
import PageHeader from '@/components/lf/PageHeader'
import ParentOnly from '@/components/lf/ParentOnly'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_authed/papers/new')({ head: () => ({ meta: [{ title: '考前一鍵出考卷｜訂正小森林' }] }), component: Page })

const SOURCES = [['mixed', '綜合模擬考', '40% 歷史錯題・30% 重複錯誤觀念・20% AI 類似題・10% 已掌握抽查'], ['history', '全部歷史錯題', ''], ['most_wrong', '最常答錯的題目', ''], ['unmastered', '尚未掌握的觀念', ''], ['ai', 'AI 相似題', '依最常錯的題目出新題（使用 AI 次數）']]
const DIFF = [['all', '不限'], ['basic', '基礎（答錯 1 次）'], ['challenge', '挑戰（反覆答錯）']]

function Page() {
  const { child } = useChild()
  const nav = useNavigate()
  const similarFn = useServerFn(generateSimilar)
  const [f, setF] = useState({ subject: null })
  const [count, setCount] = useState(10)
  const [source, setSource] = useState('mixed')
  const [difficulty, setDifficulty] = useState('all')
  const [allowAI, setAllowAI] = useState(true)
  const [busy, setBusy] = useState(false)
  const data = useQuery({ queryKey: ['paperPool', child.id], queryFn: async () => ({ wqs: await db.WrongQuestions.filter({ child_id: child.id }, '-created_date', 500), kp: await db.KnowledgeProgress.filter({ child_id: child.id }, 'created_date', 200) }) })
  const pool = data.data ? filterPool(data.data.wqs, { ...f, difficulty }) : []
  const build = async () => {
    setBusy(true)
    try {
      const plan = planPaper(pool, data.data.kp, { count, source, allowAI })
      let ids = []
      if (plan.picks.length) ids = (await Promise.all(plan.picks.map(w => db.Questions.get(w.question_id)))).map(q => q.id)
      let notice = plan.notice
      if (source === 'ai') ids = []
      if (plan.aiCount > 0) {
        const seeds = [...plan.picks].sort((a, b) => (b.wrong_count ?? 0) - (a.wrong_count ?? 0)).slice(0, Math.min(5, plan.aiCount))
        if (seeds.length) {
          const r = await similarFn({ data: { questionIds: seeds.map(s => s.question_id), perQuestion: Math.min(3, Math.ceil(plan.aiCount / seeds.length)) } })
          if (r?.error) notice += ` AI 類似題未產生：${r.error}`
          else { ids = [...ids, ...r.created.slice(0, plan.aiCount)]; if (r.created.length < plan.aiCount) notice += ` AI 類似題有 ${plan.aiCount - Math.min(plan.aiCount, r.created.length)} 題未通過驗算或未產生。` }
        }
      }
      if (!ids.length) { toast.error('沒有符合條件的題目。'); setBusy(false); return }
      const paper = await db.PracticePapers.create({ child_id: child.id, title: `${f.subject ?? '綜合'}考前複習（${ids.length} 題）`, settings: JSON.stringify({ ...f, count, source, difficulty, allowAI }), question_ids: ids, notice: notice.trim() })
      if (notice.trim()) toast.message(notice.trim())
      nav({ to: '/papers/$paperId', params: { paperId: paper.id } })
    } catch (e) { toast.error(e.message); setBusy(false) }
  }
  return (
    <ParentOnly>
      <PageHeader title="考前一鍵出考卷" subtitle={`符合條件的錯題：${pool.length} 題`} />
      <div className="lf-card space-y-5 p-5">
        <div><Label>範圍</Label><div className="mt-1"><Filters f={f} setF={setF} /></div></div>
        <div><Label>出題方式</Label>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">{SOURCES.map(([id, label, desc]) => <button key={id} type="button" onClick={() => setSource(id)} className={cn('rounded-2xl border p-3 text-left', source === id ? 'border-primary bg-primary/10' : 'bg-card')}><p className="font-medium">{label}</p>{desc && <p className="text-xs text-muted-foreground">{desc}</p>}</button>)}</div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="cnt">題目數量</Label><Input id="cnt" type="number" min={1} max={40} className="mt-1 h-12" value={count} onChange={e => setCount(Math.max(1, Math.min(40, Number(e.target.value) || 1)))} /></div>
          <div><Label>難度</Label><div className="mt-1 flex gap-2">{DIFF.map(([id, l]) => <Button key={id} type="button" variant={difficulty === id ? 'default' : 'outline'} className="h-12 flex-1 px-2 text-xs sm:text-sm" onClick={() => setDifficulty(id)}>{l}</Button>)}</div></div>
        </div>
        {source === 'mixed' && <label className="flex items-center gap-3 text-sm"><Checkbox className="h-5 w-5" checked={allowAI} onCheckedChange={v => setAllowAI(!!v)} />包含 AI 類似題（會使用 2 次 AI：出題與驗算）</label>}
        <Button className="h-14 w-full text-base" disabled={busy || data.isPending || (!pool.length)} onClick={build}>{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Wand2 className="h-5 w-5" />}產生考卷</Button>
      </div>
    </ParentOnly>
  )
}

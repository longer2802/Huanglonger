import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { db } from '@/api/db'
import { useChild } from '@/lib/child-context'
import { FOREST_STAGES, forestStage, nextForestStage } from '@/lib/constants'
import { fmtDate } from '@/lib/dates'
import ForestArt from '@/components/lf/ForestArt'
import Loading from '@/components/lf/Loading'

export const Route = createFileRoute('/_authed/forest')({ head: () => ({ meta: [{ title: '學習森林｜訂正小森林' }] }), component: Page })

function Page() {
  const { child } = useChild()
  const q = useQuery({ queryKey: ['forest', child.id], queryFn: async () => ({ count: await db.WrongQuestions.count({ child_id: child.id, corrected: true }), ach: await db.Achievements.filter({ child_id: child.id }, 'achieved_at', 20) }) })
  if (q.isPending) return <Loading />
  const { count, ach } = q.data
  const st = forestStage(count), next = nextForestStage(count)
  const prevAt = st?.at ?? 0
  return (
    <div className="mx-auto max-w-xl space-y-5 text-center">
      <h1 className="font-heading text-2xl font-bold">{child.nickname} 的學習森林</h1>
      <motion.div initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.6 }} className="lf-card p-6">
        <ForestArt stage={st?.stage} className="mx-auto w-full max-w-sm" />
        <p className="mt-2 text-xl font-bold">{st ? st.label : '準備種下第一顆種子'}</p>
        <p className="text-muted-foreground">已完成訂正 {count} 題</p>
        {next && <div className="mt-4"><Progress value={((count - prevAt) / (next.at - prevAt)) * 100} className="h-3" /><p className="mt-1 text-sm text-muted-foreground">再完成 {next.at - count} 題，就會長成「{next.label}」</p></div>}
      </motion.div>
      <ol className="lf-card divide-y p-2 text-left">
        {FOREST_STAGES.map(s => {
          const a = ach.find(x => x.stage === s.stage)
          return <li key={s.stage} className="flex items-center gap-3 p-3"><span className={`grid h-9 w-9 place-items-center rounded-full ${a ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>{a ? <Check className="h-5 w-5" /> : null}</span><span className="flex-1">{s.label}<span className="ml-2 text-xs text-muted-foreground">完成 {s.at} 題</span></span>{a && <span className="text-xs text-muted-foreground">{fmtDate(a.achieved_at)}</span>}</li>
        })}
      </ol>
    </div>
  )
}

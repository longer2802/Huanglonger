import { cn } from '@/lib/utils'
import { isDone } from '@/lib/constants'

const chip = s => (isDone(s) ? 'bg-emerald-600 text-white' : s === 'wrong' ? 'bg-orange-500 text-white' : s === 'pending_parent' ? 'bg-blue-600 text-white' : 'bg-muted text-foreground')

// 頂部固定進度：同一題重複作答不重複計算
export default function CorrectionHeader({ title, index, total, progress, statuses, ids, onJump }) {
  return (
    <div className="sticky top-16 z-20 -mx-4 border-b bg-background/95 px-4 pb-3 pt-2 backdrop-blur">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
        <p className="font-heading text-base font-bold">{title}</p>
        <p className="text-muted-foreground">第 {index + 1} 題，共 {total} 題・已完成 {progress.done} 題・剩餘 {progress.left} 題・完成率 <b className="text-foreground">{progress.pct}%</b></p>
      </div>
      <div className="mt-2 h-3 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={progress.pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out" style={{ width: `${progress.pct}%` }} />
      </div>
      <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
        {ids.map((id, i) => <button key={id} type="button" onClick={() => onJump(i)} aria-label={`跳到第 ${i + 1} 題`} className={cn('h-10 min-w-10 rounded-xl text-sm font-semibold', chip(statuses[id]), i === index && 'ring-2 ring-foreground ring-offset-2')}>{i + 1}</button>)}
      </div>
    </div>
  )
}

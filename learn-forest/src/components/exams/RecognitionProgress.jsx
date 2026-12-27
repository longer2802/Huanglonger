import { useEffect, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

const STEPS = ['正在讀取考卷', '正在辨識題目', '正在尋找錯題', '正在整理訂正內容', '等待家長確認']

// AI 是一次呼叫；前四步依時間推進，最後一步只在結果回來時才完成
export default function RecognitionProgress({ pageLabel, done }) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (done) { setStep(4); return }
    const t = setInterval(() => setStep(s => Math.min(s + 1, 3)), 4500)
    return () => clearInterval(t)
  }, [done])
  return (
    <div className="lf-card p-5">
      <p className="mb-3 font-heading text-lg font-bold">AI 分析中{pageLabel ? `（${pageLabel}）` : ''}</p>
      <ol className="space-y-2">
        {STEPS.map((s, i) => (
          <li key={s} className={cn('flex items-center gap-3', i > step && 'text-muted-foreground')}>
            <span className={cn('grid h-7 w-7 place-items-center rounded-full border', i < step || (done && i === 4) ? 'border-primary bg-primary text-primary-foreground' : i === step ? 'border-primary' : '')}>
              {i < step || (done && i === 4) ? <Check className="h-4 w-4" /> : i === step ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : i + 1}
            </span>{s}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">通常需要 20 到 60 秒，請不要關閉頁面。</p>
    </div>
  )
}

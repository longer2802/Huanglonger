import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import HandwritingPad from '@/components/correct/HandwritingPad'
import { cn } from '@/lib/utils'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
const GRID = { chinese: 'tianzi', math: 'lines', short: 'lines', english: 'lines', fill: 'none', other: 'none' }

// 依題型提供不同作答方式；手寫內容以向量筆跡保存
export default function AnswerInput({ q, text, setText, strokes, setStrokes, padRef, disabled }) {
  const t = q.question_type
  if (t === 'choice') {
    const opts = q.options?.length ? q.options : LETTERS.slice(0, 4)
    return (
      <div className="grid gap-2">
        {opts.map((o, i) => (
          <button key={i} type="button" disabled={disabled} onClick={() => setText(LETTERS[i])} className={cn('min-h-14 rounded-2xl border-2 px-4 text-left text-lg', text === LETTERS[i] ? 'border-primary bg-primary/10' : 'border-border bg-card')}>
            <span className="mr-3 font-bold">{LETTERS[i]}</span>{q.options?.length ? o.replace(/^\s*[(（]?[A-Ea-e1-5甲乙丙丁][)）.、]?\s*/, '') : ''}
          </button>
        ))}
      </div>
    )
  }
  if (t === 'true_false') {
    return (
      <div className="grid grid-cols-2 gap-3">
        {[['O', '正確 ○'], ['X', '錯誤 ✕']].map(([v, l]) => <button key={v} type="button" disabled={disabled} onClick={() => setText(v)} className={cn('h-20 rounded-2xl border-2 text-2xl font-bold', text === v ? 'border-primary bg-primary/10' : 'bg-card')}>{l}</button>)}
      </div>
    )
  }
  const label = { math: '計算草稿區', chinese: '田字格練習', english: '拼寫練習', short: '手寫作答' }[t] ?? '手寫作答'
  return (
    <div className="space-y-3">
      {t === 'short' ? <Textarea rows={3} className="text-lg" placeholder="用鍵盤輸入答案（也可以在下面手寫）" value={text} disabled={disabled} onChange={e => setText(e.target.value)} />
        : <Input className="h-14 text-xl" placeholder={t === 'math' ? '輸入答案，例如 3/4 或 12' : t === 'english' ? 'Type your answer' : '輸入答案（或在下面手寫）'} value={text} disabled={disabled} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={e => setText(e.target.value)} />}
      <p className="text-sm text-muted-foreground">{label}</p>
      <HandwritingPad ref={padRef} value={strokes} onChange={setStrokes} grid={t === 'chinese' && q.subject === '國語' && /注音|拼音/.test(q.question_text ?? '') ? 'zhuyin' : GRID[t] ?? 'none'} height={t === 'chinese' ? 540 : 520} />
    </div>
  )
}

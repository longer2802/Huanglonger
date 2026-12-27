import { CheckCircle2, Lightbulb, Loader2, UserCheck, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ENCOURAGE } from '@/lib/constants'

const GENERIC = ['先把題目再慢慢讀一次，圈出題目問的是什麼。', '把題目拆成小步驟，一步一步寫下來，再檢查每一步。']

// 三階段提示：第一次答錯給方向、第二次拆解步驟、第三次完整解答
export default function FeedbackPanel({ q, state, hintLevel, hints, loadingHints, onShowHint, isChild, onParentGrade }) {
  const tier = i => hints?.[i] ?? (i < 2 ? GENERIC[i] : q.explanation)
  return (
    <div className="space-y-3">
      {state === 'correct' && <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-lg font-medium text-emerald-800"><CheckCircle2 className="h-6 w-6" />{hintLevel ? ENCOURAGE.hint : ENCOURAGE.correct}</p>}
      {state === 'wrong' && <p className="flex items-center gap-2 rounded-2xl bg-orange-50 p-4 text-lg font-medium text-orange-800"><XCircle className="h-6 w-6" />{hintLevel >= 1 ? ENCOURAGE.wrong2 : ENCOURAGE.wrong1}</p>}
      {state === 'pending' && (
        <div className="rounded-2xl bg-blue-50 p-4 text-blue-900">
          <p className="flex items-center gap-2 font-medium"><UserCheck className="h-5 w-5" />已保存作答，等待家長批改。</p>
          {!isChild && <div className="mt-3 flex flex-wrap gap-2"><Button className="h-12 bg-emerald-600" onClick={() => onParentGrade('correct')}>家長批改：正確</Button><Button variant="outline" className="h-12" onClick={() => onParentGrade('wrong')}>家長批改：再試一次</Button></div>}
        </div>
      )}
      {hintLevel > 0 && (
        <div className="space-y-2">
          {[0, 1, 2].filter(i => i < hintLevel).map(i => (
            <div key={i} className="rounded-2xl border border-secondary bg-secondary/25 p-4">
              <p className="mb-1 text-sm font-bold">{['提示一：思考方向', '提示二：解題步驟', '完整詳解'][i]}</p>
              <p className="whitespace-pre-wrap">{tier(i) ?? '目前沒有詳解，請家長協助說明。'}</p>
              {i === 2 && (q.verified_answer ?? q.teacher_answer) && <p className="mt-2 font-bold">正確答案：{q.verified_answer ?? q.teacher_answer}</p>}
            </div>
          ))}
        </div>
      )}
      {state !== 'correct' && hintLevel < 3 && (
        <Button variant="outline" className="h-12" disabled={loadingHints} onClick={onShowHint}>
          {loadingHints ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lightbulb className="h-4 w-4" />}{hintLevel === 0 ? '我需要提示' : hintLevel === 1 ? '下一個提示' : '查看詳解'}
        </Button>
      )}
    </div>
  )
}

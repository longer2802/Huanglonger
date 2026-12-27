import { useEffect, useState } from 'react'
import { EyeOff, Loader2, Save, Sparkles, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ERROR_TYPES, MARK_LABEL, QUESTION_TYPES } from '@/lib/constants'
import { tagsForSubject } from '@/lib/tags'
import { cn } from '@/lib/utils'

const MARK_BTN = { wrong: 'bg-red-600 text-white', correct: 'bg-emerald-600 text-white', review: 'bg-orange-500 text-white', blank: 'bg-gray-500 text-white', corrected: 'bg-blue-600 text-white' }

export default function QuestionEditor({ question, subject, onSave, onDelete, onReanalyze, reanalyzing, maskTool, setMaskTool }) {
  const [f, setF] = useState(question)
  useEffect(() => setF(question), [question])
  const set = k => v => setF(x => ({ ...x, [k]: v }))
  const tags = tagsForSubject(subject)
  const toggleTag = id => set('knowledge_tags')((f.knowledge_tags ?? []).includes(id) ? f.knowledge_tags.filter(t => t !== id) : [...(f.knowledge_tags ?? []), id].slice(0, 3))
  const save = patch => onSave({ ...f, ...patch, requires_review: (patch?.mark_state ?? f.mark_state) === 'review' })
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="font-heading text-lg font-bold">第 {f.question_number ?? '?'} 題</p>
        {f.confidence != null && f.source === 'ai' && <span className="text-xs text-muted-foreground">AI 把握度 {Math.round(f.confidence * 100)}%</span>}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {['wrong', 'correct', 'review', 'blank'].map(m => (
          <button key={m} type="button" onClick={() => save({ mark_state: m, is_wrong: m === 'wrong', is_blank: m === 'blank' })} className={cn('h-12 rounded-xl border text-sm font-medium', f.mark_state === m ? MARK_BTN[m] : 'bg-card')}>
            {m === 'wrong' ? '標記為答錯' : m === 'correct' ? (question.mark_state === 'wrong' ? '取消錯題' : '標記為答對') : MARK_LABEL[m]}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>題號</Label><Input className="mt-1 h-11" value={f.question_number ?? ''} onChange={e => set('question_number')(e.target.value)} /></div>
        <div><Label>題型</Label>
          <Select value={f.question_type ?? 'other'} onValueChange={set('question_type')}><SelectTrigger className="mt-1 h-11"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(QUESTION_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
      </div>
      <div><Label>題目內容</Label><Textarea className="mt-1" rows={3} value={f.question_text ?? ''} onChange={e => set('question_text')(e.target.value)} placeholder="AI 無法確認時為空白，請家長補上，或直接使用原卷訂正" /></div>
      {['choice', 'true_false'].includes(f.question_type) || f.options?.length ? (
        <div><Label>選項（一行一個）</Label><Textarea className="mt-1" rows={3} value={(f.options ?? []).join('\n')} onChange={e => set('options')(e.target.value.split('\n').filter(Boolean))} /></div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <div><Label>學生原本答案</Label><Input className="mt-1 h-11" value={f.student_answer ?? ''} onChange={e => set('student_answer')(e.target.value)} /></div>
        <div><Label>老師寫的答案</Label><Input className="mt-1 h-11" value={f.teacher_answer ?? ''} onChange={e => set('teacher_answer')(e.target.value)} /></div>
        <div><Label>AI 推算答案</Label><Input className="mt-1 h-11 bg-muted" value={f.ai_suggested_answer ?? ''} readOnly /></div>
      </div>
      <div>
        <Label>確認後的正確答案（用來自動批改）</Label>
        <Input className="mt-1 h-12 border-primary" value={f.verified_answer ?? ''} onChange={e => set('verified_answer')(e.target.value)} placeholder="空白時交由家長批改" />
        <div className="mt-1 flex gap-2">
          {f.teacher_answer && <Button type="button" size="sm" variant="outline" onClick={() => set('verified_answer')(f.teacher_answer)}>使用老師答案</Button>}
          {f.ai_suggested_answer && <Button type="button" size="sm" variant="outline" onClick={() => set('verified_answer')(f.ai_suggested_answer)}>使用 AI 答案（請先核對）</Button>}
        </div>
      </div>
      <div><Label>知識觀念</Label>
        <div className="mt-1 flex flex-wrap gap-1.5">{tags.map(t => <button type="button" key={t.tag_id} onClick={() => toggleTag(t.tag_id)} className={cn('rounded-full border px-3 py-1.5 text-sm', (f.knowledge_tags ?? []).includes(t.tag_id) ? 'border-primary bg-primary text-primary-foreground' : 'bg-card')}>{t.name}</button>)}</div>
      </div>
      <div><Label>錯誤原因（AI 推測，可修改）</Label>
        <Select value={f.error_type ?? '尚待確認'} onValueChange={set('error_type')}><SelectTrigger className="mt-1 h-11"><SelectValue /></SelectTrigger>
          <SelectContent>{ERROR_TYPES.map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>解題說明</Label><Textarea className="mt-1" rows={2} value={f.explanation ?? ''} onChange={e => set('explanation')(e.target.value)} /></div>
      <div className="rounded-2xl bg-muted/60 p-3">
        <div className="flex items-center justify-between"><p className="text-sm font-medium">原卷遮罩（蓋住原本答案與批改痕跡）</p>
          <Button type="button" size="sm" variant={maskTool ? 'default' : 'outline'} onClick={() => setMaskTool(!maskTool)}><EyeOff className="h-4 w-4" />{maskTool ? '框選中…' : '新增遮罩'}</Button></div>
        <div className="mt-2 flex flex-wrap gap-2">{(f.masks ?? []).map((m, i) => <span key={i} className="flex items-center gap-1 rounded-full bg-card px-2 py-1 text-xs">遮罩 {i + 1}<button type="button" aria-label="移除遮罩" onClick={() => save({ masks: f.masks.filter((_, j) => j !== i) })}><X className="h-3 w-3" /></button></span>)}{!(f.masks ?? []).length && <span className="text-xs text-muted-foreground">尚無遮罩</span>}</div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button className="h-12 flex-1" onClick={() => save()}><Save className="h-4 w-4" />儲存這一題</Button>
        <Button variant="outline" className="h-12" disabled={reanalyzing || !f.question_bbox} onClick={onReanalyze}>{reanalyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}重新分析此題</Button>
        <Button variant="ghost" className="h-12 text-destructive" onClick={onDelete}><Trash2 className="h-4 w-4" />刪除</Button>
      </div>
    </div>
  )
}

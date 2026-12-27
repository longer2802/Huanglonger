import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { GRADES, SUBJECTS } from '@/lib/constants'
import { KNOWLEDGE_TAGS } from '@/lib/tags'

const ALL = '__all'
const Pick = ({ value, onChange, items, placeholder }) => (
  <Select value={value ?? ALL} onValueChange={v => onChange(v === ALL ? null : v)}>
    <SelectTrigger className="h-11 min-w-28"><SelectValue placeholder={placeholder} /></SelectTrigger>
    <SelectContent><SelectItem value={ALL}>{placeholder}</SelectItem>{items.map(i => <SelectItem key={i.value ?? i} value={String(i.value ?? i)}>{i.label ?? i}</SelectItem>)}</SelectContent>
  </Select>
)

export default function Filters({ f, setF }) {
  const set = k => v => setF({ ...f, [k]: v })
  const tags = KNOWLEDGE_TAGS.filter(t => !f.subject || t.subject === f.subject)
  const units = [...new Set(tags.map(t => t.unit))]
  return (
    <div className="flex flex-wrap gap-2">
      <Pick value={f.subject} onChange={v => setF({ ...f, subject: v, tag: null, unit: null })} items={SUBJECTS} placeholder="全部科目" />
      <Pick value={f.grade} onChange={set('grade')} items={GRADES} placeholder="全部年級" />
      <Pick value={f.unit} onChange={set('unit')} items={units} placeholder="全部單元" />
      <Pick value={f.tag} onChange={set('tag')} items={tags.map(t => ({ value: t.tag_id, label: t.name }))} placeholder="全部觀念" />
      <Pick value={f.minWrong} onChange={set('minWrong')} items={[{ value: '1', label: '答錯 1 次以上' }, { value: '2', label: '答錯 2 次以上' }, { value: '3', label: '答錯 3 次以上' }]} placeholder="錯誤次數不限" />
      <Input type="date" className="h-11 w-40" aria-label="起始日期" value={f.from ?? ''} onChange={e => set('from')(e.target.value || null)} />
      <Input type="date" className="h-11 w-40" aria-label="結束日期" value={f.to ?? ''} onChange={e => set('to')(e.target.value || null)} />
    </div>
  )
}

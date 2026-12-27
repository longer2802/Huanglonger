import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { EXAM_TYPES, GRADES, SUBJECTS } from '@/lib/constants'
import { useChild } from '@/lib/child-context'

const Pick = ({ label, value, onChange, items }) => (
  <div><Label>{label}</Label>
    <Select value={value} onValueChange={onChange}><SelectTrigger className="mt-1 h-12"><SelectValue /></SelectTrigger>
      <SelectContent>{items.map(i => <SelectItem key={i.value ?? i} value={i.value ?? i}>{i.label ?? i}</SelectItem>)}</SelectContent></Select>
  </div>
)

export default function ExamMetaForm({ meta, setMeta }) {
  const { children } = useChild()
  const set = k => v => setMeta({ ...meta, [k]: v })
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Pick label="孩子" value={meta.child_id} onChange={id => setMeta({ ...meta, child_id: id, grade: children.find(c => c.id === id)?.grade ?? meta.grade })} items={children.map(c => ({ value: c.id, label: c.nickname }))} />
      <Pick label="年級" value={meta.grade} onChange={set('grade')} items={GRADES} />
      <Pick label="科目" value={meta.subject} onChange={set('subject')} items={SUBJECTS} />
      <Pick label="考試類型" value={meta.exam_type} onChange={set('exam_type')} items={EXAM_TYPES} />
      <div><Label htmlFor="title">考試名稱</Label><Input id="title" className="mt-1 h-12" maxLength={60} placeholder="例如：第三單元評量" value={meta.title} onChange={e => set('title')(e.target.value)} /></div>
      <div><Label htmlFor="date">考試日期</Label><Input id="date" type="date" className="mt-1 h-12" value={meta.exam_date} onChange={e => set('exam_date')(e.target.value)} /></div>
    </div>
  )
}

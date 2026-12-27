import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { db } from '@/api/db'
import { AVATARS, GRADES } from '@/lib/constants'
import { useChild } from '@/lib/child-context'
import Avatar from '@/components/lf/Avatar'
import { cn } from '@/lib/utils'

export default function ChildForm({ initial, onDone }) {
  const { refreshChildren, selectChild } = useChild()
  const [f, setF] = useState({ nickname: initial?.nickname ?? '', grade: initial?.grade ?? '小三', avatar: initial?.avatar ?? 'leaf' })
  const [busy, setBusy] = useState(false)
  const save = async e => {
    e.preventDefault()
    if (!f.nickname.trim()) return toast.error('請輸入暱稱')
    setBusy(true)
    try {
      const rec = initial ? await db.Children.update(initial.id, { ...f, nickname: f.nickname.trim() }) : await db.Children.create({ ...f, nickname: f.nickname.trim() })
      await refreshChildren()
      if (!initial) selectChild(rec.id)
      toast.success('已儲存')
      onDone?.()
    } catch (err) { toast.error(err.message ?? '儲存失敗') } finally { setBusy(false) }
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <div><Label htmlFor="nick">暱稱（不需要真實姓名）</Label><Input id="nick" className="mt-1 h-12" maxLength={20} value={f.nickname} onChange={e => setF({ ...f, nickname: e.target.value })} /></div>
      <div>
        <Label>年級</Label>
        <div className="mt-1 grid grid-cols-5 gap-2">
          {GRADES.map(g => <button type="button" key={g} onClick={() => setF({ ...f, grade: g })} className={cn('h-12 rounded-xl border text-sm', f.grade === g ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card')}>{g}</button>)}
        </div>
      </div>
      <div>
        <Label>頭像</Label>
        <div className="mt-1 flex flex-wrap gap-2">
          {AVATARS.map(a => <button type="button" key={a} aria-label={a} onClick={() => setF({ ...f, avatar: a })} className={cn('rounded-full p-1', f.avatar === a ? 'ring-2 ring-primary' : '')}><Avatar name={a} size={48} /></button>)}
        </div>
      </div>
      <Button type="submit" className="h-12 w-full" disabled={busy}>{busy ? '儲存中…' : initial ? '儲存修改' : '新增孩子'}</Button>
    </form>
  )
}

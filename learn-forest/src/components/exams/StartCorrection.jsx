import { useState } from 'react'
import { FileImage, ListChecks, Loader2, PlayCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export default function StartCorrection({ disabled, pending, onStart }) {
  const [mode, setMode] = useState('original')
  const [busy, setBusy] = useState(false)
  const opts = [{ id: 'original', icon: FileImage, label: '原卷訂正', desc: '保留原始考卷，遮住原答案' }, { id: 'clean', icon: ListChecks, label: '錯題重新編排', desc: '整理成乾淨的電子考卷' }]
  return (
    <div className="mt-4 space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {opts.map(o => (
          <button key={o.id} type="button" onClick={() => setMode(o.id)} className={cn('rounded-2xl border p-3 text-left', mode === o.id ? 'border-primary bg-primary/10' : 'bg-card')}>
            <o.icon className="mb-1 h-5 w-5 text-primary" /><p className="text-sm font-medium">{o.label}</p><p className="text-xs text-muted-foreground">{o.desc}</p>
          </button>
        ))}
      </div>
      {pending > 0 && <p className="text-xs text-orange-600">還有 {pending} 題等待確認；只有標記為「答錯」的題目會進入訂正。</p>}
      <Button className="h-14 w-full text-base" disabled={disabled || busy} onClick={async () => { setBusy(true); await onStart(mode); setBusy(false) }}>
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <PlayCircle className="h-5 w-5" />}開始訂正
      </Button>
    </div>
  )
}

import { useState } from 'react'
import { EyeOff, Layout, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSignedUrl } from '@/hooks/useSignedUrl'
import RectDrawer from '@/components/lf/RectDrawer'
import { QUESTION_TYPES } from '@/lib/constants'

const PAD = 0.015
const expand = (b, pg) => {
  const x = Math.max(0, b.x - PAD), y = Math.max(0, b.y - PAD)
  return { x, y, w: Math.min(1 - x, b.w + PAD * 2), h: Math.min(1 - y, b.h + PAD * 2), ratio: ((b.w + PAD * 2) * (pg?.width ?? 1000)) / ((b.h + PAD * 2) * (pg?.height ?? 1400)) }
}

// 原卷訂正：只顯示題目範圍，原答案與老師批改痕跡用遮罩蓋住（不修改原始圖片）
function OriginalCrop({ q, page, canEditMasks, onMasks }) {
  const url = useSignedUrl(page?.file_uri)
  const [edit, setEdit] = useState(false)
  if (!q.question_bbox || !page) return null
  const c = expand(q.question_bbox, page)
  const rel = m => ({ left: `${((m.x - c.x) / c.w) * 100}%`, top: `${((m.y - c.y) / c.h) * 100}%`, width: `${(m.w / c.w) * 100}%`, height: `${(m.h / c.h) * 100}%` })
  const toPage = r => ({ x: c.x + r.x * c.w, y: c.y + r.y * c.h, w: r.w * c.w, h: r.h * c.h })
  return (
    <div className="space-y-2">
      <RectDrawer active={edit} onRect={r => onMasks([...(q.masks ?? []), toPage(r)])} className="bg-black/50">
        <div className="relative w-full overflow-hidden rounded-xl border bg-white" style={{ aspectRatio: c.ratio }}>
          {url.data && <img src={url.data} alt="原卷題目" draggable={false} className="absolute max-w-none" style={{ width: `${100 / c.w}%`, left: `${(-c.x / c.w) * 100}%`, top: `${(-c.y / c.h) * 100}%` }} />}
          {(q.masks ?? []).map((m, i) => (
            <div key={i} className="absolute rounded-sm bg-[#fdfdf8] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]" style={rel(m)}>
              {edit && <button type="button" aria-label="移除遮罩" onClick={() => onMasks(q.masks.filter((_, j) => j !== i))} className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-destructive text-white"><X className="h-4 w-4" /></button>}
            </div>
          ))}
        </div>
      </RectDrawer>
      {canEditMasks && <Button type="button" size="sm" variant={edit ? 'default' : 'outline'} onClick={() => setEdit(!edit)}><EyeOff className="h-4 w-4" />{edit ? '完成調整遮罩' : '調整遮罩位置'}</Button>}
    </div>
  )
}

export default function QuestionView({ q, page, mode, setMode, canEditMasks, onMasks }) {
  const hasCrop = !!(q.question_bbox && page)
  const showOriginal = mode === 'original' && hasCrop
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="rounded-full bg-muted px-2 py-0.5">{QUESTION_TYPES[q.question_type] ?? '題目'}</span>
        {q.source === 'ai_similar' && <span className="rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground">AI 練習題</span>}
        {hasCrop && <Button type="button" size="sm" variant="ghost" className="ml-auto" onClick={() => setMode(showOriginal ? 'clean' : 'original')}><Layout className="h-4 w-4" />{showOriginal ? '改成重新排版' : '看原卷'}</Button>}
      </div>
      {showOriginal ? <OriginalCrop q={q} page={page} canEditMasks={canEditMasks} onMasks={onMasks} /> : (
        <div className="rounded-2xl bg-card p-1">
          <p className="whitespace-pre-wrap text-xl leading-relaxed">{q.question_text || '（這一題沒有文字內容，請切換「看原卷」）'}</p>
          {q.options?.length > 0 && q.question_type !== 'choice' && <ul className="mt-2 space-y-1 text-lg">{q.options.map((o, i) => <li key={i}>{o}</li>)}</ul>}
        </div>
      )}
    </div>
  )
}

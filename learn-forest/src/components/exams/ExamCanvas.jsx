import { MARK_BOX } from '@/lib/constants'
import { useSignedUrl } from '@/hooks/useSignedUrl'
import RectDrawer from '@/components/lf/RectDrawer'
import Loading from '@/components/lf/Loading'
import { cn } from '@/lib/utils'

const pos = b => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` })

// 原始考卷圖片 + 半透明題目框；可直接點選題目或拖曳新框
export default function ExamCanvas({ page, questions, selectedId, onSelect, tool, onRect, showMasks }) {
  const url = useSignedUrl(page.file_uri)
  if (!url.data) return <Loading label="載入考卷圖片…" />
  return (
    <RectDrawer active={!!tool} onRect={onRect} className={tool === 'mask' ? 'bg-black/60' : 'border-2 border-dashed border-red-600 bg-red-500/20'}>
      <img src={url.data} alt="原始考卷" className="block w-full rounded-2xl" draggable={false} />
      {questions.filter(q => q.question_bbox).map(q => (
        <button key={q.id} type="button" onClick={() => !tool && onSelect(q.id)} aria-label={`第 ${q.question_number ?? ''} 題`}
          className={cn('absolute rounded-md border-2 text-left', MARK_BOX[q.mark_state] ?? MARK_BOX.review, selectedId === q.id && 'ring-4 ring-primary/60', tool && 'pointer-events-none')} style={pos(q.question_bbox)}>
          <span className="absolute -top-3 left-0 rounded bg-card px-1 text-[10px] font-bold shadow">{q.question_number ?? '?'}</span>
        </button>
      ))}
      {showMasks && questions.filter(q => q.id === selectedId).flatMap(q => q.masks ?? []).map((m, i) => <div key={i} className="pointer-events-none absolute bg-black/70" style={pos(m)} />)}
    </RectDrawer>
  )
}

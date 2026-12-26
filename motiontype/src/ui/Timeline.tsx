import { useRef } from 'react'
import { useEditor } from '../store/editor'
import { cx } from './kit'

/** 桌面版時間軸：每個圖層一條，可拖曳開始／結束時間；點空白處跳到該時間 */
export function Timeline() {
  const project = useEditor((s) => s.project)!
  const time = useEditor((s) => s.time)
  const selected = useEditor((s) => s.selected)
  const { set, select, beginGesture, gesture, commitGesture } = useEditor()
  const track = useRef<HTMLDivElement>(null)
  const D = project.duration
  const toMs = (clientX: number) => {
    const r = track.current!.getBoundingClientRect()
    return Math.max(0, Math.min(D, ((clientX - r.left) / r.width) * D))
  }
  const drag = (id: string, edge: 'start' | 'end' | 'move') => (e: React.PointerEvent) => {
    e.stopPropagation()
    const l = project.layers.find((x) => x.id === id)
    if (!l) return
    select(id)
    beginGesture()
    const t0 = toMs(e.clientX)
    const s0 = l.start
    const e0 = l.end || D
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const dt = toMs(ev.clientX) - t0
      gesture((p) => ({
        ...p,
        layers: p.layers.map((x) => {
          if (x.id !== id) return x
          let start = s0
          let end = e0
          if (edge === 'start') start = Math.max(0, Math.min(e0 - 200, s0 + dt))
          else if (edge === 'end') end = Math.max(s0 + 200, Math.min(D, e0 + dt))
          else {
            const len = e0 - s0
            start = Math.max(0, Math.min(D - len, s0 + dt))
            end = start + len
          }
          return { ...x, start: Math.round(start / 10) * 10, end: end >= D - 5 ? 0 : Math.round(end / 10) * 10 }
        }),
      }))
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      commitGesture()
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }
  const layers = [...project.layers].reverse()
  return (
    <div className="h-[168px] shrink-0 overflow-y-auto border-t border-line bg-white" aria-label="時間軸">
      <div className="flex">
        <div className="w-28 shrink-0 border-r border-line">
          <div className="h-6 border-b border-line px-2 text-[11px] leading-6 text-sub">圖層</div>
          {layers.map((l) => (
            <button key={l.id} type="button" onClick={() => select(l.id)} className={cx('block h-7 w-full truncate px-2 text-left text-[12px]', l.id === selected && 'bg-brand/10 font-semibold text-brand')}>
              {l.name}
            </button>
          ))}
          {project.subtitles && <div className="h-7 px-2 text-[12px] leading-7 text-sub">字幕</div>}
        </div>
        <div ref={track} className="relative min-w-0 flex-1" onPointerDown={(e) => set({ time: toMs(e.clientX), playing: false })}>
          <div className="flex h-6 border-b border-line text-[10px] text-sub">
            {Array.from({ length: Math.floor(D / 1000) + 1 }, (_, i) => (
              <span key={i} className="absolute top-1" style={{ left: `${((i * 1000) / D) * 100}%` }}>
                {i}s
              </span>
            ))}
          </div>
          {layers.map((l) => {
            const s = (l.start / D) * 100
            const e = ((l.end || D) / D) * 100
            return (
              <div key={l.id} className="relative h-7">
                <div onPointerDown={drag(l.id, 'move')} className={cx('absolute top-1 bottom-1 cursor-grab rounded-md', l.id === selected ? 'bg-brand' : 'bg-brand/35')} style={{ left: `${s}%`, width: `${e - s}%` }}>
                  <span onPointerDown={drag(l.id, 'start')} className="absolute top-0 bottom-0 left-0 w-2 cursor-ew-resize rounded-l-md bg-black/20" aria-hidden="true" />
                  <span onPointerDown={drag(l.id, 'end')} className="absolute top-0 right-0 bottom-0 w-2 cursor-ew-resize rounded-r-md bg-black/20" aria-hidden="true" />
                </div>
              </div>
            )
          })}
          {project.subtitles && (
            <div className="relative h-7">
              {project.subtitles.cues.map((c) => (
                <div key={c.id} title={c.text} className="absolute top-1 bottom-1 truncate rounded bg-amber-300/70 px-1 text-[10px] leading-5" style={{ left: `${(c.start / D) * 100}%`, width: `${((c.end - c.start) / D) * 100}%` }}>
                  {c.text}
                </div>
              ))}
            </div>
          )}
          <div className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-red-500" style={{ left: `${(Math.min(time, D) / D) * 100}%` }} />
        </div>
      </div>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Brush, Check, Eraser, Trash2, Undo2, X } from 'lucide-react'
import { PALETTE } from '../flags/model'
import { opaqueBounds } from '../flags/bgremove'

export interface Stroke {
  color: string
  width: number
  erase: boolean
  pts: [number, number][]
}

/** 畫一筆（平滑曲線；只有一點時畫圓點） */
export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke) {
  ctx.save()
  ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over'
  ctx.strokeStyle = ctx.fillStyle = s.erase ? '#000' : s.color
  ctx.lineWidth = s.width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const p = s.pts
  if (p.length === 1) {
    ctx.beginPath()
    ctx.arc(p[0][0], p[0][1], s.width / 2, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.beginPath()
    ctx.moveTo(p[0][0], p[0][1])
    for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2)
    ctx.lineTo(p[p.length - 1][0], p[p.length - 1][1])
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * 把畫好的內容裁成「正方形、置中」的透明 PNG，並算出它在旗面上的位置（x、y：0–1；size：相對旗面高度）。
 * 旗幟的圖片圖層是正方形，這樣放回去的位置和大小就和畫的時候一樣。
 */
export function placeDrawing(px: { data: Uint8ClampedArray; width: number; height: number }) {
  const b = opaqueBounds(px, 4)
  if (!b) return null
  const side = Math.max(b.w, b.h) + 4
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  return { sx: Math.round(cx - side / 2), sy: Math.round(cy - side / 2), side: Math.round(side), x: cx / px.width, y: cy / px.height, size: side / px.height }
}

const SIZES = [
  { w: 4, label: '細' },
  { w: 10, label: '中' },
  { w: 22, label: '粗' },
]
/** 畫布解析度：旗面的 3 倍 */
const SCALE = 3

/**
 * 手繪視窗：在旗面大小的畫布上畫（底下淡淡顯示目前的旗幟當參考），完成後變成一個圖片圖層。
 * 在裝置上處理，不上傳。
 */
export default function DrawSheet({ flagW, flagH, guide, onDone, onCancel }: { flagW: number; flagH: number; guide?: string; onDone: (file: File, place: { x: number; y: number; size: number }) => void; onCancel: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const cur = useRef<Stroke | null>(null)
  const [color, setColor] = useState('#FFFFFF')
  const [width, setWidth] = useState(10)
  const [erase, setErase] = useState(false)
  const [error, setError] = useState('')
  const W = flagW * SCALE
  const H = flagH * SCALE

  const redraw = (list: Stroke[]) => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, c.width, c.height)
    for (const s of list) drawStroke(ctx, s)
    if (cur.current) drawStroke(ctx, cur.current)
  }
  useEffect(() => redraw(strokes), [strokes])

  const pos = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]
  }
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const r = e.currentTarget.getBoundingClientRect()
    // 筆刷粗細以「螢幕上看到的大小」為準
    cur.current = { color, width: width * (W / r.width), erase, pts: [pos(e)] }
    setError('')
    redraw(strokes)
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!cur.current) return
    const evs = 'getCoalescedEvents' in e.nativeEvent ? e.nativeEvent.getCoalescedEvents() : []
    if (evs.length) {
      const r = e.currentTarget.getBoundingClientRect()
      for (const ev of evs) cur.current.pts.push([((ev.clientX - r.left) / r.width) * W, ((ev.clientY - r.top) / r.height) * H])
    } else cur.current.pts.push(pos(e))
    redraw(strokes)
  }
  const up = () => {
    const s = cur.current
    cur.current = null
    if (s) setStrokes((l) => [...l, s].slice(-300))
  }

  const finish = async () => {
    const c = ref.current
    if (!c) return
    const px = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
    const p = placeDrawing(px)
    if (!p) return setError('還沒有畫任何東西')
    const out = document.createElement('canvas')
    out.width = out.height = p.side
    out.getContext('2d')!.drawImage(c, -p.sx, -p.sy)
    const blob = await new Promise<Blob | null>((res) => out.toBlob(res, 'image/png'))
    if (!blob) return setError('無法產生圖片')
    onDone(new File([blob], 'drawing.png', { type: 'image/png' }), { x: p.x, y: p.y, size: p.size })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-label="手繪">
      <div className="card max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-b-none p-4 sm:rounded-b-2xl" style={{ paddingBottom: 'calc(var(--safe-b, 0px) + 16px)' }}>
        <div className="flex items-center justify-between">
          <p className="font-bold text-ocean">手繪</p>
          <button className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5" onClick={() => (strokes.length && !confirm('畫的內容還沒加到旗子上，確定離開？') ? null : onCancel())} aria-label="取消">
            <X size={18} />
          </button>
        </div>

        <div className="relative mt-2 w-full overflow-hidden rounded-xl" style={{ aspectRatio: `${flagW} / ${flagH}`, background: 'repeating-conic-gradient(#e7e5df 0% 25%, #fff 0% 50%) 0 0 / 16px 16px' }}>
          {guide && <img src={guide} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full opacity-60" />}
          <canvas ref={ref} width={W} height={H} data-testid="draw-canvas" aria-label="畫布" className="absolute inset-0 h-full w-full cursor-crosshair" style={{ touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        </div>
        <p className="mt-1 text-[11px] text-muted">底下淡淡的是目前的旗子，只是參考，不會被改到。</p>
        {error && <p className="mt-1 text-sm text-red-700" role="alert">{error}</p>}

        <div className="mt-2 grid grid-cols-4 gap-2">
          <button aria-pressed={!erase} className={`btn !h-auto flex-col gap-0.5 !py-2 text-xs ${!erase ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setErase(false)}>
            <Brush size={18} /> 畫筆
          </button>
          <button aria-pressed={erase} className={`btn !h-auto flex-col gap-0.5 !py-2 text-xs ${erase ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setErase(true)}>
            <Eraser size={18} /> 橡皮擦
          </button>
          <button className="btn btn-ghost !h-auto flex-col gap-0.5 !py-2 text-xs disabled:opacity-40" disabled={!strokes.length} onClick={() => setStrokes((l) => l.slice(0, -1))}>
            <Undo2 size={18} /> 上一步
          </button>
          <button className="btn btn-ghost !h-auto flex-col gap-0.5 !py-2 text-xs text-red-700 disabled:opacity-40" disabled={!strokes.length} onClick={() => confirm('清除畫布上全部的筆畫？') && setStrokes([])} aria-label="清除畫布">
            <Trash2 size={18} /> 清除
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <span className="w-10 shrink-0 text-xs font-bold text-muted">粗細</span>
          <div className="seg flex-1">
            {SIZES.map((s) => (
              <button key={s.w} aria-pressed={width === s.w} onClick={() => setWidth(s.w)}>
                <span className="mr-1 inline-block rounded-full bg-current align-middle" style={{ width: Math.min(14, s.w), height: Math.min(14, s.w) }} />
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="畫筆顏色">
          {PALETTE.map((c) => (
            <button key={c} onClick={() => (setColor(c), setErase(false))} aria-label={`畫筆顏色 ${c}`} aria-pressed={color === c && !erase} className={`h-8 w-8 rounded-full border ${color === c && !erase ? 'ring-2 ring-sunset ring-offset-2' : 'border-black/10'}`} style={{ background: c }} />
          ))}
          <label className="relative h-8 w-8 overflow-hidden rounded-full border border-black/10" style={{ background: 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)' }} aria-label="自訂畫筆顏色">
            <input type="color" value={color} onChange={(e) => (setColor(e.target.value.toUpperCase()), setErase(false))} className="absolute inset-0 opacity-0" />
          </label>
        </div>

        <button className="btn btn-primary mt-4 w-full" onClick={() => void finish()} disabled={!strokes.length}>
          <Check size={18} /> 加到旗子上
        </button>
      </div>
    </div>
  )
}

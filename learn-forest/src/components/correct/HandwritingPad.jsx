import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Eraser, Maximize, Minimize, Redo2, Trash2, Undo2, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const W = 1200
const COLORS = { black: '#1f2a24', blue: '#1d4ed8', red: '#dc2626' }
const SIZES = [2, 4, 8]

function drawGrid(ctx, h, grid) {
  ctx.save()
  ctx.strokeStyle = '#c9d6cf'; ctx.lineWidth = 1.5
  if (grid === 'lines') for (let y = 80; y < h; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }
  if (grid === 'tianzi' || grid === 'zhuyin') {
    const cell = 150, cols = Math.floor(W / (cell + (grid === 'zhuyin' ? 50 : 0)))
    for (let r = 0; r * (cell + 30) + cell <= h; r++) for (let c = 0; c < cols; c++) {
      const x = 20 + c * (cell + (grid === 'zhuyin' ? 50 : 10)), y = 20 + r * (cell + 30)
      ctx.setLineDash([]); ctx.strokeRect(x, y, cell, cell)
      ctx.setLineDash([8, 8]); ctx.beginPath(); ctx.moveTo(x + cell / 2, y); ctx.lineTo(x + cell / 2, y + cell); ctx.moveTo(x, y + cell / 2); ctx.lineTo(x + cell, y + cell / 2); ctx.stroke()
      if (grid === 'zhuyin') { ctx.setLineDash([]); ctx.strokeRect(x + cell, y, 40, cell) }
    }
  }
  ctx.restore()
}

function drawStroke(ctx, s) {
  ctx.save()
  ctx.globalCompositeOperation = s.e ? 'destination-out' : 'source-over'
  ctx.strokeStyle = s.c; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  const p = s.p
  for (let i = 1; i < p.length; i++) {
    ctx.lineWidth = s.w * (s.e ? 4 : 0.6 + (p[i][2] ?? 0.5) * 0.8)
    ctx.beginPath(); ctx.moveTo(p[i - 1][0], p[i - 1][1]); ctx.lineTo(p[i][0], p[i][1]); ctx.stroke()
  }
  if (p.length === 1) { ctx.fillStyle = s.c; ctx.beginPath(); ctx.arc(p[0][0], p[0][1], s.w / 2, 0, Math.PI * 2); ctx.fill() }
  ctx.restore()
}

/** 向量筆跡手寫板：Pointer Events 支援 Apple Pencil、觸控筆、手指、滑鼠 */
const HandwritingPad = forwardRef(function HandwritingPad({ value, onChange, height = 600, grid = 'none', className }, ref) {
  const canvas = useRef(null), ink = useRef(null)
  const [strokes, setStrokes] = useState(value ?? [])
  const [redo, setRedo] = useState([])
  const [color, setColor] = useState('black')
  const [size, setSize] = useState(4)
  const [eraser, setEraser] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [full, setFull] = useState(false)
  const cur = useRef(null)
  useEffect(() => { setStrokes(value ?? []); setRedo([]) }, [value])

  const paint = useCallback(list => {
    const c = canvas.current, k = ink.current
    if (!c || !k) return
    const ctx = c.getContext('2d'), kc = k.getContext('2d')
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, height); drawGrid(ctx, height, grid)
    kc.clearRect(0, 0, W, height)
    for (const s of list) drawStroke(kc, s)
    ctx.drawImage(k, 0, 0)
  }, [height, grid])
  useEffect(() => { paint(strokes) }, [strokes, paint])

  const commit = list => { setStrokes(list); onChange?.(list) }
  const pt = e => {
    const r = canvas.current.getBoundingClientRect()
    return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * height), e.pointerType === 'pen' ? Math.round((e.pressure || 0.5) * 100) / 100 : 0.5]
  }
  const down = e => {
    if (e.pointerType === 'touch' && e.isPrimary === false) return
    e.preventDefault(); canvas.current.setPointerCapture(e.pointerId)
    cur.current = { c: COLORS[color], w: size, e: eraser || undefined, p: [pt(e)] }
  }
  const move = e => {
    if (!cur.current) return
    const evs = e.getCoalescedEvents?.() ?? [e]
    for (const ev of evs) cur.current.p.push(pt(ev))
    const kc = ink.current.getContext('2d')
    drawStroke(kc, { ...cur.current, p: cur.current.p.slice(-evs.length - 1) })
    const ctx = canvas.current.getContext('2d')
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, height); drawGrid(ctx, height, grid); ctx.drawImage(ink.current, 0, 0)
  }
  const up = () => {
    if (!cur.current) return
    const s = cur.current; cur.current = null
    // 減少點數以縮小儲存體積
    s.p = s.p.filter((p, i, a) => i === 0 || i === a.length - 1 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) >= 2)
    setRedo([]); commit([...strokes, s])
  }
  useImperativeHandle(ref, () => ({
    toBlob: () => new Promise(r => canvas.current.toBlob(r, 'image/png')),
    isEmpty: () => strokes.filter(s => !s.e).length === 0,
  }), [strokes])

  return (
    <div className={cn(full ? 'fixed inset-0 z-50 flex flex-col bg-background p-3' : 'space-y-2', className)}>
      <div className="flex flex-wrap items-center gap-1.5">
        {Object.entries(COLORS).map(([k, v]) => <button key={k} type="button" aria-label={{ black: '黑筆', blue: '藍筆', red: '紅筆' }[k]} onClick={() => { setColor(k); setEraser(false) }} className={cn('grid h-11 w-11 place-items-center rounded-full border-2', color === k && !eraser ? 'border-primary' : 'border-transparent')}><span className="h-6 w-6 rounded-full" style={{ background: v }} /></button>)}
        <Button type="button" size="icon" variant={eraser ? 'default' : 'outline'} className="h-11 w-11" aria-label="橡皮擦" onClick={() => setEraser(!eraser)}><Eraser className="h-5 w-5" /></Button>
        {SIZES.map(s => <button key={s} type="button" aria-label={`粗細 ${s}`} onClick={() => setSize(s)} className={cn('grid h-11 w-11 place-items-center rounded-full border', size === s && 'border-primary bg-primary/10')}><span className="rounded-full bg-foreground" style={{ width: s * 2 + 2, height: s * 2 + 2 }} /></button>)}
        <span className="mx-1 h-8 w-px bg-border" />
        <Button type="button" size="icon" variant="outline" className="h-11 w-11" aria-label="復原" disabled={!strokes.length} onClick={() => { setRedo([strokes.at(-1), ...redo]); commit(strokes.slice(0, -1)) }}><Undo2 className="h-5 w-5" /></Button>
        <Button type="button" size="icon" variant="outline" className="h-11 w-11" aria-label="重做" disabled={!redo.length} onClick={() => { commit([...strokes, redo[0]]); setRedo(redo.slice(1)) }}><Redo2 className="h-5 w-5" /></Button>
        <Button type="button" size="icon" variant="outline" className="h-11 w-11" aria-label="清除" onClick={() => { setRedo([]); commit([]) }}><Trash2 className="h-5 w-5" /></Button>
        <Button type="button" size="icon" variant="outline" className="h-11 w-11" aria-label="縮小" onClick={() => setZoom(z => Math.max(1, z - 0.5))}><ZoomOut className="h-5 w-5" /></Button>
        <Button type="button" size="icon" variant="outline" className="h-11 w-11" aria-label="放大" onClick={() => setZoom(z => Math.min(3, z + 0.5))}><ZoomIn className="h-5 w-5" /></Button>
        <Button type="button" size="icon" variant="outline" className="h-11 w-11" aria-label={full ? '離開全螢幕' : '全螢幕書寫'} onClick={() => setFull(!full)}>{full ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}</Button>
      </div>
      <div className={cn('overflow-auto rounded-2xl border bg-white', full && 'flex-1')}>
        <div style={{ width: `${zoom * 100}%` }}>
          <canvas ref={canvas} width={W} height={height} className="block w-full" style={{ touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
          <canvas ref={ink} width={W} height={height} className="hidden" />
        </div>
      </div>
    </div>
  )
})
export default HandwritingPad

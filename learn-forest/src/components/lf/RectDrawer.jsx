import { useRef, useState } from 'react'
import { normRect } from '@/lib/image'

// 在圖片上用手指或滑鼠拖曳矩形框，回傳 0–1 相對座標
export default function RectDrawer({ active, onRect, className = 'border-2 border-dashed border-primary bg-primary/20', children }) {
  const ref = useRef(null)
  const [start, setStart] = useState(null)
  const [cur, setCur] = useState(null)
  const pos = e => {
    const r = ref.current.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }
  }
  const down = e => { if (!active) return; e.preventDefault(); ref.current.setPointerCapture(e.pointerId); const p = pos(e); setStart(p); setCur(p) }
  const move = e => { if (start) setCur(pos(e)) }
  const up = () => {
    if (!start) return
    const r = normRect(start, cur)
    setStart(null); setCur(null)
    if (r.w > 0.01 && r.h > 0.01) onRect(r)
  }
  const r = start && cur ? normRect(start, cur) : null
  return (
    <div ref={ref} className="relative select-none" style={{ touchAction: active ? 'none' : 'auto', cursor: active ? 'crosshair' : 'default' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {children}
      {r && <div className={`pointer-events-none absolute ${className}`} style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }} />}
    </div>
  )
}

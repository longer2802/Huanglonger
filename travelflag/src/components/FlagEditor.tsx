import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import FlagImage from './FlagImage'
import { FONTS, FX, FY, VIEW, flagSize } from '../flags/render'
import type { FlagDesign, FlagLayer } from '../flags/model'

type Pt = { x: number; y: number }
type Patch = Pick<FlagLayer, 'x' | 'y' | 'size' | 'rotate'>

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** 角度正規化到 -180~180，接近 0／±90／180 時自動吸附（方便擺正） */
export function normAngle(a: number) {
  let r = ((((a + 180) % 360) + 360) % 360) - 180
  for (const s of [-180, -90, 0, 90, 180]) if (Math.abs(r - s) < 4) r = s
  return r === -180 ? 180 : r
}

/**
 * 手勢 → 圖層新位置（純函式，可測試）。座標單位：螢幕像素；fw、fh：旗面在螢幕上的寬高。
 * - 一指拖曳：移動
 * - 兩指：中點移動 + 距離比例縮放 + 角度差旋轉
 * - 拖曳右下角圓點：以圖層中心為準縮放與旋轉
 */
export function gesture(start: Patch, fw: number, fh: number, g: { kind: 'move'; from: Pt; to: Pt } | { kind: 'pinch'; from: [Pt, Pt]; to: [Pt, Pt] } | { kind: 'handle'; center: Pt; from: Pt; to: Pt }): Patch {
  const rot = start.rotate ?? 0
  if (g.kind === 'move') {
    return { ...start, x: clamp(start.x + (g.to.x - g.from.x) / fw, 0, 1), y: clamp(start.y + (g.to.y - g.from.y) / fh, 0, 1) }
  }
  if (g.kind === 'pinch') {
    const [a0, b0] = g.from
    const [a1, b1] = g.to
    const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1
    const d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y)
    const ang = (Math.atan2(b1.y - a1.y, b1.x - a1.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x)) * (180 / Math.PI)
    const mx = (a1.x + b1.x - a0.x - b0.x) / 2
    const my = (a1.y + b1.y - a0.y - b0.y) / 2
    return { x: clamp(start.x + mx / fw, 0, 1), y: clamp(start.y + my / fh, 0, 1), size: clamp(start.size * (d1 / d0), 0.05, 1.6), rotate: normAngle(rot + ang) }
  }
  const v0 = { x: g.from.x - g.center.x, y: g.from.y - g.center.y }
  const v1 = { x: g.to.x - g.center.x, y: g.to.y - g.center.y }
  const s = Math.hypot(v1.x, v1.y) / (Math.hypot(v0.x, v0.y) || 1)
  const ang = (Math.atan2(v1.y, v1.x) - Math.atan2(v0.y, v0.x)) * (180 / Math.PI)
  return { ...start, size: clamp(start.size * s, 0.05, 1.6), rotate: normAngle(rot + ang) }
}

let measureCtx: CanvasRenderingContext2D | null = null
/** 圖層外框大小（旗面座標單位）：圖示／圖片是正方形；文字依字寬估計 */
function boxOf(l: FlagLayer, h: number) {
  const size = l.size * h
  if (l.kind !== 'text') return { w: size, h: size }
  measureCtx ??= document.createElement('canvas').getContext('2d')
  let w = size * 0.6 * (l.text?.length ?? 1)
  if (measureCtx) {
    measureCtx.font = `${l.weight ?? 700} 100px ${FONTS[l.font ?? 'sans']}`
    w = (measureCtx.measureText(l.text || ' ').width / 100) * size
  }
  return { w: w + size * 0.2, h: size * 1.15 }
}

type Drag =
  | { kind: 'move'; lid: string; start: Patch; from: Pt; before: FlagDesign; moved: boolean }
  | { kind: 'handle'; lid: string; start: Patch; from: Pt; center: Pt; before: FlagDesign; moved: boolean }
  | { kind: 'pinch'; lid: string; start: Patch; from: [Pt, Pt]; ids: [number, number]; before: FlagDesign; moved: boolean }

/**
 * 直接在旗子上操作圖層：點選、拖曳、兩指縮放旋轉、右下角圓點縮放旋轉、右上角 × 刪除。
 * 手勢進行中只即時更新畫面（onLive），放開手指才記一次「復原」（onCommit）。
 */
export default function FlagEditor({ design, assets, sel, onSelect, onLive, onCommit, onDelete }: { design: FlagDesign; assets: Record<string, string>; sel: string | null; onSelect: (id: string | null) => void; onLive: (lid: string, p: Patch) => void; onCommit: (before: FlagDesign) => void; onDelete: (lid: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const pts = useRef(new Map<number, Pt>())
  const drag = useRef<Drag | null>(null)
  const raf = useRef(0)
  const pending = useRef<{ lid: string; p: Patch } | null>(null)
  const { w: fwU, h: fhU } = flagSize(design.shape)

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const live = (lid: string, p: Patch) => {
    pending.current = { lid, p }
    if (raf.current) return
    raf.current = requestAnimationFrame(() => {
      raf.current = 0
      const q = pending.current
      pending.current = null
      if (q) onLive(q.lid, q.p)
    })
  }
  const metrics = () => {
    const r = box.current!.getBoundingClientRect()
    const k = r.width / VIEW.w
    return { r, k, fw: fwU * k, fh: fhU * k, ox: r.left + FX * k, oy: r.top + FY * k }
  }
  const layerOf = (lid: string) => design.layers.find((l) => l.id === lid)
  const patchOf = (l: FlagLayer): Patch => ({ x: l.x, y: l.y, size: l.size, rotate: l.rotate ?? 0 })

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = { x: e.clientX, y: e.clientY }
    const t = e.target as HTMLElement
    if (t.closest('[data-delete]')) return // 交給按鈕的 onClick
    pts.current.set(e.pointerId, p)
    box.current?.setPointerCapture(e.pointerId)
    const lid = t.closest<HTMLElement>('[data-lid]')?.dataset.lid
    const handle = !!t.closest('[data-handle]')
    const cur = drag.current
    // 第二根手指：對目前選取的圖層做兩指縮放／旋轉
    if (pts.current.size === 2 && (cur?.lid || sel)) {
      const target = cur?.lid ?? sel!
      const l = layerOf(target)
      if (!l) return
      const ids = [...pts.current.keys()] as [number, number]
      drag.current = { kind: 'pinch', lid: target, start: patchOf(l), from: [pts.current.get(ids[0])!, pts.current.get(ids[1])!], ids, before: cur?.before ?? design, moved: cur?.moved ?? false }
      return
    }
    if (pts.current.size > 1) return
    if (!lid) {
      onSelect(null)
      drag.current = null
      return
    }
    const l = layerOf(lid)
    if (!l) return
    onSelect(lid)
    if (handle) {
      const m = metrics()
      drag.current = { kind: 'handle', lid, start: patchOf(l), from: p, center: { x: m.ox + l.x * m.fw, y: m.oy + l.y * m.fh }, before: design, moved: false }
    } else drag.current = { kind: 'move', lid, start: patchOf(l), from: p, before: design, moved: false }
  }
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pts.current.has(e.pointerId)) return
    const p = { x: e.clientX, y: e.clientY }
    pts.current.set(e.pointerId, p)
    const d = drag.current
    if (!d) return
    const { fw, fh } = metrics()
    let next: Patch
    if (d.kind === 'pinch') {
      const a = pts.current.get(d.ids[0])
      const b = pts.current.get(d.ids[1])
      if (!a || !b) return
      next = gesture(d.start, fw, fh, { kind: 'pinch', from: d.from, to: [a, b] })
    } else {
      if (!d.moved && Math.hypot(p.x - d.from.x, p.y - d.from.y) < 3) return // 只是點一下
      next = d.kind === 'move' ? gesture(d.start, fw, fh, { kind: 'move', from: d.from, to: p }) : gesture(d.start, fw, fh, { kind: 'handle', center: d.center, from: d.from, to: p })
    }
    d.moved = true
    live(d.lid, next)
  }
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    pts.current.delete(e.pointerId)
    const d = drag.current
    if (!d) return
    if (d.kind === 'pinch' && pts.current.size === 1) {
      // 放開一指：剩下的手指繼續拖曳
      const p = [...pts.current.values()][0]
      const l = layerOf(d.lid)
      if (l) drag.current = { kind: 'move', lid: d.lid, start: pending.current?.p ?? patchOf(l), from: p, before: d.before, moved: d.moved }
      return
    }
    if (pts.current.size === 0) {
      drag.current = null
      if (d.moved) {
        if (pending.current) {
          cancelAnimationFrame(raf.current)
          raf.current = 0
          onLive(pending.current.lid, pending.current.p)
          pending.current = null
        }
        onCommit(d.before)
      }
    }
  }

  const pct = (v: number, of: number) => `${(v / of) * 100}%`
  return (
    <div ref={box} className="relative mx-auto w-full max-w-md select-none" style={{ aspectRatio: `${VIEW.w} / ${VIEW.h}`, touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="flag-editor">
      <FlagImage design={design} assets={assets} className="pointer-events-none absolute inset-0 h-full w-full" alt="旗幟預覽" />
      {design.layers.map((l, i) => {
        const b = boxOf(l, fhU)
        const cx = FX + l.x * fwU
        const cy = FY + l.y * fhU
        const on = sel === l.id
        return (
          <div
            key={l.id}
            data-lid={l.id}
            role="button"
            aria-label={`圖層 ${i + 1}`}
            aria-pressed={on}
            className={`absolute cursor-move rounded-md ${on ? 'outline outline-2 outline-offset-2 outline-sunset' : ''}`}
            style={{ left: pct(cx, VIEW.w), top: pct(cy, VIEW.h), width: pct(Math.max(b.w, 22), VIEW.w), height: pct(Math.max(b.h, 22), VIEW.h), transform: `translate(-50%,-50%) rotate(${l.rotate ?? 0}deg)` }}
          >
            {on && (
              <>
                <button data-delete type="button" aria-label="刪除這個圖層" onClick={() => onDelete(l.id)} className="absolute -right-4 -top-4 grid h-8 w-8 place-items-center rounded-full bg-red-600 text-white shadow" style={{ transform: `rotate(${-(l.rotate ?? 0)}deg)` }}>
                  <X size={16} />
                </button>
                <span data-handle aria-label="拖曳縮放與旋轉" className="absolute -bottom-4 -right-4 h-8 w-8 cursor-nwse-resize rounded-full border-2 border-white bg-sunset shadow" />
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { ensureFonts } from '../engine/fonts'
import { renderFrame } from '../engine/render'
import type { Layer, LayerBounds, Project } from '../engine/types'
import { useEditor } from '../store/editor'
import { switchTemplate } from './panels/TemplatePanel'
import { ensureImages, ensureVideo, images, videoBg } from './assets'

type Mode = { kind: 'move' | 'scale' | 'rotate'; id: string; start: { x: number; y: number }; layer: Layer; cx: number; cy: number } | null

const SNAP_PX = 8

/**
 * 編輯畫布：用 renderFrame 預覽（低解析度），支援點選、拖曳、縮放、旋轉、雙指縮放旋轉、置中吸附。
 */
export function Stage({ className }: { className?: string }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const bounds = useRef(new Map<string, LayerBounds>())
  const [box, setBox] = useState({ w: 300, h: 500 })
  const guides = useRef<{ v: boolean; h: boolean }>({ v: false, h: false })
  const mode = useRef<Mode>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; angle: number; scale: number; rotation: number; id: string } | null>(null)
  const lastTap = useRef(0)
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null)
  const project = useEditor((s) => s.project)

  // 字型、圖片
  useEffect(() => {
    if (!project) return
    void ensureFonts(project)
    void ensureImages(project)
    void ensureVideo(project)
  }, [project])

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setBox({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  // 顯示尺寸（等比例塞進容器）
  const pw = project?.width ?? 1080
  const ph = project?.height ?? 1920
  const pad = 12
  const k = Math.max(0.05, Math.min((box.w - pad * 2) / pw, (box.h - pad * 2) / ph))
  const dispW = Math.max(40, Math.floor(pw * k))
  const dispH = Math.max(40, Math.floor(ph * k))

  // 繪製迴圈
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    // 預覽用低解析度：最長邊不超過 1400px
    const s = Math.min(dpr, 1400 / Math.max(dispW, dispH))
    c.width = Math.round(dispW * s)
    c.height = Math.round(dispH * s)
    const ctx = c.getContext('2d')!
    let raf = 0
    let prev = performance.now()
    let lastKey = ''
    let lastP: Project | null = null
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const st = useEditor.getState()
      const p = st.project
      if (!p) return
      let t = st.time
      const vid = p.background.type === 'video' && videoBg.el && videoBg.id === p.background.asset ? videoBg.el : null
      if (vid) {
        // 影片背景：時間跟著影片走（才能聽到原音對字幕）
        if (st.playing) {
          if (vid.paused) vid.play().catch(() => ((vid.muted = true), vid.play().catch(() => undefined)))
          t = vid.currentTime * 1000
          if (t >= p.duration - 30) {
            if (st.loopPreview) vid.currentTime = 0
            else useEditor.setState({ playing: false })
          }
          useEditor.setState({ time: t })
        } else {
          if (!vid.paused) vid.pause()
          if (Math.abs(vid.currentTime * 1000 - t) > 40) vid.currentTime = t / 1000
        }
      } else if (st.playing && !mode.current) {
        const dt = Math.min(100, now - prev)
        t += dt
        if (t > p.duration) {
          if (st.loopPreview) t = t % p.duration
          else {
            t = p.duration
            useEditor.setState({ playing: false })
          }
        }
        useEditor.setState({ time: t })
      }
      prev = now
      const key = `${t}|${st.selected}|${st.safeArea}|${c.width}|${vid ? vid.readyState : ''}`
      // 沒有任何變化就不重畫（省電）
      if (key === lastKey && p === lastP && !mode.current) return
      lastP = p
      lastKey = key
      const collect = new Map<string, LayerBounds>()
      const scale = c.width / p.width
      renderFrame(p, t, ctx, { scale, checker: true, safeArea: st.safeArea, collect, selected: st.selected, images, videoFrame: vid })
      bounds.current = collect
      // 置中吸附參考線
      if (guides.current.v || guides.current.h) {
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.strokeStyle = '#FF3EA5'
        ctx.lineWidth = Math.max(1, s)
        ctx.setLineDash([6 * s, 4 * s])
        if (guides.current.v) {
          ctx.beginPath()
          ctx.moveTo(c.width / 2, 0)
          ctx.lineTo(c.width / 2, c.height)
          ctx.stroke()
        }
        if (guides.current.h) {
          ctx.beginPath()
          ctx.moveTo(0, c.height / 2)
          ctx.lineTo(c.width, c.height / 2)
          ctx.stroke()
        }
        ctx.restore()
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [dispW, dispH])

  // ───── 互動 ─────
  const toProject = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect()
    const p = useEditor.getState().project!
    return { x: ((e.clientX - r.left) / r.width) * p.width, y: ((e.clientY - r.top) / r.height) * p.height, unit: p.width / r.width }
  }
  const local = (b: LayerBounds, x: number, y: number) => {
    const a = (-b.rotation * Math.PI) / 180
    const dx = x - b.cx
    const dy = y - b.cy
    return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) }
  }
  const hit = (x: number, y: number, unit: number) => {
    const st = useEditor.getState()
    const p = st.project!
    const sel = st.selected ? bounds.current.get(st.selected) : null
    const selLayer = p.layers.find((l) => l.id === st.selected)
    if (sel && selLayer && !selLayer.locked) {
      const q = local(sel, x, y)
      const r = 22 * unit
      if (Math.hypot(q.x, q.y - (-sel.h / 2 - 32 * unit)) < r) return { id: st.selected!, part: 'rotate' as const }
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ])
        if (Math.hypot(q.x - (sx * sel.w) / 2, q.y - (sy * sel.h) / 2) < r) return { id: st.selected!, part: 'scale' as const }
    }
    for (let i = p.layers.length - 1; i >= 0; i--) {
      const l = p.layers[i]
      const b = bounds.current.get(l.id)
      if (!b || !l.visible) continue
      const q = local(b, x, y)
      if (Math.abs(q.x) <= b.w / 2 && Math.abs(q.y) <= b.h / 2) return { id: l.id, part: 'move' as const }
    }
    return null
  }

  const onDown = (e: React.PointerEvent) => {
    const st = useEditor.getState()
    if (!st.project) return
    ;(e.target as Element).setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2 && st.selected) {
      // 雙指：縮放＋旋轉選取的圖層
      const [a, b] = [...pointers.current.values()]
      const l = st.project.layers.find((x) => x.id === st.selected)
      if (l && !l.locked) {
        mode.current = null
        st.beginGesture()
        pinch.current = { dist: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x), scale: l.scale, rotation: l.rotation, id: l.id }
      }
      return
    }
    const pt = toProject(e)
    const h = hit(pt.x, pt.y, pt.unit)
    if (!h) {
      st.select(null)
      // 空白處左右滑動：換模板（文字不變）
      swipe.current = { x: e.clientX, y: e.clientY, t: performance.now() }
      return
    }
    const now = performance.now()
    const layer = st.project.layers.find((l) => l.id === h.id)!
    if (now - lastTap.current < 320 && st.selected === h.id && layer.kind === 'text') {
      // 點兩下：編輯文字
      st.set({ editingText: true, panel: 'text', panelOpen: true })
    }
    lastTap.current = now
    st.select(h.id)
    if (layer.locked) return
    st.beginGesture()
    mode.current = { kind: h.part, id: h.id, start: pt, layer, cx: layer.x * st.project.width, cy: layer.y * st.project.height }
  }

  const onMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const st = useEditor.getState()
    const p = st.project
    if (!p) return
    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const pc = pinch.current
      const dist = Math.hypot(b.x - a.x, b.y - a.y)
      const ang = Math.atan2(b.y - a.y, b.x - a.x)
      const scale = Math.max(0.1, Math.min(6, (pc.scale * dist) / Math.max(1, pc.dist)))
      const rotation = pc.rotation + ((ang - pc.angle) * 180) / Math.PI
      st.gesture((pp) => ({ ...pp, layers: pp.layers.map((l) => (l.id === pc.id ? { ...l, scale, rotation: snapAngle(rotation) } : l)) }))
      return
    }
    const m = mode.current
    if (!m) return
    const pt = toProject(e)
    const l0 = m.layer
    let patch: Partial<Layer> = {}
    if (m.kind === 'move') {
      let x = (m.cx + pt.x - m.start.x) / p.width
      let y = (m.cy + pt.y - m.start.y) / p.height
      const snap = (SNAP_PX * pt.unit) / p.width
      const snapY = (SNAP_PX * pt.unit) / p.height
      guides.current = { v: Math.abs(x - 0.5) < snap, h: Math.abs(y - 0.5) < snapY }
      if (guides.current.v) x = 0.5
      if (guides.current.h) y = 0.5
      patch = { x: clamp(x, -0.2, 1.2), y: clamp(y, -0.2, 1.2) }
    } else if (m.kind === 'scale') {
      const d0 = Math.hypot(m.start.x - m.cx, m.start.y - m.cy)
      const d1 = Math.hypot(pt.x - m.cx, pt.y - m.cy)
      patch = { scale: clamp((l0.scale * d1) / Math.max(1, d0), 0.1, 6) }
    } else {
      const a0 = Math.atan2(m.start.y - m.cy, m.start.x - m.cx)
      const a1 = Math.atan2(pt.y - m.cy, pt.x - m.cx)
      patch = { rotation: snapAngle(l0.rotation + ((a1 - a0) * 180) / Math.PI) }
    }
    st.gesture((pp) => ({ ...pp, layers: pp.layers.map((l) => (l.id === m.id ? ({ ...l, ...patch } as Layer) : l)) }))
  }

  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    const sw = swipe.current
    swipe.current = null
    if (sw && e.type === 'pointerup') {
      const dx = e.clientX - sw.x
      const dy = e.clientY - sw.y
      if (Math.abs(dx) > 60 && Math.abs(dy) < 50 && performance.now() - sw.t < 700) {
        switchTemplate(dx < 0 ? 1 : -1)
      }
    }
    if (pinch.current && pointers.current.size < 2) {
      pinch.current = null
      useEditor.getState().commitGesture()
    }
    if (mode.current && pointers.current.size === 0) {
      mode.current = null
      guides.current = { v: false, h: false }
      useEditor.getState().commitGesture()
    }
  }

  // 鍵盤：方向鍵微調、Delete 刪除
  const onKey = (e: React.KeyboardEvent) => {
    const st = useEditor.getState()
    const id = st.selected
    const l = st.project?.layers.find((x) => x.id === id)
    if (!l || l.locked) return
    const step = e.shiftKey ? 0.02 : 0.004
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (moves[e.key]) {
      e.preventDefault()
      st.updateLayer(l.id, { x: l.x + moves[e.key][0], y: l.y + moves[e.key][1] }, 'nudge')
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      st.remove(l.id)
    }
  }

  return (
    <div ref={wrap} className={className ?? 'relative flex min-h-0 flex-1 items-center justify-center bg-stage'}>
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="作品預覽畫布：點選文字可拖曳，點兩下編輯文字"
        role="img"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
        style={{ width: dispW, height: dispH, touchAction: 'none' }}
        className="rounded-[3px] shadow-[0_8px_30px_rgba(0,0,0,0.35)] outline-none"
      />
    </div>
  )
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** 旋轉角度靠近 0／90／180 度時吸附 */
function snapAngle(a: number) {
  const n = ((a % 360) + 540) % 360 - 180
  for (const t of [-180, -90, 0, 90, 180]) if (Math.abs(n - t) < 3) return t
  return n
}

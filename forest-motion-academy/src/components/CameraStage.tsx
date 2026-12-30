import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { vision } from '../vision/VisionSession'
import { BONES, LM, type Pose } from '../vision/landmarks'
import { coverFit, toScreen, type Fit } from '../utils/coords'
import type { CameraView } from '../stores/settings'
import type { Target } from '../game-modes/airtap'
import type { Zone } from '../tracking/PlayerTracker'
import { PLAYER_COLORS } from './ui'

/** 遊戲畫面每次更新時寫入，舞台在下一個繪圖影格讀取（空中拍答案的氣球等） */
export const stageOverlay: Partial<Pick<Props, 'targets' | 'targetLabels' | 'highlight' | 'touching' | 'progress'>> = {}

export interface StageHandle {
  video: HTMLVideoElement | null
  size: () => { w: number; h: number }
}

interface Props {
  view: CameraView
  mirror: boolean
  zones?: Zone[] | null
  /** 每位玩家的空中答案 */
  targets?: (Target[] | null)[]
  targetLabels?: string[]
  highlight?: number | null
  /** 每位玩家目前碰到的答案（顯示停留進度） */
  touching?: (number | null)[]
  progress?: number[]
}

/**
 * 攝影機舞台：<video> 只做為辨識來源；畫面可選「虛擬角色」（預設，保護隱私）、「半透明骨架」或「即時鏡像」。
 * 骨架與角色依 object-fit: cover 的裁切換算座標，和實際畫面對齊。
 */
export const CameraStage = forwardRef<StageHandle, Props>(function CameraStage(p, ref) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const propsRef = useRef(p)
  useEffect(() => {
    propsRef.current = p
  })
  useImperativeHandle(ref, () => ({
    get video() {
      return videoRef.current
    },
    size: () => ({ w: wrapRef.current?.clientWidth ?? 1, h: wrapRef.current?.clientHeight ?? 1 }),
  }))

  useEffect(() => {
    let raf = 0
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw)
      vision.perf.render.tick(t)
      const c = canvasRef.current
      const w = wrapRef.current
      if (!c || !w) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const W = w.clientWidth
      const H = w.clientHeight
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr)
        c.height = Math.round(H * dpr)
      }
      const ctx = c.getContext('2d')!
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      const snap = vision.last
      const aspect = snap?.frame.aspect ?? 4 / 3
      const fit = coverFit(aspect * 1000, 1000, W, H)
      const P = { ...propsRef.current, ...stageOverlay }
      if (P.zones && P.zones.length > 1) drawZones(ctx, P.zones, fit, W, H)
      if (snap) {
        snap.players.forEach((pl, i) => {
          if (!pl.pose) return
          const color = PLAYER_COLORS[i]
          const alpha = pl.reliable ? 1 : 0.45
          if (P.view === 'avatar') drawAvatar(ctx, pl.pose, fit, color, alpha)
          else drawSkeleton(ctx, pl.pose, fit, color, P.view === 'mirror' ? 0.9 : 0.75 * alpha)
          if (pl.body?.valid) {
            for (const arm of [pl.body.screenLeft, pl.body.screenRight]) {
              if (arm.v < 0.5) continue
              const s = toScreen({ x: arm.hand.x / aspect, y: arm.hand.y }, fit)
              const g = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, 34)
              g.addColorStop(0, 'rgba(255,214,107,0.85)')
              g.addColorStop(1, 'rgba(255,214,107,0)')
              ctx.fillStyle = g
              ctx.beginPath()
              ctx.arc(s.x, s.y, 34, 0, Math.PI * 2)
              ctx.fill()
            }
          }
        })
      }
      P.targets?.forEach((ts, pi) => ts && drawTargets(ctx, ts, fit, P.targetLabels ?? [], PLAYER_COLORS[pi], P.touching?.[pi] ?? null, P.progress?.[pi] ?? 0, P.highlight ?? null, t))
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden">
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        aria-hidden
        className="absolute inset-0 h-full w-full object-cover"
        style={{ transform: p.mirror ? 'scaleX(-1)' : undefined, opacity: p.view === 'mirror' ? 1 : p.view === 'skeleton' ? 0.18 : 0 }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden />
    </div>
  )
})

function drawZones(ctx: CanvasRenderingContext2D, zones: Zone[], fit: Fit, _W: number, H: number) {
  zones.forEach((z, i) => {
    const a = toScreen({ x: z.x0, y: 0 }, fit)
    const b = toScreen({ x: z.x1, y: 1 }, fit)
    ctx.fillStyle = PLAYER_COLORS[i] + '14'
    ctx.fillRect(a.x, 0, b.x - a.x, H)
    if (i > 0) {
      ctx.setLineDash([10, 10])
      ctx.strokeStyle = 'rgba(25,62,50,0.35)'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(a.x, 0)
      ctx.lineTo(a.x, H)
      ctx.stroke()
      ctx.setLineDash([])
    }
  })
}

const pt = (pose: Pose, i: number, fit: Fit) => toScreen(pose[i], fit)

function drawSkeleton(ctx: CanvasRenderingContext2D, pose: Pose, fit: Fit, color: string, alpha: number) {
  ctx.globalAlpha = alpha
  ctx.strokeStyle = color
  ctx.lineWidth = 7
  ctx.lineCap = 'round'
  for (const [a, b] of BONES) {
    if (pose[a].v < 0.4 || pose[b].v < 0.4) continue
    const A = pt(pose, a, fit)
    const B = pt(pose, b, fit)
    ctx.beginPath()
    ctx.moveTo(A.x, A.y)
    ctx.lineTo(B.x, B.y)
    ctx.stroke()
  }
  ctx.fillStyle = '#FFF8E9'
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    if (pose[i].v < 0.4) continue
    const A = pt(pose, i, fit)
    ctx.beginPath()
    ctx.arc(A.x, A.y, 6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

/** 虛擬角色：以玩家代表色畫出圓潤的小熊造型，跟著關鍵點移動（不顯示真實影像） */
function drawAvatar(ctx: CanvasRenderingContext2D, pose: Pose, fit: Fit, color: string, alpha: number) {
  const ok = (i: number) => pose[i].v >= 0.4
  if (!ok(LM.leftShoulder) || !ok(LM.rightShoulder)) return
  ctx.globalAlpha = alpha
  const ls = pt(pose, LM.leftShoulder, fit)
  const rs = pt(pose, LM.rightShoulder, fit)
  const sw = Math.hypot(ls.x - rs.x, ls.y - rs.y)
  const limb = Math.max(10, sw * 0.28)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const line = (pts: { x: number; y: number }[], w: number, c: string) => {
    ctx.strokeStyle = c
    ctx.lineWidth = w
    ctx.beginPath()
    pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)))
    ctx.stroke()
  }
  // 腿
  for (const [h, k, a] of [
    [LM.leftHip, LM.leftKnee, LM.leftAnkle],
    [LM.rightHip, LM.rightKnee, LM.rightAnkle],
  ]) {
    if (ok(h) && ok(k)) line([pt(pose, h, fit), pt(pose, k, fit), ...(ok(a) ? [pt(pose, a, fit)] : [])], limb * 1.15, shade(color, -0.15))
  }
  // 身體
  const hipsOk = ok(LM.leftHip) && ok(LM.rightHip)
  const lh = hipsOk ? pt(pose, LM.leftHip, fit) : { x: ls.x, y: ls.y + sw * 1.4 }
  const rh = hipsOk ? pt(pose, LM.rightHip, fit) : { x: rs.x, y: rs.y + sw * 1.4 }
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(ls.x, ls.y)
  ctx.quadraticCurveTo((ls.x + rs.x) / 2, ls.y - sw * 0.12, rs.x, rs.y)
  ctx.quadraticCurveTo(rs.x + sw * 0.15, (rs.y + rh.y) / 2, rh.x, rh.y)
  ctx.quadraticCurveTo((lh.x + rh.x) / 2, rh.y + sw * 0.2, lh.x, lh.y)
  ctx.quadraticCurveTo(ls.x - sw * 0.15, (ls.y + lh.y) / 2, ls.x, ls.y)
  ctx.fill()
  // 肚子
  ctx.fillStyle = 'rgba(255,248,233,0.85)'
  ctx.beginPath()
  ctx.ellipse((ls.x + rs.x + lh.x + rh.x) / 4, (ls.y + rs.y + lh.y * 1.4 + rh.y * 1.4) / 4.8, sw * 0.28, sw * 0.38, 0, 0, Math.PI * 2)
  ctx.fill()
  // 手臂
  for (const [s, e, w] of [
    [LM.leftShoulder, LM.leftElbow, LM.leftWrist],
    [LM.rightShoulder, LM.rightElbow, LM.rightWrist],
  ]) {
    if (!ok(e)) continue
    const pts = [pt(pose, s, fit), pt(pose, e, fit), ...(ok(w) ? [pt(pose, w, fit)] : [])]
    line(pts, limb, shade(color, -0.08))
    const last = pts[pts.length - 1]
    ctx.fillStyle = '#FFF8E9'
    ctx.beginPath()
    ctx.arc(last.x, last.y, limb * 0.62, 0, Math.PI * 2)
    ctx.fill()
  }
  // 頭
  if (ok(LM.nose)) {
    const n = pt(pose, LM.nose, fit)
    const r = sw * 0.42
    const hy = n.y - r * 0.15
    ctx.fillStyle = color
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(n.x + side * r * 0.72, hy - r * 0.75, r * 0.32, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.beginPath()
    ctx.arc(n.x, hy, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#FFF8E9'
    ctx.beginPath()
    ctx.ellipse(n.x, hy + r * 0.3, r * 0.48, r * 0.34, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#193E32'
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(n.x + side * r * 0.36, hy - r * 0.12, r * 0.11, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.beginPath()
    ctx.ellipse(n.x, hy + r * 0.2, r * 0.13, r * 0.09, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

function drawTargets(ctx: CanvasRenderingContext2D, ts: Target[], fit: Fit, labels: string[], color: string, touching: number | null, progress: number, highlight: number | null, t: number) {
  const scale = fit.vh * fit.scale
  ts.forEach((tg, i) => {
    const bob = Math.sin(t / 500 + i) * 4
    const c = toScreen({ x: tg.x, y: tg.y }, fit)
    const r = tg.r * scale
    const y = c.y + bob
    const hl = highlight === i
    // 氣球
    ctx.fillStyle = hl ? '#82C86A' : ['#FF8667', '#83C9F4', '#FFD66B', '#B79AF0'][i % 4]
    ctx.beginPath()
    ctx.ellipse(c.x, y, r, r * 1.1, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.45)'
    ctx.beginPath()
    ctx.ellipse(c.x - r * 0.35, y - r * 0.4, r * 0.22, r * 0.3, -0.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(25,62,50,0.4)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(c.x, y + r * 1.1)
    ctx.quadraticCurveTo(c.x + 6, y + r * 1.5, c.x, y + r * 1.9)
    ctx.stroke()
    if (touching === i) {
      ctx.strokeStyle = color
      ctx.lineWidth = 8
      ctx.beginPath()
      ctx.arc(c.x, y, r + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress)
      ctx.stroke()
    }
    ctx.fillStyle = '#193E32'
    const label = labels[i] ?? ''
    ctx.font = `900 ${Math.max(16, Math.min(r * 0.62, (r * 1.7) / Math.max(1, label.length * 0.6)))}px system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, c.x, y)
  })
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16)
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + (k < 0 ? v * k : (255 - v) * k))))
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`
}

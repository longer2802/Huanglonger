import { useEffect, useMemo, useRef } from 'react'
import { ensureFonts } from '../engine/fonts'
import { renderFrame } from '../engine/render'
import type { Project } from '../engine/types'
import { newProject, type TemplateDef } from '../templates'

/**
 * 模板即時縮圖：所有縮圖共用一個 requestAnimationFrame，
 * 只有在畫面上看得到的縮圖才會動（IntersectionObserver）。
 */
interface Entry {
  canvas: HTMLCanvasElement
  project: Project
  visible: boolean
  t0: number
}
const entries = new Set<Entry>()
let raf = 0
let lastFrame = 0
function loop(now: number) {
  raf = requestAnimationFrame(loop)
  if (now - lastFrame < 1000 / 24) return // 縮圖 24fps 就夠，省電
  lastFrame = now
  for (const e of entries) {
    if (!e.visible) continue
    const ctx = e.canvas.getContext('2d')
    if (!ctx) continue
    const p = e.project
    const t = (now - e.t0) % (p.duration + 500)
    renderFrame(p, Math.min(t, p.duration), ctx, { scale: e.canvas.width / p.width, checker: true })
  }
}
const io =
  typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(
        (list) => {
          for (const it of list) for (const e of entries) if (e.canvas === it.target) e.visible = it.isIntersecting
        },
        { rootMargin: '80px' },
      )
    : null

export function useLiveCanvas(project: Project | null, width: number) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c || !project) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = Math.round(width * dpr)
    c.height = Math.round((width * dpr * project.height) / project.width)
    const e: Entry = { canvas: c, project, visible: !io, t0: performance.now() }
    entries.add(e)
    io?.observe(c)
    void ensureFonts(project)
    if (!raf) raf = requestAnimationFrame(loop)
    return () => {
      entries.delete(e)
      io?.unobserve(c)
      if (!entries.size) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    }
  }, [project, width])
  return ref
}

export function TemplateThumb({ def, text, size, width = 150, className }: { def: TemplateDef; text?: string; size?: string; width?: number; className?: string }) {
  const project = useMemo(() => newProject({ templateId: def.id, text: text || def.sample, size: size ?? def.size }), [def, text, size])
  const ref = useLiveCanvas(project, width)
  return <canvas ref={ref} className={className ?? 'block h-auto w-full'} style={{ aspectRatio: `${project.width}/${project.height}` }} aria-hidden="true" />
}

export function LiveProject({ project, width, className }: { project: Project; width: number; className?: string }) {
  const ref = useLiveCanvas(project, width)
  return <canvas ref={ref} className={className ?? 'block h-auto w-full'} style={{ aspectRatio: `${project.width}/${project.height}` }} aria-hidden="true" />
}

/** 存檔用縮圖（JPEG data URL，約 10–30KB） */
export async function makeThumb(p: Project): Promise<string | undefined> {
  if (typeof document === 'undefined') return
  await ensureFonts(p)
  const w = 240
  const c = document.createElement('canvas')
  c.width = w
  c.height = Math.round((w * p.height) / p.width)
  const ctx = c.getContext('2d')!
  renderFrame(p, Math.min(p.duration, Math.max(1200, p.duration * 0.6)), ctx, { scale: w / p.width, checker: true })
  return c.toDataURL('image/jpeg', 0.78)
}

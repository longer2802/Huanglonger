import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ensureFonts } from '../engine/fonts'
import { renderFrame } from '../engine/render'
import type { Project } from '../engine/types'
import { listWorks, loadProject } from '../store/storage'
import { ensureImages, images } from './assets'
import { go } from './router'

/**
 * 簡報播放：全螢幕播放 16:9 作品，按鍵盤方向鍵／空白鍵或點擊切換到下一件 16:9 作品。
 * 每一頁播放一次後停在最後一格（適合上台）。
 */
export default function Present({ id }: { id: string }) {
  const [deck, setDeck] = useState<Project[]>([])
  const [idx, setIdx] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const start = useRef(performance.now())
  useEffect(() => {
    void (async () => {
      const first = await loadProject(id)
      const metas = await listWorks()
      const others = await Promise.all(metas.filter((m) => m.id !== id && m.width > m.height).slice(0, 30).map((m) => loadProject(m.id)))
      const list = [first, ...others.sort((a, b) => (a!.createdAt ?? 0) - (b!.createdAt ?? 0))].filter(Boolean) as Project[]
      for (const p of list) {
        void ensureFonts(p)
        void ensureImages(p)
      }
      setDeck(list)
    })()
  }, [id])
  const next = useCallback((d: 1 | -1) => {
    setIdx((i) => Math.max(0, Math.min(deck.length - 1, i + d)))
    start.current = performance.now()
  }, [deck.length])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(e.key)) next(1)
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) next(-1)
      else if (e.key === 'Escape') go(`/editor/${id}`)
      else if (e.key.toLowerCase() === 'r') start.current = performance.now()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [next, id])
  useEffect(() => {
    document.documentElement.requestFullscreen?.().catch(() => undefined)
    return () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    }
  }, [])
  useEffect(() => {
    const p = deck[idx]
    const c = canvas.current
    if (!p || !c) return
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const W = window.innerWidth
      const H = window.innerHeight
      const k = Math.min(W / p.width, H / p.height)
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const cw = Math.round(p.width * k * dpr)
      if (c.width !== cw) {
        c.width = cw
        c.height = Math.round(p.height * k * dpr)
        c.style.width = `${p.width * k}px`
        c.style.height = `${p.height * k}px`
      }
      const t = performance.now() - start.current
      renderFrame(p, p.loop ? t % p.duration : Math.min(t, p.duration), c.getContext('2d')!, { scale: c.width / p.width, images })
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [deck, idx])
  return (
    <div className="app-h fixed inset-0 flex items-center justify-center bg-black" onClick={() => next(1)}>
      <canvas ref={canvas} aria-label="簡報畫面" />
      <div className="group absolute inset-x-0 bottom-0 flex items-center justify-between p-3 opacity-0 transition hover:opacity-100 focus-within:opacity-100" onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="結束簡報" onClick={() => go(`/editor/${id}`)} className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white">
          <X size={20} />
        </button>
        <div className="flex items-center gap-2 text-[13px] text-white/80">
          <button type="button" aria-label="上一頁" onClick={() => next(-1)} className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white">
            <ChevronLeft size={20} />
          </button>
          {idx + 1} / {deck.length || 1}
          <button type="button" aria-label="下一頁" onClick={() => next(1)} className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white">
            <ChevronRight size={20} />
          </button>
        </div>
      </div>
    </div>
  )
}

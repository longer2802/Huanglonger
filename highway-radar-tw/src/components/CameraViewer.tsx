'use client'
import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, Loader2, RefreshCw, VideoOff, X } from 'lucide-react'
import { DIR_LABEL, neighbor, type Camera } from '@/lib/cctv'

/**
 * 監視器即時影像（高公局 MJPEG 串流，由瀏覽器直接讀取）。
 * 關閉面板或 App 切到背景時移除影像，停止下載，避免浪費手機流量。
 */
export default function CameraViewer({ cam, all, onPick, onClose }: { cam: Camera; all: Camera[]; onPick: (c: Camera) => void; onClose: () => void }) {
  const [state, setState] = useState<'loading' | 'ok' | 'slow' | 'error'>('loading')
  const [nonce, setNonce] = useState(0)
  const [visible, setVisible] = useState(true)
  const prev = neighbor(all, cam, -1)
  const next = neighbor(all, cam, 1)

  useEffect(() => {
    const t = setTimeout(() => setState((s) => (s === 'loading' ? 'slow' : s)), 12000)
    return () => clearTimeout(t)
  }, [cam.id, nonce])
  useEffect(() => {
    const f = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [])

  const go = (c?: Camera) => {
    if (!c) return
    setState('loading')
    onPick(c)
  }
  const reload = () => {
    setState('loading')
    setNonce((n) => n + 1)
  }
  const src = `${cam.url}${cam.url.includes('?') ? '&' : '?'}t=${nonce}`
  const title = `${cam.road} ${DIR_LABEL[cam.dir] ?? cam.dir}`

  return (
    <section className="absolute inset-x-0 bottom-0 z-20 max-h-[85%] overflow-auto rounded-t-3xl bg-[var(--card)] pb-3 shadow-[0_-4px_20px_rgba(0,0,0,.25)]" aria-label={`${title} ${cam.mile} 監視器影像`}>
      <header className="flex items-start gap-2 px-4 pt-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-black">
            {title}・{cam.mile}
          </h2>
          <p className="truncate text-sm sub">{cam.section}</p>
        </div>
        <button type="button" className="btn btn-ghost w-11 !px-0" onClick={onClose} aria-label="關閉監視器影像">
          <X size={22} />
        </button>
      </header>
      <div className="relative mx-4 mt-2 aspect-[4/3] overflow-hidden rounded-2xl bg-black">
        {visible && state !== 'error' && (
          // MJPEG 串流只能用 <img> 播放；不傳送來源網址給高公局主機
          // eslint-disable-next-line @next/next/no-img-element
          <img key={`${cam.id}-${nonce}`} src={src} alt={`${title} ${cam.mile} 即時影像`} referrerPolicy="no-referrer" className="h-full w-full object-contain" onLoad={() => setState('ok')} onError={() => setState('error')} />
        )}
        {(state === 'loading' || state === 'slow') && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
            <Loader2 className="animate-spin" aria-hidden />
            <p className="text-sm font-semibold">{state === 'slow' ? '影像較慢，仍在連線…' : '連線監視器中…'}</p>
          </div>
        )}
        {state === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-white" role="alert">
            <VideoOff aria-hidden />
            <p className="font-bold">這支監視器目前沒有影像</p>
            <p className="text-sm text-white/80">可能正在維護或暫時斷線，可以試試前後的監視器。</p>
          </div>
        )}
        {state === 'ok' && <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-xs font-bold text-white">● 即時</span>}
      </div>
      <div className="mx-4 mt-3 grid grid-cols-4 gap-2">
        <button type="button" className="btn btn-ghost !px-1 text-[15px]" disabled={!prev} onClick={() => go(prev)} aria-label="同方向前一支監視器">
          <ChevronLeft size={20} aria-hidden /> 前一支
        </button>
        <button type="button" className="btn btn-ghost !px-1 text-[15px]" onClick={reload} aria-label="重新整理影像">
          <RefreshCw size={18} aria-hidden /> 重整
        </button>
        <a href={cam.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost !px-1 text-[15px]">
          <ExternalLink size={18} aria-hidden /> 新視窗
        </a>
        <button type="button" className="btn btn-ghost !px-1 text-[15px]" disabled={!next} onClick={() => go(next)} aria-label="同方向下一支監視器">
          下一支 <ChevronRight size={20} aria-hidden />
        </button>
      </div>
      <p className="mx-4 mt-2 text-xs sub">影像來源：交通部高速公路局（經 TDX 取得位置）。影像會持續下載，使用行動網路時請留意流量。</p>
    </section>
  )
}

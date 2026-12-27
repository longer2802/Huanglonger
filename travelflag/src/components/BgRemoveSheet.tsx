import { useEffect, useRef, useState } from 'react'
import { Eraser, Pointer, RotateCcw, Wand2, X } from 'lucide-react'
import { cutBackground, opaqueBounds, type Seed } from '../flags/bgremove'

/** 處理用的最長邊：夠清楚又不會讓手機卡住 */
const MAX_SIDE = 900
const CHECKER = 'repeating-conic-gradient(#e7e5df 0% 25%, #fff 0% 50%) 0 0 / 16px 16px'

async function loadImage(src: Blob | string): Promise<HTMLImageElement> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    if (typeof src !== 'string') setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

type Mode = { kind: 'none' } | { kind: 'edges' } | { kind: 'seeds'; seeds: Seed[] }

/**
 * 去背視窗：在裝置上處理，不上傳。
 * onDone(file)：套用後的透明 PNG（已裁掉多餘透明邊）；onDone(null)：使用原圖。
 */
export default function BgRemoveSheet({ src, onDone, onCancel, keepOriginalLabel = '不去背，直接使用' }: { src: Blob | string; onDone: (file: File | null) => void; onCancel: () => void; keepOriginalLabel?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const orig = useRef<ImageData | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<Mode>({ kind: 'none' })
  const [tapping, setTapping] = useState(false)
  const [tolerance, setTolerance] = useState(30)
  const [feather, setFeather] = useState(true)
  const [removedPct, setRemovedPct] = useState(0)

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const img = await loadImage(src)
        if (!alive) return
        const s = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
        const c = canvasRef.current!
        c.width = Math.max(1, Math.round(img.naturalWidth * s))
        c.height = Math.max(1, Math.round(img.naturalHeight * s))
        const ctx = c.getContext('2d', { willReadFrequently: true })!
        ctx.drawImage(img, 0, 0, c.width, c.height)
        orig.current = ctx.getImageData(0, 0, c.width, c.height)
        setReady(true)
        setMode({ kind: 'edges' }) // 一打開就先試自動去背，使用者再微調
      } catch {
        if (alive) setError('這張圖片無法讀取')
      }
    })()
    return () => {
      alive = false
    }
  }, [src])

  // 參數改變就從原圖重新計算（不會越修越糟）
  useEffect(() => {
    const c = canvasRef.current
    const o = orig.current
    if (!ready || !c || !o) return
    const img = new ImageData(new Uint8ClampedArray(o.data), o.width, o.height)
    const n = mode.kind === 'none' ? 0 : cutBackground(img, { seeds: mode.kind === 'edges' ? 'edges' : mode.seeds, tolerance, feather })
    c.getContext('2d')!.putImageData(img, 0, 0)
    setRemovedPct(Math.round((n / (o.width * o.height)) * 100))
  }, [ready, mode, tolerance, feather])

  const tap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!tapping) return
    const c = e.currentTarget
    const r = c.getBoundingClientRect()
    const seed: Seed = [((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height]
    setMode((m) => ({ kind: 'seeds', seeds: [...(m.kind === 'seeds' ? m.seeds : []), seed].slice(-12) }))
  }

  const applyCut = async () => {
    const c = canvasRef.current
    if (!c) return
    if (mode.kind === 'none') return onDone(null)
    const img = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
    const b = opaqueBounds(img)
    if (!b) return setError('整張圖都被去掉了，請把容許度調低')
    const out = document.createElement('canvas')
    out.width = b.w
    out.height = b.h
    out.getContext('2d')!.putImageData(img, -b.x, -b.y)
    const blob = await new Promise<Blob | null>((res) => out.toBlob(res, 'image/png'))
    if (!blob) return setError('無法產生圖片')
    onDone(new File([blob], 'cutout.png', { type: 'image/png' }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-label="圖片去背">
      <div className="card max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-b-none p-4 sm:rounded-b-2xl" style={{ paddingBottom: 'calc(var(--safe-b, 0px) + 16px)' }}>
        <div className="flex items-center justify-between">
          <p className="font-bold text-ocean">圖片去背</p>
          <button className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5" onClick={onCancel} aria-label="取消">
            <X size={18} />
          </button>
        </div>

        <div className="mt-2 grid place-items-center overflow-hidden rounded-xl" style={{ background: CHECKER }}>
          <canvas ref={canvasRef} onPointerDown={tap} data-testid="bg-canvas" className={`max-h-[42dvh] max-w-full ${tapping ? 'cursor-crosshair' : ''}`} style={{ touchAction: tapping ? 'none' : 'auto' }} />
        </div>
        {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}
        {!ready && !error && <p className="mt-2 text-sm text-muted">讀取圖片中…</p>}

        {ready && (
          <>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <button aria-pressed={mode.kind === 'edges'} className={`btn !h-auto flex-col gap-1 !py-2 text-xs ${mode.kind === 'edges' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => (setMode({ kind: 'edges' }), setTapping(false))}>
                <Wand2 size={18} /> 自動去背
              </button>
              <button aria-pressed={tapping} className={`btn !h-auto flex-col gap-1 !py-2 text-xs ${tapping ? 'btn-primary' : 'btn-ghost'}`} onClick={() => (setTapping(true), mode.kind !== 'seeds' && setMode({ kind: 'seeds', seeds: [] }))}>
                <Pointer size={18} /> 點選要去掉的顏色
              </button>
              <button className="btn btn-ghost !h-auto flex-col gap-1 !py-2 text-xs" onClick={() => (setMode({ kind: 'none' }), setTapping(false))}>
                <RotateCcw size={18} /> 還原
              </button>
            </div>
            <p className="mt-2 text-xs text-muted" aria-live="polite">
              {tapping
                ? mode.kind === 'seeds' && mode.seeds.length
                  ? `已點 ${mode.seeds.length} 處，去掉約 ${removedPct}%；可以繼續點其他背景顏色。`
                  : '在圖片上點一下要去掉的背景，可以點很多處。'
                : mode.kind === 'edges'
                  ? `已去掉和四邊相連的背景色，約 ${removedPct}%。主體被吃掉就把容許度調低；背景沒去乾淨就調高或改用點選。`
                  : '目前是原圖。'}
            </p>
            <label className="mt-2 flex items-center gap-3 text-xs font-bold text-muted">
              <span className="w-14 shrink-0">容許度</span>
              <input type="range" min={0} max={100} step={1} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} className="w-full accent-sunset" aria-label="容許度" />
              <span className="w-7 text-right">{tolerance}</span>
            </label>
            <label className="mt-2 flex items-center gap-2 text-xs font-bold text-muted">
              <input type="checkbox" checked={feather} onChange={(e) => setFeather(e.target.checked)} className="accent-sunset" /> 邊緣柔化（減少鋸齒與殘留色邊）
            </label>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">在你的手機上處理，不會上傳。適合純色或單純背景的插圖、貼圖、Logo；背景很雜的照片效果有限。</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button className="btn btn-ghost" onClick={() => onDone(null)}>
                {keepOriginalLabel}
              </button>
              <button className="btn btn-primary" onClick={() => void applyCut()} disabled={mode.kind === 'none' || (mode.kind === 'seeds' && !mode.seeds.length)}>
                <Eraser size={18} /> 套用去背
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

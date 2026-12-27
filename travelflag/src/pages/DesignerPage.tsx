import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ArrowLeft, Brush, BrushCleaning as ClearAll, Download, Eraser, ImagePlus, Redo2, Save, Star, Trash2, Type, Undo2, X } from 'lucide-react'
import FlagEditor from '../components/FlagEditor'
import FlagImage from '../components/FlagImage'
import BgRemoveSheet from '../components/BgRemoveSheet'
import DrawSheet from '../components/DrawSheet'
import { BGS, ICONS, PALETTE, POLES, SHAPES, defaultDesign, newFlag, rid, type Flag, type FlagDesign, type FlagLayer, type IconId } from '../flags/model'
import { ICON_NODES } from '../flags/icons'
import { flagPNG, flagSize, flagSVG } from '../flags/render'
import { ACCEPT, processImage } from '../flags/image'
import { assetMap, deleteFlag, getFlag, saveAsset, saveFlag, setDefaultFlag } from '../lib/repo'
import { downloadBlob } from '../share/card'
import { useApp } from '../store/app'
import { refreshData } from '../hooks/useData'

type Panel = 'shape' | 'bg' | 'icon' | 'text' | 'image' | 'draw' | 'pole'

export default function DesignerPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const notify = useApp((s) => s.notify)
  const [flag, setFlag] = useState<Flag | null>(null)
  const [hist, setHist] = useState<{ past: FlagDesign[]; future: FlagDesign[] }>({ past: [], future: [] })
  const [assets, setAssets] = useState<Record<string, string>>({})
  const [panel, setPanel] = useState<Panel>('shape')
  const [sel, setSel] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  /** 去背視窗：新上傳的檔案，或既有圖片圖層 */
  const [drawing, setDrawing] = useState(false)
  const [cut, setCut] = useState<{ file: File } | { layerId: string; dataUrl: string } | null>(null)

  useEffect(() => {
    void (async () => {
      setAssets(await assetMap())
      const f = id ? await getFlag(id) : undefined
      setFlag(f ?? newFlag('我的旗幟', defaultDesign()))
    })()
  }, [id])

  if (!flag) return <main className="page text-muted">載入中…</main>
  const d = flag.design
  const layer = d.layers.find((l) => l.id === sel)

  const apply = (next: FlagDesign) => {
    setHist((h) => ({ past: [...h.past.slice(-49), d], future: [] }))
    setFlag({ ...flag, design: next })
    setDirty(true)
  }
  const patch = (p: Partial<FlagDesign>) => apply({ ...d, ...p })
  const patchLayer = (lid: string, p: Partial<FlagLayer>) => apply({ ...d, layers: d.layers.map((l) => (l.id === lid ? { ...l, ...p } : l)) })
  const addLayer = (l: Omit<FlagLayer, 'id'>) => {
    if (d.layers.length >= 8) return notify('最多 8 個圖層', 'error')
    const nl = { ...l, id: rid(6) }
    apply({ ...d, layers: [...d.layers, nl] })
    setSel(nl.id)
  }
  /** 手勢中即時更新（不記復原），放開手指時 commit 記一次復原 */
  const live = (lid: string, p: Partial<FlagLayer>) => setFlag((f) => (f ? { ...f, design: { ...f.design, layers: f.design.layers.map((l) => (l.id === lid ? { ...l, ...p } : l)) } } : f))
  const commit = (before: FlagDesign) => {
    setHist((h) => ({ past: [...h.past.slice(-49), before], future: [] }))
    setDirty(true)
  }
  const reorder = (lid: string, dir: 1 | -1) => {
    const i = d.layers.findIndex((l) => l.id === lid)
    const j = i + dir
    if (i < 0 || j < 0 || j >= d.layers.length) return
    const ls = [...d.layers]
    ;[ls[i], ls[j]] = [ls[j], ls[i]]
    apply({ ...d, layers: ls })
  }
  const removeLayer = (lid: string) => {
    apply({ ...d, layers: d.layers.filter((l) => l.id !== lid) })
    setSel(null)
  }
  /** 全部清除：移除所有圖層（圖示、文字、圖片、手繪）；形狀、背景、旗桿保留，可以按「復原」救回 */
  const clearAll = () => {
    if (!d.layers.length) return
    if (!confirm(`清除旗子上全部 ${d.layers.length} 個圖層（圖示、文字、圖片、手繪）？\n形狀、背景和旗桿會保留，清除後也可以按「復原」救回。`)) return
    apply({ ...d, layers: [] })
    setSel(null)
    notify('已清除全部圖層，可按左上「復原」救回', 'ok')
  }
  const addDrawing = async (file: File, place: { x: number; y: number; size: number }) => {
    setDrawing(false)
    try {
      const a = await processImage(file)
      await saveAsset(a)
      setAssets((m) => ({ ...m, [a.id]: a.dataUrl }))
      addLayer({ kind: 'image', asset: a.id, drawn: true, x: place.x, y: place.y, size: Math.min(1.6, Math.max(0.05, place.size)) })
      notify('手繪已加到旗子上，可以再調整位置與大小', 'ok')
    } catch (e) {
      notify((e as Error).message, 'error')
    }
  }
  const undo = () => {
    const prev = hist.past[hist.past.length - 1]
    if (!prev) return
    setHist({ past: hist.past.slice(0, -1), future: [d, ...hist.future] })
    setFlag({ ...flag, design: prev })
  }
  const redo = () => {
    const next = hist.future[0]
    if (!next) return
    setHist({ past: [...hist.past, d], future: hist.future.slice(1) })
    setFlag({ ...flag, design: next })
  }

  const save = async () => {
    const saved = await saveFlag({ ...flag, name: flag.name.trim().slice(0, 40) || '我的旗幟' })
    setFlag(saved)
    setDirty(false)
    refreshData()
    notify('旗幟已儲存', 'ok')
    if (!id) nav(`/designer/${saved.id}`, { replace: true })
  }
  const exportPng = async () => {
    try {
      downloadBlob(await flagPNG(d, assets, 3), `travelflag-flag-${flag.id.slice(2, 8)}.png`)
    } catch (e) {
      notify('匯出失敗：' + (e as Error).message, 'error')
    }
  }
  const upload = (file?: File) => {
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return notify('只支援 PNG、JPG、WebP 圖片', 'error')
    setCut({ file }) // 先開去背視窗，可以選擇不去背
  }
  const finishCut = async (result: File | null) => {
    const c = cut
    setCut(null)
    if (!c) return
    if ('layerId' in c) {
      if (!result) return
      try {
        const a = await processImage(result)
        await saveAsset(a)
        setAssets((m) => ({ ...m, [a.id]: a.dataUrl }))
        patchLayer(c.layerId, { asset: a.id })
        notify('已完成去背', 'ok')
      } catch (e) {
        notify((e as Error).message, 'error')
      }
      return
    }
    await addImage(result ?? c.file)
  }
  const addImage = async (file: File) => {
    try {
      const a = await processImage(file)
      await saveAsset(a)
      setAssets((m) => ({ ...m, [a.id]: a.dataUrl }))
      addLayer({ kind: 'image', asset: a.id, x: 0.5, y: 0.5, size: 0.6 })
      if (a.localOnly) notify('圖片壓縮後仍大於 64KB，只會存在這台裝置，不會同步到雲端')
      else notify(`圖片已加入（${Math.round(a.bytes / 1024)}KB）`, 'ok')
    } catch (e) {
      notify((e as Error).message, 'error')
    }
  }

  return (
    <main className="mx-auto flex min-h-full max-w-3xl flex-col pb-8" style={{ paddingTop: 'calc(var(--safe-t) + 8px)' }}>
      <header className="flex items-center gap-2 px-3">
        <button className="grid h-11 w-11 place-items-center rounded-full hover:bg-black/5" onClick={() => (dirty && !confirm('還沒儲存，確定離開？') ? null : nav(-1))} aria-label="返回">
          <ArrowLeft size={20} />
        </button>
        <input value={flag.name} onChange={(e) => setFlag({ ...flag, name: e.target.value })} maxLength={40} aria-label="旗幟名稱" className="h-11 min-w-0 flex-1 rounded-xl bg-black/[.04] px-3 font-bold text-ocean" />
        <button className="grid h-11 w-11 place-items-center rounded-full disabled:opacity-30" onClick={undo} disabled={!hist.past.length} aria-label="復原">
          <Undo2 size={20} />
        </button>
        <button className="grid h-11 w-11 place-items-center rounded-full disabled:opacity-30" onClick={redo} disabled={!hist.future.length} aria-label="重做">
          <Redo2 size={20} />
        </button>
      </header>

      <div className="relative mx-3 mt-3 rounded-3xl p-2" style={{ backgroundImage: 'linear-gradient(45deg,#0000000a 25%,transparent 25%,transparent 75%,#0000000a 75%),linear-gradient(45deg,#0000000a 25%,transparent 25%,transparent 75%,#0000000a 75%)', backgroundSize: '20px 20px', backgroundPosition: '0 0,10px 10px' }}>
        <FlagEditor design={d} assets={assets} sel={sel} onSelect={setSel} onLive={live} onCommit={commit} onDelete={removeLayer} />
      </div>
      <p className="mx-3 mt-1 text-center text-[11px] text-muted">{layer ? '一指移動・兩指縮放旋轉（或拖右下圓點）・點空白處取消' : '點旗子上的任何圖案、文字、圖片或手繪，就能用手指調整'}</p>

      {d.layers.length > 0 && (
        <div className="mx-3 mt-3 flex items-center gap-1.5">
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto" role="listbox" aria-label="圖層">
          {d.layers.map((l, i) => (
            <button key={l.id} role="option" aria-selected={sel === l.id} onClick={() => setSel(sel === l.id ? null : l.id)} className={`chip shrink-0 !py-1.5 ${sel === l.id ? '!bg-ocean !text-white' : ''}`}>
              {i + 1}. {l.kind === 'text' ? `文字「${(l.text ?? '').slice(0, 6)}」` : l.kind === 'icon' ? `圖示 ${ICONS.find((x) => x.key === l.icon)?.label ?? ''}` : l.drawn ? '手繪' : '圖片'}
            </button>
          ))}
        </div>
          <button className="chip shrink-0 !py-1.5 !text-red-700" onClick={clearAll} aria-label="全部清除">
            <ClearAll size={14} /> 全部清除
          </button>
        </div>
      )}

      {layer && (
        <section className="card mx-3 mt-2 p-3" aria-label="調整圖層">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-ocean">調整圖層</p>
            <div className="flex gap-1">
              {layer.kind === 'image' && layer.asset && assets[layer.asset] && (
                <button className="flex h-9 items-center gap-1 rounded-full px-3 text-sm font-bold text-ocean hover:bg-black/5" onClick={() => setCut({ layerId: layer.id, dataUrl: assets[layer.asset!] })}>
                  <Eraser size={16} /> 去背
                </button>
              )}
              <button className="grid h-9 w-9 place-items-center rounded-full text-red-700 hover:bg-red-50" onClick={() => removeLayer(layer.id)} aria-label="刪除圖層">
                <Trash2 size={16} />
              </button>
              <button className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5" onClick={() => setSel(null)} aria-label="完成">
                <X size={16} />
              </button>
            </div>
          </div>
          {layer.kind === 'text' && (
            <input value={layer.text ?? ''} maxLength={24} onChange={(e) => patchLayer(layer.id, { text: e.target.value })} aria-label="文字內容" className="mt-2 h-11 w-full rounded-xl border border-black/10 px-3" />
          )}
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            <button className="btn btn-ghost !h-10 !px-1 text-xs" onClick={() => patchLayer(layer.id, { x: 0.5, y: 0.5 })}>置中</button>
            <button className="btn btn-ghost !h-10 !px-1 text-xs" onClick={() => patchLayer(layer.id, { rotate: 0 })}>轉正</button>
            <button className="btn btn-ghost !h-10 !px-1 text-xs disabled:opacity-40" disabled={d.layers[d.layers.length - 1]?.id === layer.id} onClick={() => reorder(layer.id, 1)}>往上一層</button>
            <button className="btn btn-ghost !h-10 !px-1 text-xs disabled:opacity-40" disabled={d.layers[0]?.id === layer.id} onClick={() => reorder(layer.id, -1)}>往下一層</button>
          </div>
          {layer.kind !== 'image' && <Colors value={layer.color ?? '#FFFFFF'} on={(color) => patchLayer(layer.id, { color })} />}
          {layer.kind === 'text' && (
            <div className="seg mt-2">
              {(
                [
                  ['sans', '黑體'],
                  ['serif', '明體'],
                  ['round', '圓體'],
                ] as const
              ).map(([k, l]) => (
                <button key={k} aria-pressed={layer.font === k} onClick={() => patchLayer(layer.id, { font: k })}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      <nav className="mx-3 mt-3 flex gap-1 overflow-x-auto" role="tablist" aria-label="設計項目">
        {(
          [
            ['shape', '形狀'],
            ['bg', '背景'],
            ['icon', '圖示'],
            ['text', '文字'],
            ['image', '圖片'],
            ['draw', '手繪'],
            ['pole', '旗桿'],
          ] as [Panel, string][]
        ).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={panel === k} onClick={() => setPanel(k)} className={`h-10 shrink-0 rounded-full px-4 text-sm font-bold ${panel === k ? 'bg-ocean text-white' : 'bg-black/5 text-muted'}`}>
            {l}
          </button>
        ))}
      </nav>

      <section className="card mx-3 mt-2 p-3">
        {panel === 'shape' && (
          <div className="grid grid-cols-3 gap-2">
            {SHAPES.map((s) => (
              <button key={s.key} aria-pressed={d.shape === s.key} onClick={() => patch({ shape: s.key })} className={`rounded-xl border-2 p-1 text-xs font-bold ${d.shape === s.key ? 'border-sunset text-ocean' : 'border-transparent bg-black/[.03] text-muted'}`}>
                <FlagImage design={{ ...d, shape: s.key, layers: [] }} pole={false} className="mx-auto h-12 w-16 object-contain" alt="" />
                {s.label}
              </button>
            ))}
          </div>
        )}
        {panel === 'bg' && (
          <>
            <div className="seg">
              {BGS.map((b) => (
                <button key={b.key} aria-pressed={d.bg === b.key} onClick={() => patch({ bg: b.key, colors: d.colors.length < 2 && b.key !== 'solid' ? [...d.colors, '#F7F6F2'] : d.colors })}>
                  {b.label}
                </button>
              ))}
            </div>
            {d.colors.slice(0, d.bg === 'solid' ? 1 : 4).map((c, i) => (
              <div key={i} className="mt-2">
                <p className="text-xs font-bold text-muted">顏色 {i + 1}</p>
                <Colors value={c} on={(v) => patch({ colors: d.colors.map((x, j) => (j === i ? v : x)) })} />
              </div>
            ))}
            {d.bg !== 'solid' && d.bg !== 'duo' && d.colors.length < 4 && (
              <button className="mt-2 text-sm font-semibold text-forest" onClick={() => patch({ colors: [...d.colors, '#D6AD60'] })}>
                ＋ 加一個顏色
              </button>
            )}
            {d.bg === 'gradient' && <Range label="漸層角度" v={d.angle ?? 135} min={0} max={360} step={5} on={(angle) => patch({ angle })} />}
          </>
        )}
        {panel === 'icon' && (
          <div className="grid grid-cols-4 gap-2">
            {ICONS.map((ic) => (
              <button key={ic.key} onClick={() => addLayer({ kind: 'icon', icon: ic.key as IconId, color: '#F7F6F2', x: 0.5, y: 0.5, size: 0.5 })} className="grid place-items-center gap-1 rounded-xl bg-black/[.03] py-2 text-xs font-semibold text-ocean" aria-label={`加入${ic.label}圖示`}>
                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {ICON_NODES[ic.key].map(([tag, attrs], i) => {
                    const Tag = tag as 'path'
                    return <Tag key={i} {...(attrs as object)} />
                  })}
                </svg>
                {ic.label}
              </button>
            ))}
          </div>
        )}
        {panel === 'text' && (
          <button className="btn btn-ghost w-full" onClick={() => addLayer({ kind: 'text', text: '我的旅程', font: 'sans', color: '#F7F6F2', x: 0.5, y: 0.5, size: 0.2, weight: 800 })}>
            <Type size={18} /> 加入文字
          </button>
        )}
        {panel === 'image' && (
          <>
            <input ref={fileRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => (upload(e.target.files?.[0]), (e.target.value = ''))} />
            <button className="btn btn-ghost w-full" onClick={() => fileRef.current?.click()}>
              <ImagePlus size={18} /> 上傳圖片（PNG／JPG／WebP）
            </button>
            <p className="mt-2 text-xs text-muted">上傳後可以先去背（在手機上處理，不上傳）；已加入的圖片，點選圖層後按「去背」。圖片會在你的裝置上壓縮；64KB 以內的小圖可以同步到雲端，較大的照片只存在這台裝置。不支援 SVG。</p>
          </>
        )}
        {panel === 'draw' && (
          <>
            <button className="btn btn-ghost w-full" onClick={() => setDrawing(true)} disabled={d.layers.length >= 8}>
              <Brush size={18} /> 開始手繪
            </button>
            <p className="mt-2 text-xs text-muted">用手指或觸控筆在旗面上畫：可選顏色、粗細、橡皮擦、上一步。畫完會變成一個圖層，可以再移動、縮放、旋轉或去背。在你的手機上處理，不會上傳。{d.layers.length >= 8 && '（已達 8 個圖層上限，請先刪除一些圖層）'}</p>
          </>
        )}
        {panel === 'pole' && (
          <div className="grid grid-cols-4 gap-2">
            {POLES.map((p) => (
              <button key={p.key} aria-pressed={d.pole === p.key} onClick={() => patch({ pole: p.key })} className={`rounded-xl border-2 py-2 text-xs font-bold ${d.pole === p.key ? 'border-sunset' : 'border-transparent bg-black/[.03]'}`}>
                <span className="mx-auto mb-1 block h-8 w-2 rounded-full" style={{ background: `linear-gradient(90deg,${p.dark},${p.color},${p.dark})` }} />
                {p.label}
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="mx-3 mt-4 grid grid-cols-2 gap-2">
        <button className="btn btn-primary" onClick={save}>
          <Save size={18} /> 儲存
        </button>
        <button className="btn btn-ghost" onClick={exportPng}>
          <Download size={18} /> 匯出透明 PNG
        </button>
        {id && (
          <>
            <button
              className="btn btn-ghost"
              onClick={async () => {
                await setDefaultFlag(flag.id)
                setFlag({ ...flag, isDefault: true })
                refreshData()
                notify('已設為預設旗幟', 'ok')
              }}
              disabled={flag.isDefault}
            >
              <Star size={18} /> {flag.isDefault ? '目前是預設旗幟' : '設為預設'}
            </button>
            <button
              className="btn btn-ghost text-red-700"
              onClick={async () => {
                if (!confirm('刪除這面旗幟？已插旗的紀錄不會被刪除。')) return
                await deleteFlag(flag.id)
                refreshData()
                nav('/me')
              }}
            >
              <Trash2 size={18} /> 刪除
            </button>
          </>
        )}
      </div>
      {drawing && (
        <DrawSheet
          flagW={flagSize(d.shape).w}
          flagH={flagSize(d.shape).h}
          guide={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(flagSVG(d, assets, { pole: false, shadow: false, crop: true }))}
          onDone={(f, p) => void addDrawing(f, p)}
          onCancel={() => setDrawing(false)}
        />
      )}
      {cut && <BgRemoveSheet src={'file' in cut ? cut.file : cut.dataUrl} onDone={(f) => void finishCut(f)} onCancel={() => setCut(null)} keepOriginalLabel={'file' in cut ? '不去背，直接使用' : '取消'} />}
    </main>
  )
}

function Range({ label, v, min, max, step, on }: { label: string; v: number; min: number; max: number; step: number; on: (v: number) => void }) {
  return (
    <label className="mt-2 flex items-center gap-3 text-xs font-bold text-muted">
      <span className="w-14 shrink-0">{label}</span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => on(Number(e.target.value))} className="w-full accent-sunset" />
    </label>
  )
}

function Colors({ value, on }: { value: string; on: (c: string) => void }) {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {PALETTE.map((c) => (
        <button key={c} onClick={() => on(c)} aria-label={`顏色 ${c}`} aria-pressed={value.toUpperCase() === c} className={`h-8 w-8 rounded-full border ${value.toUpperCase() === c ? 'ring-2 ring-sunset ring-offset-2' : 'border-black/10'}`} style={{ background: c }} />
      ))}
      <label className="relative h-8 w-8 overflow-hidden rounded-full border border-black/10" style={{ background: 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)' }} aria-label="自訂顏色">
        <input type="color" value={value} onChange={(e) => on(e.target.value.toUpperCase())} className="absolute inset-0 opacity-0" />
      </label>
    </div>
  )
}

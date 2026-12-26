import { AlignCenterHorizontal, AlignCenterVertical, ArrowDown, ArrowUp, Circle, Copy, Eye, EyeOff, ImagePlus, Lock, Square, Star, Trash2, Type, Unlock, Zap } from 'lucide-react'
import { useRef } from 'react'
import { uid } from '../../engine/math'
import type { Layer, ShapeLayer } from '../../engine/types'
import { useEditor } from '../../store/editor'
import { saveAsset } from '../../store/storage'
import { ensureImages, shrinkImage } from '../assets'
import { ColorInput, cx, IconButton, Slider, toast } from '../kit'

export const NO_ANIM = { enter: { type: 'zoom' as const, duration: 400 }, idle: { type: 'none' as const, duration: 1000 }, exit: { type: 'none' as const, duration: 300 } }

export function LayersPanel() {
  const project = useEditor((s) => s.project)!
  const selected = useEditor((s) => s.selected)
  const { select, updateLayer, duplicate, remove, move, addText, update } = useEditor()
  const file = useRef<HTMLInputElement>(null)
  const list = [...project.layers].reverse()
  const sel = project.layers.find((l) => l.id === selected)
  const addShape = (shape: ShapeLayer['shape']) => {
    const round = shape !== 'rect'
    const d = 0.3
    const l: ShapeLayer = { id: uid(), kind: 'shape', name: '形狀', shape, x: 0.5, y: 0.5, w: d, h: round ? (d * project.width) / project.height : 0.12, fill: '#D4F56A', rotation: 0, scale: 1, opacity: 1, visible: true, locked: false, start: 0, end: 0, anim: structuredClone(NO_ANIM), points: shape === 'burst' ? 14 : 5, radius: 20 }
    update((p) => ({ ...p, layers: [l, ...p.layers] }))
    select(l.id)
  }
  return (
    <div className="px-4 pt-3 pb-6">
      <div className="flex flex-wrap gap-1.5">
        <AddBtn icon={<Type size={16} />} label="文字" onClick={() => addText()} />
        <AddBtn icon={<Square size={16} />} label="方塊" onClick={() => addShape('rect')} />
        <AddBtn icon={<Circle size={16} />} label="圓形" onClick={() => addShape('circle')} />
        <AddBtn icon={<Star size={16} />} label="星形" onClick={() => addShape('star')} />
        <AddBtn icon={<Zap size={16} />} label="爆炸框" onClick={() => addShape('burst')} />
        <AddBtn icon={<ImagePlus size={16} />} label="圖片／Logo" onClick={() => file.current?.click()} />
      </div>
      <input
        ref={file}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            const id = 'img-' + uid()
            await saveAsset(id, await shrinkImage(f, 1600))
            const l: Layer = { id: uid(), kind: 'image', name: '圖片', asset: id, w: 0.3, x: 0.5, y: 0.25, rotation: 0, scale: 1, opacity: 1, visible: true, locked: false, start: 0, end: 0, anim: structuredClone(NO_ANIM) }
            await ensureImages({ ...project, layers: [...project.layers, l] })
            update((p) => ({ ...p, layers: [...p.layers, l] }))
            select(l.id)
          } catch {
            toast('無法讀取這張圖片，請改用 JPG 或 PNG', 'error')
          }
        }}
      />
      <ul className="mt-3 divide-y divide-line rounded-xl border border-line" aria-label="圖層（上面的在最前面）">
        {list.map((l) => (
          <li key={l.id} className={cx('flex items-center gap-1 pr-1', l.id === selected && 'bg-brand/[0.07]')}>
            <IconButton label={l.visible ? `隱藏${l.name}` : `顯示${l.name}`} onClick={() => updateLayer(l.id, { visible: !l.visible })}>
              {l.visible ? <Eye size={16} /> : <EyeOff size={16} className="text-sub" />}
            </IconButton>
            <button type="button" onClick={() => select(l.id)} className="min-h-11 min-w-0 flex-1 truncate text-left text-[14px]">
              <span className="font-medium">{l.name}</span>
              {l.kind === 'text' && <span className="ml-1.5 text-[12px] text-sub">{l.text.replace(/\n/g, ' ').slice(0, 14)}</span>}
            </button>
            <IconButton label={l.locked ? `解鎖${l.name}` : `鎖定${l.name}`} onClick={() => updateLayer(l.id, { locked: !l.locked })}>
              {l.locked ? <Lock size={16} /> : <Unlock size={16} className="text-sub" />}
            </IconButton>
          </li>
        ))}
      </ul>
      {sel && (
        <div className="mt-3 space-y-2 rounded-xl bg-black/[0.03] p-3">
          <div className="text-[13px] font-semibold">已選取：{sel.name}</div>
          <div className="grid grid-cols-4 gap-1">
            <IconButton label="往上一層" onClick={() => move(sel.id, 1)}>
              <ArrowUp size={18} />
            </IconButton>
            <IconButton label="往下一層" onClick={() => move(sel.id, -1)}>
              <ArrowDown size={18} />
            </IconButton>
            <IconButton label="水平置中" onClick={() => updateLayer(sel.id, { x: 0.5 })}>
              <AlignCenterVertical size={18} />
            </IconButton>
            <IconButton label="垂直置中" onClick={() => updateLayer(sel.id, { y: 0.5 })}>
              <AlignCenterHorizontal size={18} />
            </IconButton>
            <IconButton label="複製圖層" onClick={() => duplicate(sel.id)}>
              <Copy size={18} />
            </IconButton>
            <IconButton label="刪除圖層" onClick={() => remove(sel.id)}>
              <Trash2 size={18} className="text-danger" />
            </IconButton>
            <IconButton label="移到最上層" onClick={() => move(sel.id, 'top')}>
              <span className="text-[12px]">最上</span>
            </IconButton>
            <IconButton label="移到最下層" onClick={() => move(sel.id, 'bottom')}>
              <span className="text-[12px]">最下</span>
            </IconButton>
          </div>
          {sel.kind === 'shape' && (
            <>
              <ColorInput label="填色" value={sel.fill} onChange={(c) => updateLayer(sel.id, { fill: c }, 'shape-fill')} />
              <ColorInput label="外框" value={sel.stroke ?? '#000000'} onChange={(c) => updateLayer(sel.id, { stroke: c, strokeWidth: sel.strokeWidth || 6 }, 'shape-stroke')} />
              <Slider label="外框粗細" value={sel.strokeWidth ?? 0} min={0} max={30} onChange={(v) => updateLayer(sel.id, { strokeWidth: v }, 'shape-sw')} />
              <Slider label="寬" value={sel.w * 100} min={2} max={140} onChange={(v) => updateLayer(sel.id, { w: v / 100 }, 'shape-w')} unit="%" />
              <Slider label="高" value={sel.h * 100} min={0.2} max={140} step={0.2} onChange={(v) => updateLayer(sel.id, { h: v / 100 }, 'shape-h')} unit="%" />
            </>
          )}
          {sel.kind === 'image' && <Slider label="寬度" value={sel.w * 100} min={5} max={100} onChange={(v) => updateLayer(sel.id, { w: v / 100 }, 'img-w')} unit="%" />}
          <Slider label="旋轉" value={sel.rotation} min={-180} max={180} onChange={(v) => updateLayer(sel.id, { rotation: v }, 'rot')} unit="°" />
          <Slider label="透明度" value={sel.opacity * 100} min={0} max={100} onChange={(v) => updateLayer(sel.id, { opacity: v / 100 }, 'op')} unit="%" />
        </div>
      )}
      <p className="mt-3 text-[12px] leading-relaxed text-sub">在畫布上：拖曳移動、拉角落縮放、拉上方圓點旋轉、雙指縮放旋轉；靠近中線會自動吸附。電腦可用方向鍵微調、Delete 刪除。</p>
    </div>
  )
}

function AddBtn({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-line bg-white px-3 text-[13px]">
      {icon}
      {label}
    </button>
  )
}

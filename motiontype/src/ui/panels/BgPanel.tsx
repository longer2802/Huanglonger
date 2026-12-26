import { ImagePlus, Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { DECOR_LABELS } from '../../engine/decor'
import { uid } from '../../engine/math'
import type { Background, Decor, DecorType } from '../../engine/types'
import { useEditor } from '../../store/editor'
import { saveAsset } from '../../store/storage'
import { SIZES } from '../../templates'
import { ensureImages, shrinkImage } from '../assets'
import { Button, ColorInput, cx, Field, Section, Segmented, Slider, Toggle, toast } from '../kit'

const BG_TYPES: { key: string; label: string; make: (b: Background) => Background }[] = [
  { key: 'transparent', label: '透明', make: () => ({ type: 'transparent' }) },
  { key: 'solid', label: '純色', make: (b) => ({ type: 'solid', color: b.type === 'solid' ? b.color : '#202124' }) },
  { key: 'gradient', label: '漸層', make: () => ({ type: 'gradient', colors: ['#176B55', '#0E3B30'], angle: 135 }) },
  { key: 'brand', label: '品牌色', make: () => ({ type: 'solid', color: '#176B55' }) },
  { key: 'green', label: '綠幕', make: () => ({ type: 'chroma', color: '#00B140' }) },
  { key: 'blue', label: '藍幕', make: () => ({ type: 'chroma', color: '#0047BB' }) },
  { key: 'image', label: '圖片', make: (b) => b },
]

export function BgPanel() {
  const project = useEditor((s) => s.project)!
  const { update, resize } = useEditor()
  const file = useRef<HTMLInputElement>(null)
  const [cw, setCw] = useState(project.width)
  const [ch, setCh] = useState(project.height)
  const bg = project.background
  const setBg = (b: Background, key = 'bg') => update((p) => ({ ...p, background: b }), key)
  const setDecor = (id: string, patch: Partial<Decor>) => update((p) => ({ ...p, decor: p.decor.map((d) => (d.id === id ? { ...d, ...patch } : d)) }), 'decor-' + id + Object.keys(patch).join())
  const unused = (Object.keys(DECOR_LABELS) as DecorType[]).filter((t) => !project.decor.some((d) => d.type === t))
  const activeKey = bg.type === 'chroma' ? (bg.color.toLowerCase() === '#0047bb' ? 'blue' : 'green') : bg.type === 'solid' && bg.color.toLowerCase() === '#176b55' ? 'brand' : bg.type

  return (
    <div className="px-4 pb-6">
      <Section title="尺寸">
        <div className="grid grid-cols-3 gap-1.5">
          {SIZES.map((s) => (
            <button key={s.key} type="button" aria-pressed={project.sizePreset === s.key} onClick={() => resize(s.width, s.height, s.key)} className={cx('min-h-14 rounded-xl border px-1 text-center', project.sizePreset === s.key ? 'border-brand bg-brand/10 text-brand' : 'border-line bg-white')}>
              <div className="text-[14px] font-semibold">{s.key}</div>
              <div className="text-[10.5px] text-sub">{s.note}</div>
            </button>
          ))}
          <button type="button" aria-pressed={project.sizePreset === 'custom'} onClick={() => resize(cw, ch, 'custom')} className={cx('min-h-14 rounded-xl border px-1 text-center', project.sizePreset === 'custom' ? 'border-brand bg-brand/10 text-brand' : 'border-line bg-white')}>
            <div className="text-[14px] font-semibold">自訂</div>
            <div className="text-[10.5px] text-sub">
              {project.width}×{project.height}
            </div>
          </button>
        </div>
        {project.sizePreset === 'custom' && (
          <div className="flex items-end gap-2">
            <Field label="寬">
              <input type="number" inputMode="numeric" min={240} max={3840} value={cw} onChange={(e) => setCw(Number(e.target.value))} className="min-h-11 w-24 rounded-xl border border-line px-3" />
            </Field>
            <Field label="高">
              <input type="number" inputMode="numeric" min={240} max={3840} value={ch} onChange={(e) => setCh(Number(e.target.value))} className="min-h-11 w-24 rounded-xl border border-line px-3" />
            </Field>
            <Button
              variant="secondary"
              onClick={() => {
                const w = Math.max(240, Math.min(3840, Math.round(cw)))
                const h = Math.max(240, Math.min(3840, Math.round(ch)))
                resize(w, h, 'custom')
              }}
            >
              套用
            </Button>
          </div>
        )}
        <p className="text-xs text-sub">換尺寸時，文字位置以比例保留並自動縮放，不會跑出畫面。</p>
      </Section>

      <Section title="背景">
        <div className="grid grid-cols-4 gap-1.5">
          {BG_TYPES.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={activeKey === t.key}
              onClick={() => (t.key === 'image' ? file.current?.click() : setBg(t.make(bg)))}
              className={cx('min-h-11 rounded-xl border text-[13px]', activeKey === t.key ? 'border-brand bg-brand/10 font-semibold text-brand' : 'border-line bg-white')}
            >
              {t.key === 'image' ? (
                <span className="inline-flex items-center gap-1">
                  <ImagePlus size={14} /> 圖片
                </span>
              ) : (
                t.label
              )}
            </button>
          ))}
        </div>
        {bg.type === 'transparent' && <p className="text-xs text-sub">預覽的棋盤格只是表示透明，不會出現在下載的檔案裡。</p>}
        {bg.type === 'solid' && <ColorInput label="背景顏色" value={bg.color} onChange={(c) => setBg({ ...bg, color: c }, 'bg-c')} />}
        {bg.type === 'chroma' && <p className="text-xs text-sub">綠幕／藍幕可在剪輯軟體用「色彩去背」把背景去掉。請避免文字使用相近的顏色。</p>}
        {bg.type === 'gradient' && (
          <>
            {bg.colors.map((c, i) => (
              <ColorInput key={i} label={`第 ${i + 1} 色`} value={c} onChange={(v) => setBg({ ...bg, colors: bg.colors.map((x, j) => (j === i ? v : x)) }, 'bg-g' + i)} />
            ))}
            <Slider label="方向" value={bg.angle} min={0} max={360} onChange={(v) => setBg({ ...bg, angle: v }, 'bg-a')} unit="°" />
            <Toggle label="放射狀漸層" checked={!!bg.radial} onChange={(v) => setBg({ ...bg, radial: v })} />
          </>
        )}
        {bg.type === 'image' && (
          <>
            <Segmented
              label="圖片填滿方式"
              value={bg.fit}
              onChange={(v) => setBg({ ...bg, fit: v })}
              options={[
                { value: 'cover', label: '填滿裁切' },
                { value: 'contain', label: '完整顯示' },
              ]}
            />
            <Slider label="壓暗" value={(bg.dim ?? 0) * 100} min={0} max={80} onChange={(v) => setBg({ ...bg, dim: v / 100 }, 'bg-dim')} unit="%" />
          </>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            if (f.size > 40 * 1024 * 1024) return toast('圖片太大（超過 40MB），請先縮小', 'error')
            try {
              const small = await shrinkImage(f)
              const id = 'img-' + uid()
              await saveAsset(id, small)
              const next: Background = { type: 'image', asset: id, fit: 'cover', dim: 0 }
              await ensureImages({ ...project, background: next })
              setBg(next)
            } catch {
              toast('無法讀取這張圖片（可能是 HEIC 格式），請改用 JPG 或 PNG', 'error')
            }
          }}
        />
      </Section>

      <Section title="裝飾效果">
        {project.decor.length === 0 && <p className="text-[13px] text-sub">這個模板沒有裝飾。可以從下方加入。</p>}
        {project.decor.map((d) => (
          <div key={d.id} className="rounded-xl border border-line px-3">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <Toggle label={DECOR_LABELS[d.type]} checked={d.enabled} onChange={(v) => setDecor(d.id, { enabled: v })} />
              </div>
              <button type="button" aria-label={`移除${DECOR_LABELS[d.type]}`} className="flex h-10 w-10 items-center justify-center text-sub" onClick={() => update((p) => ({ ...p, decor: p.decor.filter((x) => x.id !== d.id) }))}>
                <Trash2 size={16} />
              </button>
            </div>
            {d.enabled && (
              <div className="pb-2">
                {d.colors.slice(0, 2).map((c, i) => (
                  <ColorInput key={i} label={i === 0 ? '主色' : '副色'} value={c} onChange={(v) => setDecor(d.id, { colors: d.colors.map((x, j) => (j === i ? v : x)) })} />
                ))}
                <Slider label="透明度" value={d.opacity * 100} min={0} max={100} onChange={(v) => setDecor(d.id, { opacity: v / 100 })} unit="%" />
                {d.speed !== undefined && <Slider label="速度" value={d.speed} min={0} max={3} step={0.1} onChange={(v) => setDecor(d.id, { speed: v })} />}
                {d.amount !== undefined && <Slider label="數量" value={d.amount} min={2} max={120} onChange={(v) => setDecor(d.id, { amount: v })} />}
              </div>
            )}
          </div>
        ))}
        {unused.length > 0 && (
          <div className="flex items-center gap-2">
            <select id="add-decor" aria-label="選擇要加入的裝飾" className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3" defaultValue={unused[0]}>
              {unused.map((t) => (
                <option key={t} value={t}>
                  {DECOR_LABELS[t]}
                </option>
              ))}
            </select>
            <Button
              variant="secondary"
              onClick={() => {
                const t = (document.getElementById('add-decor') as HTMLSelectElement).value as DecorType
                update((p) => ({ ...p, decor: [...p.decor, { id: uid(), type: t, enabled: true, colors: defaultColors(t), opacity: 1, speed: 1, amount: t === 'rays' ? 18 : t === 'speedlines' ? 70 : t === 'confetti' ? 50 : 12 }] }))
              }}
            >
              <Plus size={16} /> 加入
            </Button>
          </div>
        )}
      </Section>

      <Section title="播放" defaultOpen={false}>
        <Segmented
          label="結尾方式"
          value={project.loop ? 'loop' : 'hold'}
          onChange={(v) => update((p) => ({ ...p, loop: v === 'loop', holdEnd: v === 'hold' }))}
          options={[
            { value: 'loop', label: '循環播放' },
            { value: 'hold', label: '停在最後' },
          ]}
        />
        <p className="text-xs text-sub">匯出秒數比作品長時：循環會重複播放、停在最後會維持最後一格。</p>
        <Button
          variant="ghost"
          full
          onClick={() => {
            update((p) => ({ ...p, seed: Math.floor(Math.random() * 1e9) }))
            toast('已換一組隨機效果（抖動、速度線、彩紙位置）')
          }}
        >
          換一組隨機效果
        </Button>
      </Section>
    </div>
  )
}

function defaultColors(t: DecorType): string[] {
  switch (t) {
    case 'rays':
      return ['#FF5A1F', '#FFC21A']
    case 'burst':
      return ['#FFE600', '#1A1A1A']
    case 'exclaim':
      return ['#FFFFFF', '#1A1A1A']
    case 'confetti':
      return ['#FF6FA8', '#FFC93C', '#5CC9F5', '#7BD389']
    case 'sparkles':
      return ['#FFFFFF', '#FFF27A']
    case 'paper':
      return ['#F3EDE2']
    case 'leaves':
      return ['#A7C957', '#6A994E', '#F2E8CF']
    case 'lightleak':
      return ['#FFB347', '#FF5E7E']
    case 'scribble':
      return ['#FF4F8B']
    case 'speedlines':
    case 'letterbox':
    case 'vignette':
      return ['#000000']
    case 'halftone':
      return ['rgba(0,0,0,0.3)']
    default:
      return ['rgba(255,255,255,0.2)']
  }
}

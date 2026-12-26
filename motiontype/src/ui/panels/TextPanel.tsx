import { AlignCenter, AlignLeft, AlignRight, Plus, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { FONTS, preloadFont, registerUserFont, userFonts } from '../../engine/fonts'
import type { Fill, TextLayer, TextStyle } from '../../engine/types'
import { useEditor } from '../../store/editor'
import { mainText } from '../../templates'
import { applyLayout, LAYOUTS } from '../../templates/layout'
import { saveAsset } from '../../store/storage'
import { Button, ColorInput, Field, Section, Segmented, Slider, Toggle, toast } from '../kit'

export function useTextTarget(): TextLayer | null {
  return useEditor((s) => {
    const p = s.project
    if (!p) return null
    const sel = p.layers.find((l) => l.id === s.selected)
    if (sel?.kind === 'text') return sel
    return (p.layers.find((l) => l.kind === 'text' && l.role === 'main') ?? p.layers.find((l) => l.kind === 'text') ?? null) as TextLayer | null
  })
}

export function TextPanel() {
  const layer = useTextTarget()
  const { updateStyle, updateLayer, setMainText, addText, editingText, set } = useEditor()
  const project = useEditor((st) => st.project)
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (editingText && area.current) {
      area.current.focus()
      area.current.select()
      set({ editingText: false })
    }
  }, [editingText, set])
  if (!layer)
    return (
      <div className="p-4">
        <Button onClick={() => addText()} full>
          <Plus size={18} /> 新增文字
        </Button>
      </div>
    )
  const s = layer.style
  const up = (patch: Partial<TextStyle>, key?: string) => updateStyle(layer.id, patch, key ?? Object.keys(patch).join(','))
  const isMain = layer.role === 'main'
  const value = isMain && layer.part && project ? mainText(project) : layer.text
  return (
    <div className="px-4 pb-6">
      <div className="pt-3">
        <label htmlFor="layer-text" className="flex items-center justify-between text-[13px] font-medium text-sub">
          <span>{isMain ? (layer.part ? '主文字（第一行＝標題，第二行＝副標）' : '主文字') : `編輯：${layer.name}`}</span>
          <span>{[...value].length} 字</span>
        </label>
        <textarea
          id="layer-text"
          ref={area}
          value={value}
          rows={3}
          maxLength={400}
          onChange={(e) => (isMain ? setMainText(e.target.value) : updateLayer(layer.id, { text: e.target.value }, 'text-' + layer.id))}
          className="mt-1.5 w-full resize-none rounded-xl border border-line bg-white px-3 py-2.5 text-[17px] leading-relaxed outline-none focus:border-brand"
          placeholder="輸入文字，可換行"
        />
        {layer.counter && <p className="mt-1 text-xs text-sub">這是動態數字圖層，數字請在「動畫」→「動態數字」設定。</p>}
        <div className="mt-2 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => addText()}>
            <Plus size={16} /> 新增文字圖層
          </Button>
        </div>
      </div>

      <Section title="一鍵排版">
        <div className="grid grid-cols-3 gap-1.5">
          {LAYOUTS.map((l) => (
            <button key={l.key} type="button" title={l.desc} onClick={() => useEditor.getState().update((p) => applyLayout(p, l.key))} className="min-h-11 rounded-lg border border-line bg-white px-1 text-[13px] font-medium active:bg-brand/10">
              {l.label}
            </button>
          ))}
        </div>
        <p className="text-[12px] text-sub">整組文字與裝飾一起移動，音效會跟著圖層。也可以直接在畫布上拖動、雙指縮放每個圖層；不滿意可按上一步。</p>
      </Section>
      <Section title="字型與大小">
        <FontPicker value={s.font} onChange={(f) => up({ font: f })} />
        <Slider label="最大字級" value={s.size} min={24} max={480} onChange={(v) => up({ size: v })} format={(v) => `${Math.round(v)}`} />
        <p className="-mt-1 text-xs text-sub">文字太長時會自動縮小並換行，不會被裁切。</p>
        <Slider label="粗細" value={s.weight} min={100} max={900} step={100} onChange={(v) => up({ weight: v })} />
        <Slider label="字距" value={s.letterSpacing} min={-0.1} max={0.6} step={0.01} onChange={(v) => up({ letterSpacing: v })} />
        <Slider label="行高" value={s.lineHeight} min={0.8} max={2.4} step={0.05} onChange={(v) => up({ lineHeight: v })} />
        <Segmented
          label="對齊"
          value={s.align}
          onChange={(v) => up({ align: v })}
          options={[
            { value: 'left', label: <AlignLeft size={16} />, title: '靠左' },
            { value: 'center', label: <AlignCenter size={16} />, title: '置中' },
            { value: 'right', label: <AlignRight size={16} />, title: '靠右' },
          ]}
        />
        <Toggle label="直式排版" checked={!!layer.vertical} onChange={(v) => updateLayer(layer.id, { vertical: v, arc: undefined })} />
      </Section>

      <Section title="顏色">
        <FillEditor fill={s.fill} onChange={(f) => up({ fill: f }, 'fill')} />
        <Slider label="色相" value={s.filter?.hue ?? 0} min={-180} max={180} onChange={(v) => up({ filter: { hue: v, saturate: s.filter?.saturate ?? 100, brightness: s.filter?.brightness ?? 100 } }, 'filter')} unit="°" />
        <Slider label="飽和度" value={s.filter?.saturate ?? 100} min={0} max={200} onChange={(v) => up({ filter: { hue: s.filter?.hue ?? 0, saturate: v, brightness: s.filter?.brightness ?? 100 } }, 'filter')} unit="%" />
        <Slider label="亮度" value={s.filter?.brightness ?? 100} min={20} max={180} onChange={(v) => up({ filter: { hue: s.filter?.hue ?? 0, saturate: s.filter?.saturate ?? 100, brightness: v } }, 'filter')} unit="%" />
        <Slider label="透明度" value={(s.opacity ?? 1) * 100} min={0} max={100} onChange={(v) => up({ opacity: v / 100 })} unit="%" />
      </Section>

      <Section title="描邊（多層）" defaultOpen={false}>
        {(s.strokes ?? []).map((st, i) => (
          <div key={i} className="rounded-xl bg-black/[0.03] p-2">
            <div className="flex items-center justify-between text-[13px] font-medium">
              第 {i + 1} 層{i === 0 ? '（最內）' : ''}
              <button type="button" className="flex h-9 w-9 items-center justify-center text-sub" aria-label={`刪除第 ${i + 1} 層描邊`} onClick={() => up({ strokes: s.strokes!.filter((_, j) => j !== i) })}>
                <Trash2 size={16} />
              </button>
            </div>
            <ColorInput label="顏色" value={st.color} onChange={(c) => up({ strokes: s.strokes!.map((x, j) => (j === i ? { ...x, color: c } : x)) }, 'stroke-c' + i)} />
            <Slider label="寬度" value={st.width} min={0} max={40} onChange={(v) => up({ strokes: s.strokes!.map((x, j) => (j === i ? { ...x, width: v } : x)) }, 'stroke-w' + i)} />
          </div>
        ))}
        {(s.strokes?.length ?? 0) < 4 && (
          <Button variant="secondary" full onClick={() => up({ strokes: [...(s.strokes ?? []), { color: (s.strokes?.length ?? 0) % 2 ? '#FFFFFF' : '#1A1A1A', width: 8 }] })}>
            <Plus size={16} /> 新增描邊層
          </Button>
        )}
        <OptionalBlock label="內描邊" on={!!s.innerStroke} onToggle={(v) => up({ innerStroke: v ? { color: '#FFFFFF', width: 4 } : undefined })}>
          {s.innerStroke && (
            <>
              <ColorInput label="顏色" value={s.innerStroke.color} onChange={(c) => up({ innerStroke: { ...s.innerStroke!, color: c } }, 'inner-c')} />
              <Slider label="寬度" value={s.innerStroke.width} min={1} max={20} onChange={(v) => up({ innerStroke: { ...s.innerStroke!, width: v } }, 'inner-w')} />
            </>
          )}
        </OptionalBlock>
      </Section>

      <Section title="立體與光影" defaultOpen={false}>
        <OptionalBlock label="立體厚度" on={!!s.extrude} onToggle={(v) => up({ extrude: v ? { depth: 14, color: '#B4360C', angle: 70 } : undefined })}>
          {s.extrude && (
            <>
              <ColorInput label="顏色" value={s.extrude.color} onChange={(c) => up({ extrude: { ...s.extrude!, color: c } }, 'ex-c')} />
              <Slider label="厚度" value={s.extrude.depth} min={1} max={60} onChange={(v) => up({ extrude: { ...s.extrude!, depth: v } }, 'ex-d')} />
              <Slider label="方向" value={s.extrude.angle} min={0} max={360} onChange={(v) => up({ extrude: { ...s.extrude!, angle: v } }, 'ex-a')} unit="°" />
            </>
          )}
        </OptionalBlock>
        <OptionalBlock label="陰影" on={!!s.shadow} onToggle={(v) => up({ shadow: v ? { color: 'rgba(0,0,0,0.45)', blur: 20, x: 0, y: 10 } : undefined })}>
          {s.shadow && (
            <>
              <ColorInput label="顏色" value={s.shadow.color} onChange={(c) => up({ shadow: { ...s.shadow!, color: c } }, 'sh-c')} />
              <Slider label="模糊" value={s.shadow.blur} min={0} max={80} onChange={(v) => up({ shadow: { ...s.shadow!, blur: v } }, 'sh-b')} />
              <Slider label="水平" value={s.shadow.x} min={-60} max={60} onChange={(v) => up({ shadow: { ...s.shadow!, x: v } }, 'sh-x')} />
              <Slider label="垂直" value={s.shadow.y} min={-60} max={60} onChange={(v) => up({ shadow: { ...s.shadow!, y: v } }, 'sh-y')} />
            </>
          )}
        </OptionalBlock>
        <OptionalBlock label="長陰影" on={!!s.longShadow} onToggle={(v) => up({ longShadow: v ? { color: '#000000', length: 30, angle: 45 } : undefined })}>
          {s.longShadow && (
            <>
              <ColorInput label="顏色" value={s.longShadow.color} onChange={(c) => up({ longShadow: { ...s.longShadow!, color: c } }, 'ls-c')} />
              <Slider label="長度" value={s.longShadow.length} min={2} max={120} onChange={(v) => up({ longShadow: { ...s.longShadow!, length: v } }, 'ls-l')} />
              <Slider label="方向" value={s.longShadow.angle} min={0} max={360} onChange={(v) => up({ longShadow: { ...s.longShadow!, angle: v } }, 'ls-a')} unit="°" />
            </>
          )}
        </OptionalBlock>
        <OptionalBlock label="外發光" on={!!s.glow} onToggle={(v) => up({ glow: v ? { color: '#FF3EA5', blur: 30, strength: 1 } : undefined })}>
          {s.glow && (
            <>
              <ColorInput label="顏色" value={s.glow.color} onChange={(c) => up({ glow: { ...s.glow!, color: c } }, 'gl-c')} />
              <Slider label="範圍" value={s.glow.blur} min={2} max={100} onChange={(v) => up({ glow: { ...s.glow!, blur: v } }, 'gl-b')} />
              <Slider label="強度" value={s.glow.strength ?? 1} min={1} max={4} onChange={(v) => up({ glow: { ...s.glow!, strength: v } }, 'gl-s')} />
            </>
          )}
        </OptionalBlock>
        <OptionalBlock label="上半部高光" on={!!s.highlight} onToggle={(v) => up({ highlight: v ? { color: '#FFFFFF', opacity: 0.5 } : undefined })}>
          {s.highlight && <Slider label="強度" value={s.highlight.opacity * 100} min={5} max={100} onChange={(v) => up({ highlight: { ...s.highlight!, opacity: v / 100 } }, 'hl')} unit="%" />}
        </OptionalBlock>
      </Section>

      <Section title="底框、貼紙、底線" defaultOpen={false}>
        <OptionalBlock label="文字底框" on={!!s.box} onToggle={(v) => up({ box: v ? { color: '#D4F56A', padding: 30, radius: 16 } : undefined })}>
          {s.box && (
            <>
              <ColorInput label="顏色" value={s.box.color} onChange={(c) => up({ box: { ...s.box!, color: c } }, 'box-c')} />
              <Slider label="內距" value={s.box.padding} min={0} max={100} onChange={(v) => up({ box: { ...s.box!, padding: v } }, 'box-p')} />
              <Slider label="圓角" value={s.box.radius} min={0} max={120} onChange={(v) => up({ box: { ...s.box!, radius: v } }, 'box-r')} />
              <Toggle label="每個字一個底框（翻牌）" checked={!!s.box.perChar} onChange={(v) => up({ box: { ...s.box!, perChar: v } })} />
            </>
          )}
        </OptionalBlock>
        <OptionalBlock label="下畫線" on={!!s.underline} onToggle={(v) => up({ underline: v ? { color: '#176B55', thickness: 10 } : undefined })}>
          {s.underline && (
            <>
              <ColorInput label="顏色" value={s.underline.color} onChange={(c) => up({ underline: { ...s.underline!, color: c } }, 'ul-c')} />
              <Slider label="粗細" value={s.underline.thickness} min={1} max={40} onChange={(v) => up({ underline: { ...s.underline!, thickness: v } }, 'ul-t')} />
            </>
          )}
        </OptionalBlock>
      </Section>

      <Section title="變形" defaultOpen={false}>
        <Slider label="旋轉" value={layer.rotation} min={-180} max={180} onChange={(v) => updateLayer(layer.id, { rotation: v }, 'rot')} unit="°" />
        <Slider label="縮放" value={layer.scale} min={0.2} max={3} step={0.01} onChange={(v) => updateLayer(layer.id, { scale: v }, 'scale')} />
        <Slider label="傾斜" value={s.skewX ?? 0} min={-30} max={30} onChange={(v) => up({ skewX: v })} unit="°" />
        <Slider label="水平縮放" value={s.scaleX ?? 1} min={0.5} max={1.6} step={0.01} onChange={(v) => up({ scaleX: v })} />
        <Slider label="垂直縮放" value={s.scaleY ?? 1} min={0.5} max={1.6} step={0.01} onChange={(v) => up({ scaleY: v })} />
        <Slider label="文字框寬" value={layer.boxW * 100} min={10} max={100} onChange={(v) => updateLayer(layer.id, { boxW: v / 100 }, 'boxw')} unit="%" />
        <Slider label="文字框高" value={layer.boxH * 100} min={4} max={100} onChange={(v) => updateLayer(layer.id, { boxH: v / 100 }, 'boxh')} unit="%" />
        <Slider label="圖層透明" value={layer.opacity * 100} min={0} max={100} onChange={(v) => updateLayer(layer.id, { opacity: v / 100 }, 'lop')} unit="%" />
      </Section>
    </div>
  )
}

function OptionalBlock({ label, on, onToggle, children }: { label: string; on: boolean; onToggle: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line px-3">
      <Toggle label={label} checked={on} onChange={onToggle} />
      {on && <div className="pb-2">{children}</div>}
    </div>
  )
}

const PALETTE_RAINBOW: Fill = { type: 'rainbow', saturation: 90, lightness: 58 }

export function FillEditor({ fill, onChange }: { fill: Fill; onChange: (f: Fill) => void }) {
  const kind = fill.type
  return (
    <div className="space-y-2">
      <Segmented
        label="填色方式"
        value={kind}
        onChange={(k) => {
          const base = fill.type === 'solid' ? fill.color : fill.type === 'linear' ? fill.stops[0].color : fill.type === 'perChar' ? fill.colors[0] : '#FF5470'
          if (k === 'solid') onChange({ type: 'solid', color: base })
          else if (k === 'linear') onChange({ type: 'linear', angle: 90, stops: [{ at: 0, color: base }, { at: 1, color: '#FFB300' }] })
          else if (k === 'rainbow') onChange(PALETTE_RAINBOW)
          else onChange({ type: 'perChar', colors: ['#FF4F8B', '#FF9F1C', '#2EC4B6', '#5B6CFF'] })
        }}
        options={[
          { value: 'solid', label: '單色' },
          { value: 'linear', label: '漸層' },
          { value: 'rainbow', label: '彩虹' },
          { value: 'perChar', label: '逐字' },
        ]}
      />
      {fill.type === 'solid' && <ColorInput label="文字顏色" value={fill.color} onChange={(c) => onChange({ ...fill, color: c })} />}
      {fill.type === 'linear' && (
        <>
          {fill.stops.map((st, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="flex-1">
                <ColorInput label={`第 ${i + 1} 色`} value={st.color} onChange={(c) => onChange({ ...fill, stops: fill.stops.map((x, j) => (j === i ? { ...x, color: c } : x)) })} />
              </div>
              {fill.stops.length > 2 && (
                <button type="button" aria-label={`刪除第 ${i + 1} 色`} className="flex h-9 w-9 items-center justify-center text-sub" onClick={() => onChange({ ...fill, stops: respace(fill.stops.filter((_, j) => j !== i)) })}>
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          ))}
          {fill.stops.length < 6 && (
            <Button variant="secondary" full onClick={() => onChange({ ...fill, stops: respace([...fill.stops, { at: 1, color: '#FFFFFF' }]) })}>
              <Plus size={16} /> 新增顏色
            </Button>
          )}
          <Slider label="方向" value={fill.angle} min={0} max={360} onChange={(v) => onChange({ ...fill, angle: v })} unit="°" />
        </>
      )}
      {fill.type === 'rainbow' && (
        <>
          <Slider label="鮮豔度" value={fill.saturation ?? 90} min={20} max={100} onChange={(v) => onChange({ ...fill, saturation: v })} unit="%" />
          <Slider label="亮度" value={fill.lightness ?? 58} min={25} max={85} onChange={(v) => onChange({ ...fill, lightness: v })} unit="%" />
          <Toggle label="每個字一種顏色" checked={fill.perChar !== false} onChange={(v) => onChange({ ...fill, perChar: v })} />
        </>
      )}
      {fill.type === 'perChar' && (
        <>
          <div className="grid grid-cols-2 gap-x-3">
            {fill.colors.map((c, i) => (
              <ColorInput key={i} label={`第 ${i + 1} 色`} value={c} onChange={(v) => onChange({ ...fill, colors: fill.colors.map((x, j) => (j === i ? v : x)) })} />
            ))}
          </div>
          <div className="flex gap-2">
            {fill.colors.length < 8 && (
              <Button variant="secondary" className="flex-1" onClick={() => onChange({ ...fill, colors: [...fill.colors, '#FFFFFF'] })}>
                <Plus size={16} /> 加一色
              </Button>
            )}
            {fill.colors.length > 2 && (
              <Button variant="secondary" className="flex-1" onClick={() => onChange({ ...fill, colors: fill.colors.slice(0, -1) })}>
                減一色
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

const respace = (stops: { at: number; color: string }[]) => stops.map((s, i) => ({ ...s, at: i / Math.max(1, stops.length - 1) }))

export function FontPicker({ value, onChange }: { value: string; onChange: (f: string) => void }) {
  const file = useRef<HTMLInputElement>(null)
  const groups = [...new Set(FONTS.map((f) => f.group))]
  const custom = [...userFonts]
  return (
    <Field label="字型">
      <div className="flex gap-2">
        <select
          aria-label="字型"
          value={value}
          onChange={(e) => {
            void preloadFont(e.target.value)
            onChange(e.target.value)
          }}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3"
        >
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {FONTS.filter((f) => f.group === g).map((f) => (
                <option key={f.family} value={f.family}>
                  {f.label}
                </option>
              ))}
            </optgroup>
          ))}
          {custom.length > 0 && (
            <optgroup label="我上傳的字型">
              {custom.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </optgroup>
          )}
          {!FONTS.some((f) => f.family === value) && !custom.includes(value) && <option value={value}>{value}（未載入）</option>}
        </select>
        <button type="button" onClick={() => file.current?.click()} className="flex min-h-11 items-center gap-1 rounded-xl border border-line px-3 text-[13px]" title="上傳字型（只在本機使用）">
          <Upload size={16} /> 上傳
        </button>
      </div>
      <input
        ref={file}
        type="file"
        accept=".ttf,.otf,.woff,.woff2,font/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          if (f.size > 30 * 1024 * 1024) return toast('字型檔超過 30MB，請改用較小的字型', 'error')
          const name = f.name.replace(/\.(ttf|otf|woff2?|)$/i, '').slice(0, 40)
          try {
            const buf = await f.arrayBuffer()
            await registerUserFont(name, buf)
            await saveAsset('font:' + name, new Blob([buf]))
            onChange(name)
            toast('字型已載入（只存在這台裝置）。請確認你有權使用此字型。', 'success')
          } catch {
            toast('無法讀取這個字型檔', 'error')
          }
        }}
      />
    </Field>
  )
}

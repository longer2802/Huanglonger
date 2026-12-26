import { Check, ImagePlus, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { uid } from '../../engine/math'
import type { Layer } from '../../engine/types'
import { NO_ANIM } from './LayersPanel'
import { applyBrand, listBrands, saveBrands, type BrandKit } from '../../store/brand'
import { useEditor } from '../../store/editor'
import { saveAsset } from '../../store/storage'
import { ensureImages, shrinkImage } from '../assets'
import { Button, ColorInput, Field, Section, toast } from '../kit'
import { FontPicker } from './TextPanel'

/** 品牌套件：存好店家／客戶的顏色、字型、Logo，一鍵套用到任何模板 */
export function BrandPanel() {
  const project = useEditor((s) => s.project)!
  const { update, select } = useEditor()
  const [brands, setBrands] = useState<BrandKit[] | null>(null)
  const [cur, setCur] = useState<string>('')
  const logo = useRef<HTMLInputElement>(null)
  useEffect(() => {
    void listBrands().then((b) => {
      setBrands(b)
      setCur(b[0]?.id ?? '')
    })
  }, [])
  const persist = (b: BrandKit[]) => {
    setBrands(b)
    void saveBrands(b)
  }
  const kit = brands?.find((b) => b.id === cur)
  const edit = (patch: Partial<BrandKit>) => brands && kit && persist(brands.map((b) => (b.id === kit.id ? { ...b, ...patch } : b)))
  const create = () => {
    const main = project.layers.find((l) => l.kind === 'text')
    const fill = main?.kind === 'text' && main.style.fill.type === 'solid' ? main.style.fill.color : '#191919'
    const b: BrandKit = { id: uid(), name: `品牌 ${(brands?.length ?? 0) + 1}`, primary: '#176B55', secondary: '#D4F56A', text: fill, bg: project.background.type === 'solid' ? project.background.color : '#F7F7F5', font: main?.kind === 'text' ? main.style.font : undefined }
    persist([...(brands ?? []), b])
    setCur(b.id)
  }
  if (!brands) return <p className="p-4 text-sub">讀取中…</p>
  return (
    <div className="px-4 pt-3 pb-6">
      <p className="text-[12.5px] leading-relaxed text-sub">存下店家或客戶的品牌色、字型與 Logo，換任何模板都能一鍵套用。資料只存在這台裝置。</p>
      <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto" role="tablist" aria-label="品牌">
        {brands.map((b) => (
          <button key={b.id} type="button" role="tab" aria-selected={b.id === cur} onClick={() => setCur(b.id)} className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] ${b.id === cur ? 'border-brand bg-brand/10 font-semibold text-brand' : 'border-line'}`}>
            <span className="h-3.5 w-3.5 rounded-full" style={{ background: b.primary }} aria-hidden="true" />
            {b.name}
          </button>
        ))}
        <button type="button" onClick={create} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-dashed border-line px-3 text-[13px] text-sub">
          <Plus size={15} /> 新增品牌
        </button>
      </div>
      {!kit && <p className="py-6 text-center text-[13px] text-sub">還沒有品牌套件。按「新增品牌」會用目前作品的顏色建立一組。</p>}
      {kit && (
        <>
          <Button
            full
            className="mt-3"
            onClick={() => {
              update((p) => applyBrand(p, kit))
              toast(`已套用「${kit.name}」`, 'success')
            }}
          >
            <Check size={16} /> 套用到目前作品
          </Button>
          <Section title="品牌設定">
            <Field label="名稱">
              <input value={kit.name} onChange={(e) => edit({ name: e.target.value.slice(0, 20) })} className="min-h-11 w-full rounded-xl border border-line px-3" />
            </Field>
            <ColorInput label="主色（描邊、圖形）" value={kit.primary} onChange={(c) => edit({ primary: c })} />
            <ColorInput label="輔色（立體、陰影）" value={kit.secondary} onChange={(c) => edit({ secondary: c })} />
            <ColorInput label="文字色" value={kit.text} onChange={(c) => edit({ text: c })} />
            <ColorInput label="背景色" value={kit.bg} onChange={(c) => edit({ bg: c })} />
            <Field label="品牌字型">
              <FontPicker value={kit.font ?? 'Noto Sans TC'} onChange={(f) => edit({ font: f })} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => logo.current?.click()}>
                <ImagePlus size={16} /> {kit.logo ? '更換 Logo' : '上傳 Logo'}
              </Button>
              <Button
                variant="secondary"
                disabled={!kit.logo}
                onClick={async () => {
                  const l: Layer = { id: uid(), kind: 'image', name: 'Logo', asset: kit.logo!, w: 0.22, x: 0.5, y: 0.1, rotation: 0, scale: 1, opacity: 1, visible: true, locked: false, start: 0, end: 0, anim: structuredClone(NO_ANIM) }
                  await ensureImages({ ...project, layers: [...project.layers, l] })
                  update((p) => ({ ...p, layers: [...p.layers, l] }))
                  select(l.id)
                }}
              >
                加入 Logo
              </Button>
            </div>
            <input
              ref={logo}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                try {
                  const id = 'logo-' + uid()
                  await saveAsset(id, await shrinkImage(f, 1200))
                  edit({ logo: id })
                  toast('Logo 已存入品牌套件', 'success')
                } catch {
                  toast('無法讀取這張圖片', 'error')
                }
              }}
            />
            <Button
              variant="danger"
              full
              onClick={() => {
                if (!confirm(`刪除品牌「${kit.name}」？`)) return
                const rest = brands.filter((b) => b.id !== kit.id)
                persist(rest)
                setCur(rest[0]?.id ?? '')
              }}
            >
              <Trash2 size={16} /> 刪除這組品牌
            </Button>
          </Section>
        </>
      )}
    </div>
  )
}

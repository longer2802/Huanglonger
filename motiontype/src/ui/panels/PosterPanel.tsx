import { Plus, Trash2 } from 'lucide-react'
import type { MenuItem, PosterData } from '../../engine/types'
import { useEditor } from '../../store/editor'
import { DEMO_POSTER, getTemplate } from '../../templates'
import { Button, Field } from '../kit'

const FIELDS: { key: keyof PosterData; label: string; placeholder: string }[] = [
  { key: 'brand', label: '店名／品牌', placeholder: '艾格森蛋餅 Egg Grove' },
  { key: 'title', label: '主標題', placeholder: '週末限定' },
  { key: 'subtitle', label: '副標題', placeholder: '小森林的早安' },
  { key: 'date', label: '日期／星期', placeholder: '每週六、日' },
  { key: 'hours', label: '營業時間', placeholder: '06:00－13:30' },
  { key: 'note', label: '備註', placeholder: '數量有限，售完為止' },
]

/** 商業海報結構化欄位：改這裡會同步到畫面上對應的文字 */
export function PosterPanel() {
  const project = useEditor((s) => s.project)!
  const { setPoster, update } = useEditor()
  const poster = project.poster ?? DEMO_POSTER
  const def = getTemplate(project.templateId)
  const roles = new Set(project.layers.map((l) => l.role))
  const items = poster.items
  const setItem = (i: number, patch: Partial<MenuItem>) => setPoster({ items: items.map((x, j) => (j === i ? { ...x, ...patch } : x)) })
  return (
    <div className="space-y-3 px-4 pt-3 pb-6">
      <p className="text-[12.5px] text-sub">填寫店家資訊，畫面上的文字會自動更新。灰色欄位在目前模板沒有顯示，換成其他商業模板時會用到。</p>
      {FIELDS.map((f) => (
        <Field key={f.key} label={f.label + (roles.has(f.key === 'title' ? 'main' : f.key) ? '' : '（此模板未使用）')}>
          <input
            value={(poster[f.key] as string) ?? ''}
            placeholder={f.placeholder}
            onChange={(e) => setPoster({ [f.key]: e.target.value } as Partial<PosterData>)}
            className={`min-h-11 w-full rounded-xl border border-line px-3 ${roles.has(f.key === 'title' ? 'main' : f.key) ? 'bg-white' : 'bg-black/[0.03] text-sub'}`}
          />
        </Field>
      ))}
      <div className="pt-2">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[14px] font-semibold">品項與價格</span>
          {!def.menu && <span className="text-[12px] text-sub">選「咖啡廳動態菜單」模板會顯示</span>}
        </div>
        <div className="space-y-2">
          {items.map((it, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <input aria-label={`品項 ${i + 1} 名稱`} value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} className="min-h-11 min-w-0 flex-[2] rounded-xl border border-line px-3" />
              <input aria-label={`品項 ${i + 1} 價格`} value={it.price} onChange={(e) => setItem(i, { price: e.target.value })} className="min-h-11 w-20 rounded-xl border border-line px-2" />
              <button type="button" aria-label={`刪除品項 ${i + 1}`} className="flex h-11 w-9 items-center justify-center text-sub" onClick={() => setPoster({ items: items.filter((_, j) => j !== i) })}>
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
        {items.length < 8 && (
          <Button variant="secondary" full className="mt-2" onClick={() => setPoster({ items: [...items, { name: '新品項', price: '$50' }] })}>
            <Plus size={16} /> 新增品項
          </Button>
        )}
      </div>
      <Button
        variant="ghost"
        full
        onClick={() => {
          update((p) => ({ ...p, poster: { ...DEMO_POSTER } }))
          setPoster({ ...DEMO_POSTER })
        }}
      >
        填入範例：艾格森蛋餅
      </Button>
    </div>
  )
}

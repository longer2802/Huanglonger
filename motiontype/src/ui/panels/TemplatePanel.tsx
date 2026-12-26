import { ChevronLeft, ChevronRight, Search, Shuffle, Star } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useEditor } from '../../store/editor'
import { KITS } from '../../audio/design'
import { CATEGORIES, CATEGORY_SOUND, getTemplate, mainText, TEMPLATES, type Category, type TemplateDef } from '../../templates'
import { cx, IconButton } from '../kit'
import { usePrefs } from '../prefs'
import { TemplateThumb } from '../Thumb'

type Filter = 'all' | 'featured' | 'fav' | 'recent' | Category

export function switchTemplate(dir: 1 | -1, list: TemplateDef[] = TEMPLATES) {
  const st = useEditor.getState()
  const cur = list.findIndex((t) => t.id === st.project?.templateId)
  const next = list[(cur + dir + list.length) % list.length]
  st.useTemplate(next)
  usePrefs.getState().used(next.id)
  return next
}

export function TemplatePanel({ desktop }: { desktop?: boolean }) {
  const project = useEditor((s) => s.project)
  const useTemplate = useEditor((s) => s.useTemplate)
  const { favs, recent, load, toggleFav, used } = usePrefs()
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  useEffect(load, [load])
  const text = useMemo(() => (project ? mainText(project) : ''), [project])
  const size = project?.sizePreset
  const list = useMemo(() => {
    let l = TEMPLATES
    if (filter === 'featured') l = l.filter((t) => t.featured)
    else if (filter === 'fav') l = favs.map((id) => TEMPLATES.find((t) => t.id === id)!).filter(Boolean)
    else if (filter === 'recent') l = recent.map((id) => TEMPLATES.find((t) => t.id === id)!).filter(Boolean)
    else if (filter !== 'all') l = l.filter((t) => t.category === filter)
    const s = q.trim().toLowerCase()
    if (s) l = l.filter((t) => t.name.includes(s) || t.tags.some((g) => g.toLowerCase().includes(s)) || String(t.no) === s)
    return l
  }, [filter, favs, recent, q])
  const current = getTemplate(project?.templateId)
  const pick = (d: TemplateDef) => {
    useTemplate(d)
    used(d.id)
  }
  const chips: { key: Filter; label: string }[] = [
    { key: 'all', label: `全部 ${TEMPLATES.length}` },
    { key: 'featured', label: '精選' },
    { key: 'fav', label: '收藏' },
    { key: 'recent', label: '最近' },
    ...CATEGORIES.map((c) => ({ key: c.key as Filter, label: c.label })),
  ]
  return (
    <div className="space-y-3 p-3">
      <div className="flex items-center gap-1">
        <IconButton label="上一款模板" onClick={() => switchTemplate(-1, list.length ? list : TEMPLATES)}>
          <ChevronLeft size={20} />
        </IconButton>
        <div className="min-w-0 flex-1 text-center">
          <div className="truncate text-[14px] font-semibold">
            {String(current.no).padStart(2, '0')} {current.name}
          </div>
          <div className="truncate text-[11px] text-sub">♪ {KITS[(current.sound ?? CATEGORY_SOUND[current.category]).kit].label}音效 · 左右滑動畫布換模板，文字不變</div>
        </div>
        <IconButton label="下一款模板" onClick={() => switchTemplate(1, list.length ? list : TEMPLATES)}>
          <ChevronRight size={20} />
        </IconButton>
      </div>
      <div className="flex gap-2">
        <label className="flex min-h-10 flex-1 items-center gap-2 rounded-xl bg-black/[0.05] px-3">
          <Search size={16} className="text-sub" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋模板：Vlog、開箱、倒數…" aria-label="搜尋模板" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
        </label>
        <IconButton
          label="隨機套用模板"
          onClick={() => {
            const pool = list.length ? list : TEMPLATES
            pick(pool[Math.floor(Math.random() * pool.length)])
          }}
        >
          <Shuffle size={18} />
        </IconButton>
      </div>
      <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3" role="tablist" aria-label="模板分類">
        {chips.map((c) => (
          <button key={c.key} type="button" role="tab" aria-selected={filter === c.key} onClick={() => setFilter(c.key)} className={cx('min-h-9 shrink-0 rounded-full px-3 text-[13px] font-medium', filter === c.key ? 'bg-ink text-white' : 'bg-black/[0.05] text-sub')}>
            {c.label}
          </button>
        ))}
      </div>
      {list.length === 0 && <p className="py-8 text-center text-[14px] text-sub">{filter === 'fav' ? '還沒有收藏的模板，點模板右上角的星星收藏。' : filter === 'recent' ? '還沒有使用紀錄。' : '找不到符合的模板。'}</p>}
      <div className={cx('grid gap-2', desktop ? 'grid-cols-2' : 'grid-cols-3 sm:grid-cols-4')}>
        {list.map((d) => (
          <div key={d.id} className={cx('relative overflow-hidden rounded-xl border-2 bg-white', project?.templateId === d.id ? 'border-brand' : 'border-line/60')}>
            <button type="button" onClick={() => pick(d)} className="block w-full text-left" aria-label={`套用模板 ${d.name}`}>
              <div className="flex items-center justify-center overflow-hidden bg-stage p-1" style={{ aspectRatio: '3/4' }}>
                <TemplateThumb def={d} text={text} size={size} width={desktop ? 130 : 110} className="block max-h-full max-w-full" />
              </div>
              <div className="truncate px-1.5 py-1 text-[11.5px] font-medium">
                <span className="text-sub">{String(d.no).padStart(2, '0')}</span> {d.name}
              </div>
            </button>
            <button type="button" aria-label={favs.includes(d.id) ? `取消收藏 ${d.name}` : `收藏 ${d.name}`} aria-pressed={favs.includes(d.id)} onClick={() => toggleFav(d.id)} className="absolute top-0 right-0 flex h-9 w-9 items-center justify-center">
              <Star size={16} className={favs.includes(d.id) ? 'fill-accent text-accent' : 'text-white/80 drop-shadow'} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

import { ChevronLeft, Copy, FileUp, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { uid } from '../engine/math'
import type { Project } from '../engine/types'
import { deleteProject, listWorks, loadProject, loadThumbs, saveProject, type WorkMeta } from '../store/storage'
import { Button, cx, IconButton, toast } from './kit'
import { createAndOpen } from './Home'
import { go } from './router'
import { SettingsSheet } from './Settings'

export default function Works() {
  const [list, setList] = useState<WorkMeta[] | null>(null)
  const [thumbs, setThumbs] = useState<Map<string, string | undefined>>(new Map())
  const [filter, setFilter] = useState<'all' | 'fav'>('all')
  const [settings, setSettings] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const refresh = async () => {
    try {
      const l = await listWorks()
      setList(l)
      setThumbs(await loadThumbs(l.map((x) => x.id)))
    } catch {
      setList([])
      toast('無法讀取作品：瀏覽器可能關閉了儲存空間', 'error')
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  const edit = async (id: string, fn: (p: Project) => Project) => {
    const p = await loadProject(id)
    if (!p) return
    await saveProject(fn(p))
    await refresh()
  }
  const shown = (list ?? []).filter((w) => filter === 'all' || w.favorite)
  return (
    <div className="min-h-[100dvh] bg-bg">
      <header className="safe-top safe-x sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-1 px-2">
          <IconButton label="回首頁" onClick={() => go('/')}>
            <ChevronLeft size={24} />
          </IconButton>
          <h1 className="flex-1 text-[17px] font-bold">我的作品</h1>
          <Button variant="ghost" onClick={() => file.current?.click()}>
            <FileUp size={18} /> 匯入
          </Button>
          <Button onClick={() => createAndOpen({})}>
            <Plus size={18} /> 新作品
          </Button>
        </div>
      </header>
      <main className="safe-px mx-auto max-w-5xl pt-4 pb-16">
        <div className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] leading-relaxed text-amber-900">
          作品只存在這台裝置的瀏覽器。清除瀏覽器資料、使用無痕模式，或 iPhone 長期未開啟，都可能讓作品消失。
          <button type="button" className="ml-1 font-semibold underline" onClick={() => setSettings(true)}>
            立即備份
          </button>
        </div>
        <div className="mb-3 flex gap-1.5">
          {(['all', 'fav'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f} className={cx('min-h-9 rounded-full px-3 text-[13px] font-medium', filter === f ? 'bg-ink text-white' : 'bg-black/[0.05] text-sub')}>
              {f === 'all' ? `全部（${list?.length ?? 0}）` : '收藏'}
            </button>
          ))}
        </div>
        {list === null && <p className="py-10 text-center text-sub">讀取中…</p>}
        {list && shown.length === 0 && (
          <div className="py-14 text-center">
            <p className="text-sub">{filter === 'fav' ? '還沒有收藏的作品。' : '還沒有作品，從首頁打一段文字開始吧。'}</p>
            <Button className="mt-4" onClick={() => go('/')}>
              開始製作
            </Button>
          </div>
        )}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((w) => (
            <li key={w.id} className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
              <button type="button" onClick={() => go(`/editor/${w.id}`)} className="checker flex aspect-square w-full items-center justify-center overflow-hidden" aria-label={`開啟 ${w.name}`}>
                {thumbs.get(w.id) ? <img src={thumbs.get(w.id)} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-[12px] text-sub">{w.width}×{w.height}</span>}
              </button>
              <div className="px-2.5 pt-2">
                <div className="truncate text-[14px] font-semibold">{w.name}</div>
                <div className="text-[11.5px] text-sub">{new Date(w.updatedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
              </div>
              <div className="flex justify-between px-1 pb-1">
                <IconButton label={w.favorite ? '取消收藏' : '收藏'} active={w.favorite} onClick={() => edit(w.id, (p) => ({ ...p, favorite: !p.favorite }))}>
                  <Star size={16} className={w.favorite ? 'fill-accent text-ink' : ''} />
                </IconButton>
                <IconButton
                  label="重新命名"
                  onClick={() => {
                    const n = prompt('作品名稱', w.name)
                    if (n && n.trim()) void edit(w.id, (p) => ({ ...p, name: n.trim().slice(0, 40), updatedAt: Date.now() }))
                  }}
                >
                  <Pencil size={16} />
                </IconButton>
                <IconButton
                  label="複製"
                  onClick={async () => {
                    const p = await loadProject(w.id)
                    if (!p) return
                    const now = Date.now()
                    await saveProject({ ...structuredClone(p), id: uid() + uid(), name: p.name + ' 複本', createdAt: now, updatedAt: now }, thumbs.get(w.id))
                    toast('已複製作品', 'success')
                    await refresh()
                  }}
                >
                  <Copy size={16} />
                </IconButton>
                <IconButton
                  label="刪除"
                  onClick={async () => {
                    if (!confirm(`確定刪除「${w.name}」？刪除後無法復原。`)) return
                    await deleteProject(w.id)
                    toast('已刪除')
                    await refresh()
                  }}
                >
                  <Trash2 size={16} className="text-danger" />
                </IconButton>
              </div>
            </li>
          ))}
        </ul>
      </main>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            const json = JSON.parse(await f.text())
            const p = json?.project as Project | undefined
            if (json?.app !== 'motiontype' || !p || !Array.isArray(p.layers)) throw new Error('這不是字動森的專案檔')
            const now = Date.now()
            await saveProject({ ...p, id: uid() + uid(), createdAt: now, updatedAt: now })
            toast('已匯入作品', 'success')
            await refresh()
          } catch (err) {
            toast((err as Error).message || '匯入失敗', 'error')
          }
        }}
      />
      <SettingsSheet open={settings} onClose={() => setSettings(false)} />
    </div>
  )
}

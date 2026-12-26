import { Captions, ChevronDown, ChevronLeft, ChevronUp, Download, Layers, LayoutTemplate, Maximize, Minimize, Paintbrush, Pause, Play, Presentation, Redo2, Repeat, RotateCcw, Save, ScanLine, Sparkles, Store, Type, Undo2, Palette, Music } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { thumbHook, useEditor, type Panel } from '../store/editor'
import { loadProject } from '../store/storage'
import { Button, cx, IconButton, toast } from './kit'
import { go } from './router'
import { Stage } from './Stage'
import { makeThumb } from './Thumb'
import { playVideoWithSound } from './assets'
import { AnimPanel } from './panels/AnimPanel'
import { BgPanel } from './panels/BgPanel'
import { ExportPanel } from './panels/ExportPanel'
import { LayersPanel } from './panels/LayersPanel'
import { PosterPanel } from './panels/PosterPanel'
import { SubtitlePanel } from './panels/SubtitlePanel'
import { BrandPanel } from './panels/BrandPanel'
import { TemplatePanel } from './panels/TemplatePanel'
import { TextPanel } from './panels/TextPanel'
import { SoundPanel } from './panels/SoundPanel'
import { attachPreviewAudio, unlockAudio } from '../audio/player'
import { Timeline } from './Timeline'

thumbHook.make = makeThumb

const TABS: { key: Panel; label: string; icon: ReactNode }[] = [
  { key: 'template', label: '模板', icon: <LayoutTemplate size={20} /> },
  { key: 'text', label: '文字', icon: <Type size={20} /> },
  { key: 'anim', label: '動畫', icon: <Sparkles size={20} /> },
  { key: 'bg', label: '背景', icon: <Paintbrush size={20} /> },
  { key: 'sound', label: '音效', icon: <Music size={20} /> },
  { key: 'export', label: '匯出', icon: <Download size={20} /> },
]

export default function Editor({ id }: { id: string }) {
  const project = useEditor((s) => s.project)
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    let alive = true
    if (useEditor.getState().project?.id === id) return
    loadProject(id)
      .then((p) => {
        if (!alive) return
        if (p) useEditor.getState().load(p)
        else setMissing(true)
      })
      .catch(() => setMissing(true))
    return () => {
      alive = false
    }
  }, [id])
  useEffect(() => () => useEditor.getState().close(), [])
  useEffect(() => attachPreviewAudio(), [])

  // 快捷鍵
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const st = useEditor.getState()
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) st.redo()
        else st.undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        st.redo()
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void st.saveNow().then(() => toast('已儲存', 'success'))
      } else if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'BUTTON') {
        e.preventDefault()
        unlockAudio()
        st.setPlaying(!st.playing)
      }
    }
    window.addEventListener('keydown', onKey)
    // 離開前若尚未存檔就立即存
    const onHide = () => {
      if (document.visibilityState === 'hidden' && useEditor.getState().saveState === 'dirty') void useEditor.getState().saveNow()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [])

  if (missing)
    return (
      <div className="app-h flex flex-col items-center justify-center gap-4 bg-bg p-6 text-center">
        <p className="text-[16px]">找不到這件作品，可能已被刪除或瀏覽器資料已清除。</p>
        <Button onClick={() => go('/')}>回首頁</Button>
      </div>
    )
  if (!project)
    return (
      <div className="app-h flex items-center justify-center bg-stage text-white/70" role="status">
        載入作品中…
      </div>
    )
  return <EditorLayout />
}

function EditorLayout() {
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)')
    const f = () => setWide(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return wide ? <DesktopLayout /> : <MobileLayout />
}

function TopBar({ dark }: { dark?: boolean }) {
  const { past, future, undo, redo, saveState, saveNow, setPanel, project } = useEditor()
  const [name, setName] = useState(project?.name ?? '')
  useEffect(() => setName(project?.name ?? ''), [project?.name])
  return (
    <header className={cx('safe-top safe-x shrink-0', dark ? 'bg-stage text-white' : 'border-b border-line bg-white')}>
      <div className="flex h-14 items-center gap-1 px-1.5">
        <IconButton label="返回首頁" dark={dark} onClick={() => go('/')}>
          <ChevronLeft size={24} />
        </IconButton>
        <input
          aria-label="作品名稱"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name !== project?.name && useEditor.getState().update((p) => ({ ...p, name: name.trim().slice(0, 40) }))}
          className={cx('min-w-0 flex-1 truncate rounded-lg bg-transparent px-2 py-1 text-[15px] font-semibold outline-none', dark ? 'focus:bg-white/10' : 'focus:bg-black/5')}
        />
        <IconButton label="復原" dark={dark} onClick={undo} disabled={!past.length}>
          <Undo2 size={20} />
        </IconButton>
        <IconButton label="重做" dark={dark} onClick={redo} disabled={!future.length}>
          <Redo2 size={20} />
        </IconButton>
        <IconButton label={saveState === 'saved' ? '已儲存' : saveState === 'error' ? '儲存失敗，點一下重試' : '儲存'} dark={dark} onClick={() => void saveNow().then(() => toast(useEditor.getState().saveState === 'error' ? '儲存失敗：裝置空間可能不足' : '已儲存', useEditor.getState().saveState === 'error' ? 'error' : 'success'))}>
          <span className="relative">
            <Save size={20} />
            <span className={cx('absolute -top-1 -right-1 h-2 w-2 rounded-full', saveState === 'saved' ? 'bg-emerald-400' : saveState === 'error' ? 'bg-red-500' : 'bg-amber-400')} />
          </span>
        </IconButton>
        <button type="button" onClick={() => setPanel('export')} className="ml-1 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-accent px-3 text-[14px] font-semibold text-ink">
          <Download size={18} />
          <span>下載</span>
        </button>
      </div>
    </header>
  )
}

function Playback({ dark = true, fullscreenTarget }: { dark?: boolean; fullscreenTarget?: React.RefObject<HTMLElement | null> }) {
  const playing = useEditor((s) => s.playing)
  const time = useEditor((s) => s.time)
  const duration = useEditor((s) => s.project?.duration ?? 3000)
  const loop = useEditor((s) => s.loopPreview)
  const safe = useEditor((s) => s.safeArea)
  const set = useEditor((s) => s.set)
  const [fs, setFs] = useState(false)
  useEffect(() => {
    const f = () => setFs(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])
  const toggleFs = async () => {
    const el = fullscreenTarget?.current
    if (!el) return
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined)
    else if (el.requestFullscreen) await el.requestFullscreen().catch(() => set({ panelOpen: false }))
    else {
      // iPhone 不支援元素全螢幕：改成收起面板放大預覽
      set({ panelOpen: !useEditor.getState().panelOpen })
    }
  }
  return (
    <div className={cx('flex h-12 shrink-0 items-center gap-1 px-1.5', dark ? 'bg-stage text-white' : 'border-t border-line bg-white')}>
      <IconButton label={playing ? '暫停' : '播放'} dark={dark} onClick={() => {
          playVideoWithSound(!playing)
          unlockAudio()
          set({ playing: !playing, time: !playing && time >= duration ? 0 : time })
        }}>
        {playing ? <Pause size={20} /> : <Play size={20} />}
      </IconButton>
      <IconButton label="重新播放" dark={dark} onClick={() => (unlockAudio(), set({ time: 0, playing: true }))}>
        <RotateCcw size={18} />
      </IconButton>
      <input aria-label="播放進度" type="range" min={0} max={duration} step={10} value={Math.min(time, duration)} onChange={(e) => set({ time: Number(e.target.value), playing: false })} className="min-w-0 flex-1" />
      <span className="w-[4.6rem] shrink-0 text-center text-[12px] tabular-nums opacity-80">
        {(Math.min(time, duration) / 1000).toFixed(1)} / {(duration / 1000).toFixed(1)}s
      </span>
      <IconButton label="循環播放" dark={dark} active={loop} onClick={() => set({ loopPreview: !loop })}>
        <Repeat size={18} />
      </IconButton>
      <IconButton label="短影音安全區（不會輸出）" dark={dark} active={safe} onClick={() => set({ safeArea: !safe })}>
        <ScanLine size={18} />
      </IconButton>
      <IconButton label={fs ? '離開全螢幕' : '全螢幕預覽'} dark={dark} onClick={toggleFs}>
        {fs ? <Minimize size={18} /> : <Maximize size={18} />}
      </IconButton>
    </div>
  )
}

function PanelBody({ panel }: { panel: Panel }) {
  switch (panel) {
    case 'template':
      return <TemplatePanel />
    case 'text':
      return <TextPanel />
    case 'anim':
      return <AnimPanel />
    case 'bg':
      return <BgPanel />
    case 'export':
      return <ExportPanel />
    case 'layers':
      return <LayersPanel />
    case 'poster':
      return <PosterPanel />
    case 'subtitle':
      return <SubtitlePanel />
    case 'brand':
      return <BrandPanel />
    case 'sound':
      return <SoundPanel />
    default:
      return null
  }
}

/** 額外分頁：商業海報欄位、字幕、圖層、簡報 */
function ExtraTabs({ compact }: { compact?: boolean }) {
  const { panel, setPanel, project } = useEditor()
  const items: { key: Panel | 'present'; label: string; icon: ReactNode; show: boolean }[] = [
    { key: 'layers', label: '圖層', icon: <Layers size={16} />, show: true },
    { key: 'poster', label: '店家欄位', icon: <Store size={16} />, show: project?.mode === 'poster' },
    { key: 'subtitle', label: '字幕', icon: <Captions size={16} />, show: true },
    { key: 'brand', label: '品牌套件', icon: <Palette size={16} />, show: true },
    { key: 'present', label: '簡報播放', icon: <Presentation size={16} />, show: project?.mode === 'slide' || project?.mode === 'number' },
  ]
  return (
    <div className={cx('no-scrollbar flex gap-1.5 overflow-x-auto', compact ? 'px-3 pt-2' : '')}>
      {items
        .filter((i) => i.show)
        .map((i) => (
          <button
            key={i.key}
            type="button"
            onClick={() => (i.key === 'present' ? go(`/present/${project!.id}`) : setPanel(i.key as Panel))}
            className={cx('inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-[13px] font-medium', panel === i.key ? 'border-brand bg-brand/10 text-brand' : 'border-line bg-white text-sub')}
          >
            {i.icon}
            {i.label}
          </button>
        ))}
    </div>
  )
}

function MobileLayout() {
  const { panel, panelOpen, setPanel, set } = useEditor()
  const stageRef = useRef<HTMLDivElement>(null)
  return (
    <div className="app-h flex flex-col overflow-hidden bg-stage">
      <TopBar dark />
      <div ref={stageRef} className="flex min-h-0 flex-1 flex-col bg-stage">
        <Stage />
        <Playback fullscreenTarget={stageRef} />
      </div>
      <div className={cx('flex shrink-0 flex-col overflow-hidden rounded-t-2xl bg-white transition-[height]', panelOpen ? 'h-[min(44dvh,420px)]' : 'h-11')}>
        <button type="button" onClick={() => set({ panelOpen: !panelOpen })} aria-expanded={panelOpen} className="flex h-11 shrink-0 items-center justify-center gap-1 text-[13px] text-sub" aria-label={panelOpen ? '收起參數面板' : '展開參數面板'}>
          {panelOpen ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
          {TABS.find((t) => t.key === panel)?.label ?? (panel === 'brand' ? '品牌套件' : panel === 'layers' ? '圖層' : panel === 'poster' ? '店家欄位' : panel === 'subtitle' ? '字幕' : '')}
        </button>
        {panelOpen && (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {panel !== 'template' && <ExtraTabs compact />}
            <PanelBody panel={panel} />
          </div>
        )}
      </div>
      <nav className="safe-bottom shrink-0 border-t border-line bg-white" aria-label="編輯工具">
        <div className="grid grid-cols-6">
          {TABS.map((t) => (
            <button key={t.key} type="button" onClick={() => setPanel(t.key, panel === t.key ? !panelOpen : true)} aria-current={panel === t.key} className={cx('flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium', panel === t.key ? 'text-brand' : 'text-sub')}>
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}

function DesktopLayout() {
  const { panel, setPanel } = useEditor()
  const stageRef = useRef<HTMLDivElement>(null)
  const right: Panel = panel === 'template' ? 'text' : panel
  const rightTabs = TABS.filter((t) => t.key !== 'template')
  return (
    <div className="app-h flex flex-col overflow-hidden bg-bg">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[300px] shrink-0 flex-col border-r border-line bg-white" aria-label="模板">
          <div className="px-4 pt-3 text-[14px] font-bold">模板</div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <TemplatePanel desktop />
          </div>
        </aside>
        <main className="flex min-w-0 flex-1 flex-col">
          <div ref={stageRef} className="flex min-h-0 flex-1 flex-col bg-stage">
            <Stage />
            <Playback fullscreenTarget={stageRef} />
          </div>
          <Timeline />
        </main>
        <aside className="flex w-[350px] shrink-0 flex-col border-l border-line bg-white" aria-label="參數">
          <div className="grid shrink-0 grid-cols-5 border-b border-line">
            {rightTabs.map((t) => (
              <button key={t.key} type="button" onClick={() => setPanel(t.key)} aria-current={right === t.key} className={cx('flex min-h-12 items-center justify-center gap-1.5 text-[13px] font-medium', right === t.key ? 'border-b-2 border-brand text-brand' : 'text-sub')}>
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ExtraTabs compact />
            <PanelBody panel={right} />
          </div>
        </aside>
      </div>
    </div>
  )
}

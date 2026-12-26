import { create } from 'zustand'
import { uid } from '../engine/math'
import type { Layer, PosterData, Project, TextLayer, TextStyle } from '../engine/types'
import { applyTemplate, findNumberToken, getTemplate, mainText, resizeProject, type TemplateDef } from '../templates'
import { saveProject } from './storage'

export type Panel = 'template' | 'text' | 'anim' | 'bg' | 'export' | 'layers' | 'poster' | 'subtitle' | 'brand' | 'sound'

interface EditorState {
  project: Project | null
  past: Project[]
  future: Project[]
  selected: string | null
  time: number
  playing: boolean
  loopPreview: boolean
  panel: Panel
  panelOpen: boolean
  saveState: 'saved' | 'saving' | 'dirty' | 'error'
  safeArea: boolean
  editingText: boolean

  load(p: Project): void
  close(): void
  /** 修改作品。key 相同且間隔很短的連續修改（拖滑桿）合併成一步復原 */
  update(fn: (p: Project) => Project, key?: string): void
  /** 開始一個不立即記錄的手勢（拖曳圖層），結束時呼叫 commitGesture */
  beginGesture(): void
  gesture(fn: (p: Project) => Project): void
  commitGesture(): void
  undo(): void
  redo(): void
  select(id: string | null): void
  setTime(t: number): void
  setPlaying(v: boolean): void
  setPanel(p: Panel, open?: boolean): void
  set(partial: Partial<EditorState>): void

  updateLayer(id: string, patch: Partial<Layer>, key?: string): void
  updateStyle(id: string, patch: Partial<TextStyle>, key?: string): void
  setMainText(text: string): void
  useTemplate(def: TemplateDef): void
  addText(text?: string): void
  duplicate(id: string): void
  remove(id: string): void
  move(id: string, dir: -1 | 1 | 'top' | 'bottom'): void
  resize(width: number, height: number, key: string): void
  setPoster(patch: Partial<PosterData>): void
  saveNow(): Promise<void>
}

const MAX_HISTORY = 80
let lastKey = ''
let lastAt = 0
let gestureBase: Project | null = null
let saveTimer: ReturnType<typeof setTimeout> | undefined
/** 存檔時產生縮圖（由畫布模組注入，避免 store 依賴 DOM 繪圖） */
export const thumbHook: { make?: (p: Project) => Promise<string | undefined> } = {}

export const useEditor = create<EditorState>((set, get) => {
  const scheduleSave = () => {
    set({ saveState: 'dirty' })
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().saveNow(), 900)
  }
  const push = (prev: Project, next: Project, key?: string) => {
    const now = performance.now()
    const merge = key && key === lastKey && now - lastAt < 700
    lastKey = key ?? ''
    lastAt = now
    const past = merge ? get().past : [...get().past, prev].slice(-MAX_HISTORY)
    set({ project: { ...next, updatedAt: Date.now() }, past, future: [] })
    scheduleSave()
  }
  return {
    project: null,
    past: [],
    future: [],
    selected: null,
    time: 0,
    playing: true,
    loopPreview: true,
    panel: 'template',
    panelOpen: true,
    saveState: 'saved',
    safeArea: false,
    editingText: false,

    load(p) {
      set({ project: p, past: [], future: [], selected: null, time: 0, playing: true, saveState: 'saved' })
    },
    close() {
      clearTimeout(saveTimer)
      if (get().saveState === 'dirty') void get().saveNow()
      set({ project: null, past: [], future: [], selected: null })
    },
    update(fn, key) {
      const p = get().project
      if (!p) return
      push(p, fn(p), key)
    },
    beginGesture() {
      gestureBase = get().project
    },
    gesture(fn) {
      const p = get().project
      if (p) set({ project: fn(p) })
    },
    commitGesture() {
      const p = get().project
      if (gestureBase && p && gestureBase !== p) push(gestureBase, p)
      gestureBase = null
    },
    undo() {
      const { past, project, future } = get()
      if (!past.length || !project) return
      lastKey = ''
      set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future] })
      scheduleSave()
    },
    redo() {
      const { past, project, future } = get()
      if (!future.length || !project) return
      lastKey = ''
      set({ project: future[0], future: future.slice(1), past: [...past, project] })
      scheduleSave()
    },
    select(id) {
      set({ selected: id })
    },
    setTime(t) {
      set({ time: t })
    },
    setPlaying(v) {
      set({ playing: v })
    },
    setPanel(panel, open = true) {
      set({ panel, panelOpen: open })
    },
    set(partial) {
      set(partial)
    },

    updateLayer(id, patch, key) {
      get().update((p) => ({ ...p, layers: p.layers.map((l) => (l.id === id ? ({ ...l, ...patch } as Layer) : l)) }), key)
    },
    updateStyle(id, patch, key) {
      get().update((p) => ({ ...p, layers: p.layers.map((l) => (l.id === id && l.kind === 'text' ? { ...l, style: { ...l.style, ...patch } } : l)) }), key)
    },
    setMainText(text) {
      get().update((p) => {
        const def = getTemplate(p.templateId)
        const main = p.layers.find((l) => l.kind === 'text' && l.role === 'main')
        if (!main) return p
        // 有自動關鍵字的模板：重新找出數字關鍵字
        const auto = def.layers.find((l) => l.kind === 'text' && l.role === 'main' && l.autoEmphasis)
        const split = main.kind === 'text' && main.part !== undefined
        const layers = p.layers.map((l) => {
          // 標題／副標分開的模板：第一行給標題，其他行給副標
          let t = text
          if (split && l.kind === 'text' && l.role === 'main' && l.part) {
            const lines = text.split('\n')
            t = l.part === 'first' ? lines[0] : lines.slice(1).join('\n')
            if (l.part === 'rest') return { ...l, text: t }
          } else if (l.id !== main.id) return l
          if (l.kind !== 'text') return l
          let emphasis = l.emphasis
          if (auto && auto.kind === 'text' && auto.autoEmphasis) {
            const tok = findNumberToken(t)
            emphasis = tok ? [{ ...(l.emphasis?.[0] ?? auto.autoEmphasis), match: tok }] : []
          }
          return { ...l, text: t, emphasis }
        })
        const name = p.name && p.name !== mainText(p).split('\n')[0].slice(0, 24) ? p.name : text.split('\n')[0].slice(0, 24) || p.name
        return { ...p, layers, name, poster: p.poster && p.mode === 'poster' ? { ...p.poster, title: text } : p.poster }
      }, 'main-text')
    },
    useTemplate(def) {
      get().update((p) => {
        const next = applyTemplate(p, def)
        return next
      })
      set({ selected: null, time: 0, playing: true })
    },
    addText(text = '新增文字') {
      const p = get().project
      if (!p) return
      const main = p.layers.find((l): l is TextLayer => l.kind === 'text')
      const style: TextStyle = main ? structuredClone(main.style) : { font: 'Noto Sans TC', weight: 900, size: 140, letterSpacing: 0.02, lineHeight: 1.25, align: 'center', fill: { type: 'solid', color: '#FFFFFF' } }
      style.size = Math.min(style.size, 120)
      const layer: TextLayer = {
        id: uid(),
        kind: 'text',
        name: '文字',
        text,
        x: 0.5,
        y: 0.72,
        boxW: 0.8,
        boxH: 0.16,
        rotation: 0,
        scale: 1,
        opacity: 1,
        visible: true,
        locked: false,
        start: 0,
        end: 0,
        style,
        anim: { enter: { type: 'popChars', duration: 420, stagger: 50 }, idle: { type: 'none', duration: 1000 }, exit: { type: 'none', duration: 300 } },
      }
      get().update((pp) => ({ ...pp, layers: [...pp.layers, layer] }))
      set({ selected: layer.id })
    },
    duplicate(id) {
      const p = get().project
      const l = p?.layers.find((x) => x.id === id)
      if (!p || !l) return
      const copy = { ...structuredClone(l), id: uid(), role: l.role === 'main' ? 'copy' : l.role, name: l.name + ' 複本', x: Math.min(0.95, l.x + 0.03), y: Math.min(0.95, l.y + 0.03) } as Layer
      const i = p.layers.indexOf(l)
      get().update((pp) => ({ ...pp, layers: [...pp.layers.slice(0, i + 1), copy, ...pp.layers.slice(i + 1)] }))
      set({ selected: copy.id })
    },
    remove(id) {
      get().update((p) => ({ ...p, layers: p.layers.filter((l) => l.id !== id) }))
      if (get().selected === id) set({ selected: null })
    },
    move(id, dir) {
      get().update((p) => {
        const arr = p.layers.slice()
        const i = arr.findIndex((l) => l.id === id)
        if (i < 0) return p
        const [l] = arr.splice(i, 1)
        const j = dir === 'top' ? arr.length : dir === 'bottom' ? 0 : Math.max(0, Math.min(arr.length, i + dir))
        arr.splice(j, 0, l)
        return { ...p, layers: arr }
      })
    },
    resize(width, height, key) {
      get().update((p) => resizeProject(p, width, height, key))
    },
    setPoster(patch) {
      get().update((p) => {
        const poster = { ...(p.poster as PosterData), ...patch }
        let layers = p.layers.map((l) => {
          if (l.kind !== 'text' || !l.role) return l
          if (l.role === 'main' && patch.title !== undefined) return { ...l, text: patch.title }
          const v = (patch as Record<string, unknown>)[l.role]
          return typeof v === 'string' ? { ...l, text: v } : l
        })
        if (patch.items) {
          layers = layers.map((l) => {
            if (l.kind !== 'text' || !l.role) return l
            const m = l.role.match(/^(item|price)-(\d+)$/)
            if (!m) return l
            const it = patch.items![Number(m[2])]
            if (!it) return l
            return { ...l, text: m[1] === 'item' ? it.name : it.price }
          })
          // 品項數量改變時，用模板重建菜單
          const count = p.layers.filter((l) => l.role?.startsWith('item-')).length
          if (count !== patch.items.length && p.templateId) {
            const def = getTemplate(p.templateId)
            if (def.menu) return applyTemplate({ ...p, poster }, def, mainText(p))
          }
        }
        return { ...p, poster, layers }
      }, 'poster')
    },
    async saveNow() {
      const p = get().project
      if (!p) return
      set({ saveState: 'saving' })
      try {
        const thumb = await thumbHook.make?.(p).catch(() => undefined)
        await saveProject(p, thumb)
        if (get().project?.id === p.id && get().saveState === 'saving') set({ saveState: 'saved' })
      } catch {
        set({ saveState: 'error' })
      }
    },
  }
})

export const selectedLayer = (s: EditorState) => s.project?.layers.find((l) => l.id === s.selected) ?? null

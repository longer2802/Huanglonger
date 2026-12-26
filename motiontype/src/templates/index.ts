import { uid } from '../engine/math'
import type { Background, Emphasis, Layer, PosterData, Project, TextLayer } from '../engine/types'
import { BUSINESS } from './business'
import { CREATIVE } from './creative'
import { JAPAN } from './japan'
import { PROMO } from './promo'
import type { TemplateDef, TemplateText } from './schema'
import { SHORT } from './short'
import { VARIETY } from './variety'

export * from './schema'

/** 全部 60 款模板，依編號排序（前 12 款為第一階段精選） */
export const TEMPLATES: TemplateDef[] = [...VARIETY, ...SHORT, ...PROMO, ...JAPAN, ...BUSINESS, ...CREATIVE].sort((a, b) => a.no - b.no)
export const TEMPLATE_MAP = new Map(TEMPLATES.map((t) => [t.id, t]))
export const getTemplate = (id?: string) => (id && TEMPLATE_MAP.get(id)) || TEMPLATES[0]

export interface SizePreset {
  key: string
  label: string
  width: number
  height: number
  note: string
}

export const SIZES: SizePreset[] = [
  { key: '9:16', label: '9:16 直式', width: 1080, height: 1920, note: 'Reels、Shorts、TikTok' },
  { key: '16:9', label: '16:9 橫式', width: 1920, height: 1080, note: 'YouTube、簡報' },
  { key: '1:1', label: '1:1 方形', width: 1080, height: 1080, note: 'IG 貼文' },
  { key: '4:5', label: '4:5 直式', width: 1080, height: 1350, note: 'IG 直式貼文' },
  { key: '4:3', label: '4:3 橫式', width: 1440, height: 1080, note: '傳統簡報' },
]

export const DEMO_POSTER: PosterData = {
  brand: '艾格森蛋餅 Egg Grove',
  title: '週末限定',
  subtitle: '小森林的早安',
  date: '每週六、日',
  hours: '06:00－13:30',
  note: '數量有限，售完為止',
  items: [
    { name: '招牌原味蛋餅', price: '$40' },
    { name: '起司玉米蛋餅', price: '$55' },
    { name: '森林蔬菜蛋餅', price: '$60' },
    { name: '鮮奶茶', price: '$35' },
    { name: '黑糖拿鐵', price: '$65', old: '$75' },
  ],
}

const ROLE_NAMES: Record<string, string> = {
  main: '主文字',
  brand: '店名',
  subtitle: '副標',
  date: '日期',
  hours: '營業時間',
  note: '備註',
  label: '標籤',
  price: '價格',
  old: '原價',
  counter: '動態數字',
  unit: '單位',
  tag: '標籤',
  deco: '裝飾字',
  mast: '刊頭',
}

/** 找出最大的「數字＋單位」，例如「30週，做出100個App」→「100個App」 */
export function findNumberToken(text: string): string | null {
  const re = /[$＄NT]*\d[\d,，.]*\s*(?:[%％]|[個件天週年月日次倍萬億元份人杯碗台張分秒歲]+)?(?:[A-Za-z]+)?/g
  let best: { s: string; v: number } | null = null
  for (const m of text.matchAll(re)) {
    const v = Number(m[0].replace(/[^\d.]/g, ''))
    if (!best || v > best.v) best = { s: m[0].trim(), v }
  }
  return best?.s ?? null
}

/** 從文字解析出動態數字（例：「營收成長 128%」→ 128、後綴 %、說明「營收成長」） */
export function parseNumber(text: string) {
  const m = text.match(/([$＄]|NT\$)?\s*(-?\d[\d,]*(?:\.\d+)?)\s*([%％萬億元個件天週年人份倍]?)/)
  if (!m) return null
  const raw = m[2].replace(/,/g, '')
  const value = Number(raw)
  if (!Number.isFinite(value)) return null
  const decimals = raw.includes('.') ? raw.split('.')[1].length : 0
  const rest = (text.slice(0, m.index) + text.slice((m.index ?? 0) + m[0].length)).replace(/\s+/g, ' ').trim()
  return { value, decimals, prefix: m[1] ?? '', suffix: (m[3] ?? '').replace('％', '%'), rest, thousands: m[2].includes(',') || value >= 10000 }
}

function splitText(text: string, from: TemplateText['from']) {
  if (from === 'first') return text.split('\n')[0]
  if (from === 'rest') return text.split('\n').slice(1).join('\n')
  return text
}

const ROUND_SHAPES = new Set(['circle', 'ring', 'burst', 'star'])

/** 依模板產生圖層（文字放進主文字圖層，尺寸改變時位置以比例保留，不會跑出畫面） */
export function buildLayers(def: TemplateDef, text: string, W: number, H: number, poster?: PosterData): Layer[] {
  const out: Layer[] = []
  const isNumber = def.mode === 'number'
  const num = isNumber ? parseNumber(text) : null
  for (const tl of def.layers) {
    if (tl.kind === 'shape') {
      let { w, h } = tl
      if (ROUND_SHAPES.has(tl.shape)) {
        // 圓形類保持正圓：用設計尺寸（直式 1080×1920）算出直徑
        const refW = def.size === '16:9' ? 1920 : 1080
        const refH = def.size === '16:9' ? 1080 : 1920
        const d = Math.min(tl.w * refW, tl.h * refH) * (Math.min(W, H) / Math.min(refW, refH))
        const dd = Math.min(d, Math.min(W, H) * 0.92)
        w = dd / W
        h = dd / H
      }
      out.push({
        id: uid(),
        kind: 'shape',
        name: '形狀',
        shape: tl.shape,
        x: tl.x,
        y: tl.y,
        w,
        h,
        fill: tl.fill,
        stroke: tl.stroke,
        strokeWidth: tl.strokeWidth,
        radius: tl.radius,
        points: tl.points,
        rotation: tl.rotation ?? 0,
        scale: 1,
        opacity: tl.opacity ?? 1,
        visible: true,
        locked: false,
        start: tl.start ?? 0,
        end: tl.end ?? 0,
        anim: structuredClone(tl.anim),
      })
      continue
    }
    const role = tl.role ?? 'text'
    let t = tl.text ?? ''
    if (role === 'main') t = splitText(text, tl.from) || (tl.from === 'rest' ? '' : text)
    else if (poster && role in poster && typeof poster[role as keyof PosterData] === 'string') t = (poster[role as keyof PosterData] as string) || t
    let counter = tl.counter ? { ...tl.counter, bar: tl.counter.bar && { ...tl.counter.bar } } : undefined
    if (counter && num) {
      if (counter.from > counter.to) {
        counter.to = num.value
        counter.from = Math.max(counter.from, num.value + 5)
      } else counter.to = num.value
      counter.decimals = num.decimals
      counter.prefix = num.prefix
      counter.suffix = num.suffix
      counter.thousands = num.thousands
    }
    if (role === 'main' && num && def.layers.some((l) => l.kind === 'text' && l.role === 'counter')) t = num.rest || t
    let emphasis: Emphasis[] | undefined = tl.emphasis ? structuredClone(tl.emphasis) : undefined
    if (tl.autoEmphasis && role === 'main') {
      const tok = findNumberToken(t)
      if (tok) emphasis = [{ match: tok, ...tl.autoEmphasis }]
    }
    if (role === 'main' && tl.from === 'rest' && !t) continue
    const layer: TextLayer = {
      id: uid(),
      kind: 'text',
      name: ROLE_NAMES[role] ?? '文字',
      role,
      text: t,
      x: tl.x,
      y: tl.y,
      boxW: tl.boxW,
      boxH: tl.boxH,
      vertical: tl.vertical,
      arc: tl.arc,
      spiral: tl.spiral,
      rotation: tl.rotation ?? 0,
      scale: 1,
      opacity: 1,
      visible: true,
      locked: false,
      start: tl.start ?? 0,
      end: tl.end ?? 0,
      style: structuredClone(tl.style),
      anim: structuredClone(tl.anim),
      counter,
      emphasis,
    }
    out.push(layer)
  }
  // 動態菜單：每個品項兩個圖層（品名、價格）
  if (def.menu) {
    const m = def.menu
    const items = (poster ?? DEMO_POSTER).items.slice(0, m.max)
    const dy = Math.min(m.dy, items.length > 0 ? 0.55 / items.length : m.dy)
    items.forEach((it, i) => {
      const y = m.y0 + dy * i
      const delay = 500 + i * 160
      const a = structuredClone(m.anim)
      a.enter.delay = delay
      const base = { kind: 'text' as const, rotation: 0, scale: 1, opacity: 1, visible: true, locked: false, start: 0, end: 0, boxH: dy * 0.7 }
      out.push({ ...base, id: uid(), name: `品項 ${i + 1}`, role: `item-${i}`, text: it.name, x: m.x - m.boxW * 0.16, y, boxW: m.boxW * 0.66, style: structuredClone(m.name), anim: a })
      out.push({ ...base, id: uid(), name: `價格 ${i + 1}`, role: `price-${i}`, text: it.old ? `${it.price}` : it.price, x: m.x + m.boxW * 0.34, y, boxW: m.boxW * 0.32, style: structuredClone(m.price), anim: structuredClone(a) })
    })
  }
  return out
}

/** 目前作品的主文字（切換模板時保留） */
export function mainText(p: Pick<Project, 'layers'>): string {
  const l = p.layers.find((x) => x.kind === 'text' && x.role === 'main') ?? p.layers.find((x) => x.kind === 'text')
  return l && l.kind === 'text' ? l.text : ''
}

/** 套用模板：保留文字、尺寸、商業欄位與作品資訊 */
export function applyTemplate(p: Project, def: TemplateDef, text = mainText(p)): Project {
  const poster = def.mode === 'poster' ? (p.poster ?? { ...DEMO_POSTER, title: text || DEMO_POSTER.title }) : p.poster
  return {
    ...p,
    templateId: def.id,
    mode: def.mode,
    duration: def.duration,
    background: structuredClone(def.background) as Background,
    decor: def.decor.map((d) => ({ ...structuredClone(d), id: uid() })),
    layers: buildLayers(def, text || def.sample || '', p.width, p.height, poster),
    poster,
  }
}

export function newProject(opts: { text?: string; templateId?: string; size?: string } = {}): Project {
  const def = getTemplate(opts.templateId)
  const size = SIZES.find((s) => s.key === (opts.size ?? def.size ?? '9:16')) ?? SIZES[0]
  const now = Date.now()
  const base: Project = {
    id: uid() + uid(),
    name: (opts.text || def.sample || '未命名作品').split('\n')[0].slice(0, 24),
    version: 1,
    createdAt: now,
    updatedAt: now,
    width: size.width,
    height: size.height,
    sizePreset: size.key,
    duration: def.duration,
    fps: 30,
    loop: true,
    holdEnd: true,
    seed: Math.floor(Math.random() * 1e9),
    background: { type: 'transparent' },
    decor: [],
    layers: [],
  }
  return applyTemplate(base, def, opts.text || def.sample || '')
}

/** 改尺寸：所有位置都是比例，直接換寬高即可；圓形重算以維持正圓 */
export function resizeProject(p: Project, width: number, height: number, key: string): Project {
  const layers = p.layers.map((l) => {
    if (l.kind === 'shape' && ROUND_SHAPES.has(l.shape)) {
      const d = Math.min(l.w * p.width, l.h * p.height) * (Math.min(width, height) / Math.min(p.width, p.height))
      const dd = Math.min(d, Math.min(width, height) * 0.92)
      return { ...l, w: dd / width, h: dd / height }
    }
    return l
  })
  return { ...p, width, height, sizePreset: key, layers }
}

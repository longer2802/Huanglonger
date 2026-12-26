import type { BgmId, SfxId, SoundCue, SoundKit, AnimSpec, AnimStep, AnimType, Background, CounterSpec, CreationMode, Decor, Easing, Emphasis, Fill, ShapeLayer, Stroke, TextStyle } from '../engine/types'

/**
 * 模板 JSON 架構：純資料，可以直接寫成 .json 新增模板（見 TEMPLATES.md）。
 * 套用時把使用者的文字放進 role 為 main 的圖層，其他圖層保留模板文字。
 */
export interface TemplateText {
  kind: 'text'
  role?: string // main＝使用者輸入；title/subtitle/brand/hours/date/note/item 等＝商業海報欄位
  text?: string // 固定文字（role 不是 main 時）
  from?: 'main' | 'first' | 'rest' // main＝整段；first＝第一行；rest＝第二行以後
  x: number
  y: number
  boxW: number
  boxH: number
  rotation?: number
  vertical?: boolean
  arc?: number
  spiral?: boolean
  style: TextStyle
  anim: AnimSpec
  counter?: CounterSpec
  emphasis?: Emphasis[]
  autoEmphasis?: Omit<Emphasis, 'match'> // 自動把「數字＋單位」設成強調
  start?: number
  end?: number
}

export interface TemplateShape extends Omit<ShapeLayer, 'id' | 'name' | 'visible' | 'locked' | 'opacity' | 'scale' | 'rotation' | 'start' | 'end' | 'kind'> {
  kind: 'shape'
  rotation?: number
  opacity?: number
  start?: number
  end?: number
}

export type TemplateLayer = TemplateText | TemplateShape

export type Category = 'opening' | 'variety' | 'short' | 'promo' | 'japan' | 'business' | 'creative'

export const CATEGORIES: { key: Category; label: string }[] = [
  { key: 'opening', label: '片頭開場' },
  { key: 'variety', label: '台灣綜藝' },
  { key: 'short', label: '短影音' },
  { key: 'promo', label: '商業促銷' },
  { key: 'japan', label: '日系質感' },
  { key: 'business', label: '商務簡報' },
  { key: 'creative', label: '創意動畫' },
]

export interface MenuSpec {
  x: number
  y0: number
  dy: number
  boxW: number
  name: TextStyle
  price: TextStyle
  anim: AnimSpec
  max: number
}

export interface TemplateDef {
  id: string
  no: number
  name: string
  category: Category
  mode: CreationMode
  tags: string[]
  featured?: boolean
  size?: string // 建議尺寸
  duration: number
  sample?: string // 範例文字
  background: Background
  decor: Omit<Decor, 'id'>[]
  layers: TemplateLayer[]
  menu?: MenuSpec
  /** 音效設計；沒寫的話依分類套預設氛圍組 */
  sound?: TemplateSound
}

/** 模板裡的音效：layer 是 layers 陣列的索引（套用時換成真正的圖層） */
export interface TemplateCue extends Omit<SoundCue, 'id' | 'layer'> {
  sfx: SfxId
  layer?: number
}
export interface TemplateSound {
  kit: SoundKit
  bgm?: BgmId
  bgmVolume?: number
  bpm?: number
  /** false＝只用 cues，不依動畫自動配（預設 true：自動配＋cues） */
  auto?: boolean
  cues?: TemplateCue[]
}

/** 各分類的預設氛圍（舊模板沒有寫 sound 時使用） */
export const CATEGORY_SOUND: Record<Category, TemplateSound> = {
  opening: { kit: 'pop' },
  variety: { kit: 'variety' },
  short: { kit: 'pop' },
  promo: { kit: 'hype' },
  japan: { kit: 'soft' },
  business: { kit: 'clean' },
  creative: { kit: 'cute', bgm: 'retro' },
}

// ───────── 小工具：讓模板寫起來短一點 ─────────

export const solid = (color: string): Fill => ({ type: 'solid', color })
export const grad = (angle: number, ...colors: string[]): Fill => ({ type: 'linear', angle, stops: colors.map((c, i) => ({ at: i / Math.max(1, colors.length - 1), color: c })) })
export const strokes = (...list: [string, number][]): Stroke[] => list.map(([color, width]) => ({ color, width }))

export function st(font: string, weight: number, size: number, fill: Fill, extra: Partial<TextStyle> = {}): TextStyle {
  return { font, weight, size, letterSpacing: 0.02, lineHeight: 1.25, align: 'center', fill, ...extra }
}

export function step(type: AnimType, duration: number, extra: Partial<AnimStep> = {}): AnimStep {
  return { type, duration, ...extra }
}

export function anim(enter: AnimStep, idle: AnimStep = step('none', 1000), exit: AnimStep = step('none', 300), extra: Partial<AnimSpec> = {}): AnimSpec {
  return { enter, idle, exit, ...extra }
}

export const NO: AnimSpec = anim(step('none', 0))
export const E = (e: Easing) => ({ ease: e })

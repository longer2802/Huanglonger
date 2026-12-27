import { SCHEMA_VERSION } from '../lib/types'

export type FlagShape = 'rect' | 'square' | 'triangle' | 'swallowtail' | 'shield' | 'badge'
export type BgType = 'solid' | 'duo' | 'gradient' | 'hstripes' | 'vstripes'
export type IconId = 'plane' | 'mountain' | 'star' | 'crown' | 'heart' | 'compass' | 'globe' | 'camera' | 'none'
export type PoleStyle = 'gold' | 'silver' | 'wood' | 'black'

export interface FlagLayer {
  kind: 'icon' | 'image' | 'text'
  id: string
  icon?: IconId
  asset?: string // 圖片：flagAssets id（小圖可同步）或 local:<id>（只存本機）
  text?: string
  font?: 'sans' | 'serif' | 'round'
  color?: string
  x: number // 0~1
  y: number
  size: number // 相對旗面高度 0.05~1.6（橫長的手繪可能超過 1）
  rotate?: number
  weight?: number
  /** 手繪產生的圖片圖層（只影響圖層名稱顯示） */
  drawn?: boolean
}

export interface FlagDesign {
  shape: FlagShape
  bg: BgType
  colors: string[] // 1~4 個 HEX
  angle?: number
  layers: FlagLayer[]
  pole: PoleStyle
}

export interface Flag {
  id: string
  name: string
  design: FlagDesign
  isDefault?: boolean
  createdAt: number
  updatedAt: number
  schemaVersion: number
  deleted?: boolean
}

export interface FlagAsset {
  id: string
  mime: 'image/webp' | 'image/png'
  dataUrl: string
  bytes: number
  /** true＝只存在本機（大於 64KB 的照片），不會上傳 */
  localOnly?: boolean
  createdAt: number
  updatedAt: number
  schemaVersion: number
  deleted?: boolean
}

export const SHAPES: { key: FlagShape; label: string }[] = [
  { key: 'rect', label: '長方形' },
  { key: 'square', label: '正方形' },
  { key: 'triangle', label: '三角形' },
  { key: 'swallowtail', label: '燕尾旗' },
  { key: 'shield', label: '盾牌' },
  { key: 'badge', label: '圓形徽章' },
]
export const BGS: { key: BgType; label: string }[] = [
  { key: 'solid', label: '純色' },
  { key: 'duo', label: '雙色' },
  { key: 'gradient', label: '漸層' },
  { key: 'hstripes', label: '橫條紋' },
  { key: 'vstripes', label: '直條紋' },
]
export const ICONS: { key: IconId; label: string }[] = [
  { key: 'plane', label: '飛機' },
  { key: 'mountain', label: '山峰' },
  { key: 'star', label: '星星' },
  { key: 'crown', label: '皇冠' },
  { key: 'heart', label: '愛心' },
  { key: 'compass', label: '指南針' },
  { key: 'globe', label: '地球' },
  { key: 'camera', label: '相機' },
]
export const POLES: { key: PoleStyle; label: string; color: string; dark: string }[] = [
  { key: 'gold', label: '金色', color: '#D6AD60', dark: '#9C7A33' },
  { key: 'silver', label: '銀色', color: '#C9CED6', dark: '#7E8794' },
  { key: 'wood', label: '木質', color: '#A47148', dark: '#6B4528' },
  { key: 'black', label: '黑色', color: '#3A3F45', dark: '#15181B' },
]
export const PALETTE = ['#102D46', '#26766B', '#F28C52', '#F7F6F2', '#D6AD60', '#C8102E', '#FFFFFF', '#1A1A1A', '#3B82F6', '#7C3AED', '#E11D74', '#16A34A']

export const ASSET_LIMIT = 64 * 1024

export const isHex = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s)

export function defaultDesign(): FlagDesign {
  return {
    shape: 'swallowtail',
    bg: 'gradient',
    colors: ['#102D46', '#26766B'],
    angle: 135,
    pole: 'gold',
    layers: [
      { kind: 'icon', id: 'l1', icon: 'compass', color: '#D6AD60', x: 0.24, y: 0.5, size: 0.42 },
      { kind: 'text', id: 'l2', text: 'TRAVEL', font: 'sans', color: '#F7F6F2', x: 0.52, y: 0.5, size: 0.15, weight: 800 },
    ],
  }
}

export function newFlag(name = '我的旗幟', design = defaultDesign()): Flag {
  const now = Date.now()
  return { id: 'f_' + rid(), name, design, createdAt: now, updatedAt: now, schemaVersion: SCHEMA_VERSION }
}

export function rid(n = 12): string {
  const a = new Uint8Array(n)
  crypto.getRandomValues(a)
  return Array.from(a, (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')
}

/** 驗證並清理旗幟設計（來自雲端或匯入的資料不可信） */
export function sanitizeDesign(d: unknown): FlagDesign {
  const base = defaultDesign()
  if (!d || typeof d !== 'object') return base
  const x = d as Partial<FlagDesign>
  const clamp = (v: unknown, a: number, b: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : def)
  return {
    shape: SHAPES.some((s) => s.key === x.shape) ? (x.shape as FlagShape) : base.shape,
    bg: BGS.some((s) => s.key === x.bg) ? (x.bg as BgType) : base.bg,
    colors: Array.isArray(x.colors) ? x.colors.filter((c): c is string => typeof c === 'string' && isHex(c)).slice(0, 4) : base.colors,
    angle: clamp(x.angle, 0, 360, 135),
    pole: POLES.some((p) => p.key === x.pole) ? (x.pole as PoleStyle) : base.pole,
    layers: Array.isArray(x.layers)
      ? x.layers.slice(0, 8).flatMap((l): FlagLayer[] => {
          if (!l || typeof l !== 'object' || !['icon', 'image', 'text'].includes(l.kind)) return []
          return [
            {
              kind: l.kind,
              id: typeof l.id === 'string' ? l.id.slice(0, 16) : rid(6),
              icon: ICONS.some((i) => i.key === l.icon) ? l.icon : undefined,
              asset: typeof l.asset === 'string' ? l.asset.slice(0, 64) : undefined,
              text: typeof l.text === 'string' ? l.text.slice(0, 24) : undefined,
              font: l.font === 'serif' || l.font === 'round' ? l.font : 'sans',
              color: typeof l.color === 'string' && isHex(l.color) ? l.color : '#FFFFFF',
              x: clamp(l.x, 0, 1, 0.5),
              y: clamp(l.y, 0, 1, 0.5),
              size: clamp(l.size, 0.05, 1.6, 0.4),
              drawn: l.drawn === true ? true : undefined,
              rotate: clamp(l.rotate, -180, 180, 0),
              weight: clamp(l.weight, 300, 900, 700),
            },
          ]
        })
      : base.layers,
  }
}

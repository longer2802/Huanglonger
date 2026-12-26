import type { Project, Layer } from '../engine/types'
import { getPref, setPref } from './storage'

/** 品牌套件：可以有多組（例如不同店、不同客戶），只存在這台裝置 */
export interface BrandKit {
  id: string
  name: string
  primary: string // 主色：描邊、圖形
  secondary: string // 輔色：立體、陰影
  text: string // 文字色
  bg: string // 背景色
  font?: string
  logo?: string // IndexedDB 素材 key
}

export const listBrands = async () => (await getPref<BrandKit[]>('brands')) ?? []
export const saveBrands = (b: BrandKit[]) => setPref('brands', b)

/** 套用品牌色：只換顏色與字型，不動版面與動畫 */
export function applyBrand(p: Project, b: BrandKit): Project {
  const layers: Layer[] = p.layers.map((l) => {
    if (l.kind === 'text') {
      const s = l.style
      return {
        ...l,
        style: {
          ...s,
          font: b.font || s.font,
          fill: { type: 'solid', color: b.text },
          strokes: s.strokes?.map((x, i) => ({ ...x, color: i === 0 ? b.primary : i === 1 ? b.secondary : x.color })),
          extrude: s.extrude && { ...s.extrude, color: b.secondary },
          shadow: s.shadow,
          longShadow: s.longShadow && { ...s.longShadow, color: b.secondary },
          glow: s.glow && { ...s.glow, color: b.primary },
          box: s.box && { ...s.box, color: b.primary },
        },
      }
    }
    if (l.kind === 'shape') return { ...l, fill: l.fill === 'transparent' || l.fill === 'none' ? l.fill : b.primary, stroke: l.stroke ? b.secondary : l.stroke }
    return l
  })
  const bg = p.background
  const background =
    bg.type === 'solid' ? { ...bg, color: b.bg } : bg.type === 'gradient' ? { ...bg, colors: [b.bg, b.primary] } : bg
  const decor = p.decor.map((d) => ({ ...d, colors: d.colors?.length ? [b.primary, b.secondary, ...d.colors.slice(2)] : d.colors }))
  return { ...p, layers, background, decor }
}

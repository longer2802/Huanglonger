import type { Layer, Project, TextLayer } from '../engine/types'

/**
 * 一鍵排版：以「主標題」為基準，整組圖層（副標、形狀、裝飾字）一起移動，
 * 只改位置／對齊／大小，不動字型、顏色、動畫與音效（音效綁圖層，會跟著走）。
 */
export type LayoutKey = 'center' | 'top' | 'lower' | 'left' | 'big' | 'tilt'

export const LAYOUTS: { key: LayoutKey; label: string; desc: string }[] = [
  { key: 'center', label: '置中', desc: '標題在畫面正中央' },
  { key: 'top', label: '上方標題', desc: '留出下方給人物或商品' },
  { key: 'lower', label: '下方字卡', desc: '像節目字幕條，露出上方畫面' },
  { key: 'left', label: '靠左對齊', desc: '雜誌、簡報感' },
  { key: 'big', label: '超大標', desc: '標題放大，副標縮小' },
  { key: 'tilt', label: '斜角動感', desc: '整組微微傾斜' },
]

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

function titleOf(p: Project): TextLayer | undefined {
  const texts = p.layers.filter((l): l is TextLayer => l.kind === 'text' && l.visible && !!l.text.trim())
  return texts.find((l) => l.role === 'main' && l.part !== 'rest') ?? texts.find((l) => l.role === 'main') ?? texts[0]
}

export function applyLayout(p: Project, key: LayoutKey): Project {
  const title = titleOf(p)
  if (!title) return p
  const target = { center: 0.47, top: 0.24, lower: 0.76, left: title.y, big: title.y, tilt: title.y }[key]
  const dy = target - title.y
  // 整組高度：避免移動後跑出畫面
  const hOf = (l: Layer) => (l.kind === 'text' ? l.boxH : l.kind === 'shape' ? l.h : 0.1)
  const ys = p.layers.map((l) => [l.y - hOf(l) / 2, l.y + hOf(l) / 2])
  const top = Math.min(...ys.map((y) => y[0])) + dy
  const bottom = Math.max(...ys.map((y) => y[1])) + dy
  const fix = top < 0.05 ? 0.05 - top : bottom > 0.95 ? 0.95 - bottom : 0
  const shift = key === 'left' || key === 'big' || key === 'tilt' ? 0 : dy + fix
  const layers = p.layers.map((l): Layer => {
    const y = clamp(l.y + shift, 0.03, 0.97)
    if (key === 'tilt') return { ...l, rotation: l.kind === 'text' || l.rotation !== 0 ? -7 : l.rotation }
    if (l.kind !== 'text') {
      if (key === 'left' && l.w < 0.9) return { ...l, x: clamp(l.x - (title.x - 0.08 - title.boxW / 2), l.w / 2, 1 - l.w / 2), y }
      return { ...l, y, rotation: key === 'center' || key === 'top' || key === 'lower' ? 0 : l.rotation }
    }
    const base = { ...l, y, rotation: key === 'left' || key === 'big' ? l.rotation : 0 }
    if (key === 'left') {
      const boxW = Math.min(l.boxW, 0.84)
      return { ...base, boxW, x: 0.08 + boxW / 2, style: { ...l.style, align: 'left' } }
    }
    if (key === 'big') {
      const isTitle = l.id === title.id
      return { ...base, style: { ...l.style, size: Math.round(l.style.size * (isTitle ? 1.25 : 0.85)) }, boxW: isTitle ? Math.min(0.94, l.boxW * 1.1) : l.boxW }
    }
    return { ...base, x: l.boxW > 0.5 ? 0.5 : l.x, style: l.style.align === 'left' && l.boxW > 0.5 ? { ...l.style, align: 'center' } : l.style }
  })
  return { ...p, layers }
}

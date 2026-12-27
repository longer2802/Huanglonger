import { ICON_NODES } from './icons'
import { POLES, type FlagDesign, type FlagShape } from './model'

/**
 * 旗幟渲染：由我們自己產生 SVG（使用者文字一律跳脫，不執行任何上傳的 SVG／HTML）。
 * 畫布 360×300：旗桿在左側，旗面 300×200（正方形 200×200）。
 */
export const VIEW = { w: 360, h: 300 }
export const FX = 34
export const FY = 18

export function flagSize(shape: FlagShape) {
  if (shape === 'square') return { w: 200, h: 200 }
  if (shape === 'badge' || shape === 'shield') return { w: 220, h: 220 }
  if (shape === 'triangle') return { w: 300, h: 190 }
  return { w: 300, h: 200 }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const safeColor = (c: string | undefined, d = '#FFFFFF') => (c && /^#[0-9a-fA-F]{6}$/.test(c) ? c : d)
const safeData = (u: string | undefined) => (u && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(u) ? u : '')

function shapePath(shape: FlagShape, w: number, h: number): string {
  const x = FX
  const y = FY
  switch (shape) {
    case 'triangle':
      return `M${x} ${y}L${x + w} ${y + h / 2}L${x} ${y + h}Z`
    case 'swallowtail':
      return `M${x} ${y}H${x + w}L${x + w * 0.8} ${y + h / 2}L${x + w} ${y + h}H${x}Z`
    case 'shield':
      return `M${x} ${y}H${x + w}V${y + h * 0.45}C${x + w} ${y + h * 0.78} ${x + w * 0.72} ${y + h * 0.92} ${x + w / 2} ${y + h}C${x + w * 0.28} ${y + h * 0.92} ${x} ${y + h * 0.78} ${x} ${y + h * 0.45}Z`
    case 'badge':
      return `M${x} ${y + h / 2}a${w / 2} ${h / 2} 0 1 0 ${w} 0a${w / 2} ${h / 2} 0 1 0 ${-w} 0Z`
    default:
      return `M${x} ${y}H${x + w}V${y + h}H${x}Z`
  }
}

function background(d: FlagDesign, w: number, h: number): { defs: string; body: string } {
  const c = d.colors.length ? d.colors.map((x) => safeColor(x)) : ['#102D46']
  const x = FX
  const y = FY
  switch (d.bg) {
    case 'duo': {
      const c2 = c[1] ?? '#F7F6F2'
      return { defs: '', body: `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c[0]}"/><path d="M${x + w} ${y}L${x + w} ${y + h}L${x} ${y + h}Z" fill="${c2}"/>` }
    }
    case 'gradient': {
      const a = ((d.angle ?? 135) * Math.PI) / 180
      const dx = Math.cos(a) / 2
      const dy = Math.sin(a) / 2
      const stops = (c.length > 1 ? c : [c[0], '#F7F6F2']).map((col, i, arr) => `<stop offset="${i / (arr.length - 1)}" stop-color="${col}"/>`).join('')
      return { defs: `<linearGradient id="g" x1="${0.5 - dx}" y1="${0.5 - dy}" x2="${0.5 + dx}" y2="${0.5 + dy}">${stops}</linearGradient>`, body: `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#g)"/>` }
    }
    case 'hstripes':
    case 'vstripes': {
      const cols = c.length > 1 ? c : [c[0], '#F7F6F2']
      const n = cols.length === 2 ? 4 : cols.length
      let body = ''
      for (let i = 0; i < n; i++) {
        const col = cols[i % cols.length]
        body += d.bg === 'hstripes' ? `<rect x="${x}" y="${y + (h / n) * i}" width="${w}" height="${h / n + 0.5}" fill="${col}"/>` : `<rect x="${x + (w / n) * i}" y="${y}" width="${w / n + 0.5}" height="${h}" fill="${col}"/>`
      }
      return { defs: '', body }
    }
    default:
      return { defs: '', body: `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c[0]}"/>` }
  }
}

export const FONTS = { sans: "'Inter','Noto Sans TC',system-ui,sans-serif", serif: "'Noto Serif TC',Georgia,serif", round: "'Arial Rounded MT Bold','Noto Sans TC',sans-serif" }

/** 產生 SVG 字串；assets 為圖片 id → data URL */
export function flagSVG(d: FlagDesign, assets: Record<string, string> = {}, opts: { pole?: boolean; shadow?: boolean; crop?: boolean } = {}): string {
  const { w, h } = flagSize(d.shape)
  const bg = background(d, w, h)
  const clip = shapePath(d.shape, w, h)
  const pole = POLES.find((p) => p.key === d.pole) ?? POLES[0]
  let layers = ''
  for (const l of d.layers) {
    const cx = FX + l.x * w
    const cy = FY + l.y * h
    const size = l.size * h
    const rot = l.rotate ? ` rotate(${l.rotate} ${cx} ${cy})` : ''
    if (l.kind === 'icon' && l.icon && ICON_NODES[l.icon]) {
      const s = size / 24
      const inner = ICON_NODES[l.icon]
        .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${esc(String(v))}"`).join(' ')}/>`)
        .join('')
      layers += `<g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${s})${rot}" fill="none" stroke="${safeColor(l.color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`
    } else if (l.kind === 'image' && l.asset) {
      const href = safeData(assets[l.asset])
      if (href) layers += `<image href="${href}" x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid slice" transform="${rot.trim()}"/>`
    } else if (l.kind === 'text' && l.text) {
      layers += `<text x="${cx}" y="${cy}" transform="${rot.trim()}" text-anchor="middle" dominant-baseline="central" font-family="${esc(FONTS[l.font ?? 'sans'])}" font-weight="${l.weight ?? 700}" font-size="${size}" fill="${safeColor(l.color)}">${esc(l.text)}</text>`
    }
  }
  const poleH = Math.max(h + 60, 260)
  const poleSvg = opts.pole === false ? '' : `<rect x="${FX - 10}" y="${FY - 8}" width="8" height="${poleH}" rx="4" fill="url(#p)"/><circle cx="${FX - 6}" cy="${FY - 10}" r="7" fill="${pole.color}"/>`
  const shadow = opts.shadow === false ? '' : ' filter="url(#s)"'
  // crop：只輸出旗面範圍（手繪時當參考底圖）
  const box = opts.crop ? `${FX} ${FY} ${w} ${h}" width="${w}" height="${h}` : `0 0 ${VIEW.w} ${VIEW.h}" width="${VIEW.w}" height="${VIEW.h}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><defs>${bg.defs}<linearGradient id="p" x1="0" x2="1"><stop offset="0" stop-color="${pole.dark}"/><stop offset=".5" stop-color="${pole.color}"/><stop offset="1" stop-color="${pole.dark}"/></linearGradient><clipPath id="c"><path d="${clip}"/></clipPath><filter id="s" x="-10%" y="-10%" width="130%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-opacity=".25"/></filter></defs>${poleSvg}<g${shadow}><g clip-path="url(#c)">${bg.body}${layers}</g></g></svg>`
}

/** SVG → 透明 PNG（canvas） */
export async function flagCanvas(d: FlagDesign, assets: Record<string, string>, scale = 2, opts: { pole?: boolean } = {}): Promise<HTMLCanvasElement> {
  const svg = flagSVG(d, assets, opts)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    const c = document.createElement('canvas')
    c.width = VIEW.w * scale
    c.height = VIEW.h * scale
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function flagPNG(d: FlagDesign, assets: Record<string, string>, scale = 3): Promise<Blob> {
  const c = await flagCanvas(d, assets, scale)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG 產生失敗'))), 'image/png'))
}

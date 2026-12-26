import type { TextLayer, TextStyle } from './types'

export interface Glyph {
  ch: string
  x: number // 字的中心（相對圖層中心）
  y: number // 字的中心（相對圖層中心）
  w: number
  h: number
  i: number // 第幾個字（不含換行）
  line: number
  emph: number // 強調索引，-1＝一般
  scale: number
  r?: number // 字本身的旋轉（度，圓環排列用）
}

export interface TextLayout {
  size: number
  glyphs: Glyph[]
  width: number
  height: number
  pad: number
  lines: number
  font: string
}

type Measurer = { measureText(t: string): { width: number }; font: string }

const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' }) : null

/** 依「字素」切字：不會把 Emoji、組合字元拆開 */
export function graphemes(text: string): string[] {
  if (seg) return Array.from(seg.segment(text), (s) => s.segment)
  return Array.from(text)
}

// 不能放在行首的標點（避頭）
const NO_START = new Set('，。、！？；：」』）》〉】〕…‥・ー～,.!?;:)]}%')
// 不能放在行尾的標點（避尾）
const NO_END = new Set('「『（《〈【〔([{$＄')
const isWordChar = (c: string) => /^[A-Za-z0-9@#&'_.\-+]$/.test(c)

export const FALLBACK_FONTS = '"Noto Sans TC", "PingFang TC", "Heiti TC", "Microsoft JhengHei", sans-serif'

export function fontString(style: TextStyle, size: number, family = style.font) {
  return `${style.italic ? 'italic ' : ''}${style.weight} ${Math.max(1, size).toFixed(2)}px "${family}", ${FALLBACK_FONTS}`
}

/** 外框（描邊、立體、陰影、發光）需要多少空間，避免被裁切 */
export function effectPad(style: TextStyle, size: number): number {
  // 描邊、立體等數值以「最大字級」設計，字自動縮小時等比例縮小
  const k = style.size > 0 ? size / style.size : 1
  return rawPad(style, size, k)
}

/** 把描邊、厚度、陰影等像素值乘上倍率（字縮小時效果跟著縮小） */
export function scaleStyle(s: TextStyle, k: number): TextStyle {
  if (Math.abs(k - 1) < 0.001) return s
  return {
    ...s,
    strokes: s.strokes?.map((x) => ({ ...x, width: x.width * k })),
    innerStroke: s.innerStroke && { ...s.innerStroke, width: s.innerStroke.width * k },
    extrude: s.extrude && { ...s.extrude, depth: s.extrude.depth * k },
    shadow: s.shadow && { ...s.shadow, blur: s.shadow.blur * k, x: s.shadow.x * k, y: s.shadow.y * k },
    longShadow: s.longShadow && { ...s.longShadow, length: s.longShadow.length * k },
    glow: s.glow && { ...s.glow, blur: s.glow.blur * k },
    box: s.box && { ...s.box, padding: s.box.padding * k, radius: s.box.radius * k },
    underline: s.underline && { ...s.underline, thickness: s.underline.thickness * k },
  }
}

function rawPad(style: TextStyle, size: number, k: number): number {
  const strokes = (style.strokes ?? []).reduce((a, s) => a + s.width, 0)
  const extrude = style.extrude ? style.extrude.depth : 0
  const shadow = style.shadow ? style.shadow.blur + Math.max(Math.abs(style.shadow.x), Math.abs(style.shadow.y)) : 0
  const longS = style.longShadow ? style.longShadow.length : 0
  const glow = style.glow ? style.glow.blur * 0.8 : 0
  const box = style.box ? style.box.padding : 0
  return Math.max(strokes + extrude, strokes + shadow, strokes + longS * 0.6, glow, box) * k + size * 0.06
}

/** 找出強調文字在字素陣列中的位置 */
export function emphasisMap(chars: string[], layer: TextLayer): number[] {
  const map = Array.from({ length: chars.length }, () => -1)
  const list = layer.emphasis ?? []
  if (!list.length) return map
  const joined = chars.join('')
  // 字素索引 ↔ 字串位移
  const offsets: number[] = []
  let o = 0
  for (const c of chars) {
    offsets.push(o)
    o += c.length
  }
  list.forEach((e, ei) => {
    if (!e.match) return
    let from = 0
    for (;;) {
      const at = joined.indexOf(e.match, from)
      if (at < 0) break
      const endAt = at + e.match.length
      offsets.forEach((off, gi) => {
        if (off >= at && off < endAt && map[gi] === -1) map[gi] = ei
      })
      from = endAt
    }
  })
  return map
}

interface Unit {
  chars: { ch: string; w: number; emph: number; scale: number }[]
  w: number
  newline?: boolean
}

function buildUnits(chars: string[], emph: number[], layer: TextLayer, m: Measurer, _size: number, spacing: number, scaleX: number): Unit[] {
  const units: Unit[] = []
  let cur: Unit | null = null
  chars.forEach((ch, idx) => {
    if (ch === '\n') {
      cur = null
      units.push({ chars: [], w: 0, newline: true })
      return
    }
    const e = emph[idx]
    const sc = e >= 0 ? (layer.emphasis?.[e]?.scale ?? 1) : 1
    const w = (m.measureText(ch).width * scaleX + spacing) * sc
    const item = { ch, w, emph: e, scale: sc }
    const word = isWordChar(ch)
    const prev = cur ? cur.chars[cur.chars.length - 1] : null
    // 同一個強調關鍵字（例如「100個App」）不拆行
    if (cur && prev && e >= 0 && prev.emph === e) {
      cur.chars.push(item)
      cur.w += w
      return
    }
    if (cur && word && isWordChar(cur.chars[cur.chars.length - 1].ch)) {
      cur.chars.push(item)
      cur.w += w
      return
    }
    // 避頭：標點黏在前一個單位
    if (cur && NO_START.has(ch)) {
      cur.chars.push(item)
      cur.w += w
      return
    }
    // 避尾：上一個是開括號，就把這個字併進去
    if (cur && NO_END.has(cur.chars[cur.chars.length - 1].ch)) {
      cur.chars.push(item)
      cur.w += w
      return
    }
    cur = { chars: [item], w }
    units.push(cur)
  })
  return units
}

function greedy(units: Unit[], maxW: number) {
  const lines: Unit['chars'][] = [[]]
  const widths = [0]
  for (const u of units) {
    if (u.newline) {
      lines.push([])
      widths.push(0)
      continue
    }
    const li = lines.length - 1
    if (widths[li] > 0 && widths[li] + u.w > maxW) {
      lines.push([])
      widths.push(0)
    }
    const L = lines.length - 1
    lines[L].push(...u.chars)
    widths[L] += u.w
  }
  return { lines, widths }
}

function layoutAt(layer: TextLayer, chars: string[], emph: number[], m: Measurer, size: number, maxW: number) {
  const st = layer.style
  m.font = fontString(st, size)
  const spacing = st.letterSpacing * size
  const scaleX = st.scaleX ?? 1
  const units = buildUnits(chars, emph, layer, m, size, spacing, scaleX)
  let { lines, widths } = greedy(units, maxW)
  // 平衡斷行：自動換行時，找出「行數不變」的最窄寬度，避免「今日公／休」這種孤字
  const hard = units.filter((u) => u.newline).length + 1
  if (lines.length > hard && Number.isFinite(maxW)) {
    let lo = maxW * 0.25
    let hi = maxW
    for (let k = 0; k < 12; k++) {
      const mid = (lo + hi) / 2
      if (greedy(units, mid).lines.length <= lines.length) hi = mid
      else lo = mid
    }
    ;({ lines, widths } = greedy(units, hi + 0.5))
  }
  // 行尾不算字距
  for (let i = 0; i < lines.length; i++) if (lines[i].length) widths[i] -= spacing * lines[i][lines[i].length - 1].scale
  const lineScale = lines.map((l) => Math.max(1, ...l.map((c) => c.scale)))
  const lh = size * st.lineHeight * (st.scaleY ?? 1)
  const heights = lineScale.map((s) => lh * (s > 1 ? 0.5 + s * 0.5 : 1))
  const width = Math.max(0, ...widths)
  const height = heights.reduce((a, b) => a + b, 0)
  return { lines, widths, heights, width, height, spacing }
}

function layoutVertical(layer: TextLayer, chars: string[], emph: number[], m: Measurer, size: number, maxH: number) {
  const st = layer.style
  m.font = fontString(st, size)
  const step = size * (1 + st.letterSpacing)
  const colW = size * st.lineHeight
  const cols: { ch: string; emph: number }[][] = [[]]
  chars.forEach((ch, i) => {
    if (ch === '\n') return void cols.push([])
    let c = cols[cols.length - 1]
    if (c.length && (c.length + 1) * step > maxH && !NO_START.has(ch)) {
      c = []
      cols.push(c)
    }
    c.push({ ch, emph: emph[i] })
  })
  const height = Math.max(...cols.map((c) => c.length * step)) - (st.letterSpacing * size)
  const width = cols.length * colW
  return { cols, step, colW, width, height }
}

const cache = new Map<string, TextLayout>()
let fontEpoch = 0
/** 字型載入完成後呼叫，讓量測重新計算 */
export function bumpFontEpoch() {
  fontEpoch++
  cache.clear()
}

export function layoutText(layer: TextLayer, text: string, W: number, H: number, m: Measurer): TextLayout {
  const st = layer.style
  if (layer.arc) return layoutArc(layer, text, W, H, m)
  const key = [fontEpoch, text, st.font, st.weight, st.size, st.letterSpacing, st.lineHeight, st.scaleX, st.scaleY, st.align, st.italic, layer.boxW, layer.boxH, W, H, layer.vertical, JSON.stringify(layer.emphasis ?? []), effectPad(st, 100)].join('|')
  const hit = cache.get(key)
  if (hit) return hit
  const chars = graphemes(text)
  const emph = emphasisMap(chars, layer)
  const boxW = layer.boxW * W
  const boxH = layer.boxH * H

  const fits = (size: number) => {
    const pad = effectPad(st, size) * 2
    if (layer.vertical) {
      const v = layoutVertical(layer, chars, emph, m, size, boxH - pad)
      return v.width <= boxW - pad && v.height <= boxH - pad
    }
    const l = layoutAt(layer, chars, emph, m, size, boxW - pad)
    // 單一個太長的英文字也要縮小
    return l.width <= boxW - pad + 0.5 && l.height <= boxH - pad
  }
  const search = (ok: (n: number) => boolean) => {
    if (ok(st.size)) return st.size
    let lo = 6
    let hi = st.size
    for (let k = 0; k < 14; k++) {
      const mid = (lo + hi) / 2
      if (ok(mid)) lo = mid
      else hi = mid
    }
    return lo
  }
  let size = search(fits)
  // 不換行時字級若相差不多（≥ 80%），保持一行比較好讀
  let wrapW = (n: number) => boxW - effectPad(st, n) * 2
  if (!layer.vertical) {
    const oneLine = (n: number) => {
      const pad = effectPad(st, n) * 2
      const l = layoutAt(layer, chars, emph, m, n, Infinity)
      return l.width <= boxW - pad + 0.5 && l.height <= boxH - pad
    }
    const multi = layoutAt(layer, chars, emph, m, size, wrapW(size)).lines.length
    const hard = chars.filter((c) => c === '\n').length + 1
    if (multi > hard) {
      const s1 = search(oneLine)
      if (s1 >= size * 0.8) {
        size = s1
        wrapW = () => Infinity
      }
    }
  }
  const pad = effectPad(st, size)
  const glyphs: Glyph[] = []
  let out: TextLayout
  if (layer.vertical) {
    const v = layoutVertical(layer, chars, emph, m, size, boxH - pad * 2)
    let gi = 0
    v.cols.forEach((col, ci) => {
      const x = v.width / 2 - v.colW * (ci + 0.5)
      col.forEach((c, ri) => {
        glyphs.push({ ch: c.ch, x, y: -v.height / 2 + v.step * ri + size / 2, w: size, h: size, i: gi++, line: ci, emph: c.emph, scale: 1 })
      })
    })
    out = { size, glyphs, width: v.width, height: v.height, pad, lines: v.cols.length, font: fontString(st, size) }
  } else {
    const l = layoutAt(layer, chars, emph, m, size, wrapW(size))
    let y = -l.height / 2
    let gi = 0
    l.lines.forEach((line, li) => {
      const lw = l.widths[li]
      let x = st.align === 'left' ? -l.width / 2 : st.align === 'right' ? l.width / 2 - lw : -lw / 2
      const rowH = l.heights[li]
      for (const c of line) {
        const cw = c.w - l.spacing * c.scale
        glyphs.push({ ch: c.ch, x: x + cw / 2, y: y + rowH / 2, w: cw, h: size * c.scale, i: gi++, line: li, emph: c.emph, scale: c.scale })
        x += c.w
      }
      y += rowH
    })
    out = { size, glyphs, width: l.width, height: l.height, pad, lines: l.lines.length, font: fontString(st, size) }
  }
  if (cache.size > 600) cache.clear()
  cache.set(key, out)
  return out
}

/** 文字圓環／螺旋：每個字沿著圓排列並轉向圓心外側 */
function layoutArc(layer: TextLayer, text: string, W: number, H: number, m: Measurer): TextLayout {
  const st = layer.style
  const chars = graphemes(text).filter((c) => c !== '\n')
  const emph = emphasisMap(chars, layer)
  const n = Math.max(1, chars.length)
  const arc = layer.arc ?? 360
  const R0 = Math.min(layer.boxW * W, layer.boxH * H) / 2
  const turns = layer.spiral ? 2 : 1
  // 字級：讓字剛好排滿弧長
  const avgR = layer.spiral ? R0 * 0.68 : R0
  let size = Math.min(st.size, ((2 * Math.PI * avgR * (arc / 360) * turns) / n) * 0.92, R0 * 0.4)
  const pad = effectPad(st, size)
  const R = R0 - pad - size / 2
  size = Math.min(size, ((2 * Math.PI * Math.max(R, 1) * (arc / 360) * turns) / n) * 0.92)
  m.font = fontString(st, size)
  const glyphs: Glyph[] = chars.map((ch, i) => {
    const f = n === 1 ? 0.5 : i / (arc >= 360 ? n : n - 1)
    // 整圈從正上方開始順時針；半圈以上方為中心左右展開
    const a = arc >= 360 ? -90 + f * 360 * turns : -90 - arc / 2 + f * arc
    const rr = layer.spiral ? R * (1 - f * 0.62) : R
    const rad = (a * Math.PI) / 180
    return { ch, x: Math.cos(rad) * rr, y: Math.sin(rad) * rr, w: m.measureText(ch).width, h: size, i, line: 0, emph: emph[i], scale: 1, r: a + 90 }
  })
  return { size, glyphs, width: R0 * 2 - pad * 2, height: R0 * 2 - pad * 2, pad, lines: 1, font: fontString(st, size) }
}

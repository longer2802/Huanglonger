import { describe, expect, it } from 'vitest'
import { defaultDesign, sanitizeDesign } from '../../src/flags/model'
import { flagSVG } from '../../src/flags/render'
import { dataUrlBytes } from '../../src/flags/image'

describe('旗幟', () => {
  it('使用者文字會被跳脫，不會注入 SVG／HTML', () => {
    const d = defaultDesign()
    d.layers = [{ kind: 'text', id: 't', text: '<script>alert(1)</script>"&', x: 0.5, y: 0.5, size: 0.2 }]
    const svg = flagSVG(d)
    expect(svg).not.toContain('<script>')
    expect(svg).toContain('&lt;script&gt;')
    expect(svg).toContain('&quot;&amp;')
  })
  it('圖片只接受點陣 data URL，外部網址或 SVG 會被忽略', () => {
    const d = defaultDesign()
    d.layers = [{ kind: 'image', id: 'i', asset: 'a1', x: 0.5, y: 0.5, size: 0.5 }]
    expect(flagSVG(d, { a1: 'https://evil.example/x.png' })).not.toContain('evil')
    expect(flagSVG(d, { a1: 'data:image/svg+xml;base64,PHN2Zz4=' })).not.toContain('svg+xml')
    expect(flagSVG(d, { a1: 'data:image/png;base64,iVBORw0KGgo=' })).toContain('data:image/png;base64,iVBORw0KGgo=')
  })
  it('顏色只接受 HEX，惡意字串被替換', () => {
    const d = defaultDesign()
    d.colors = ['red" onload="x', '#26766B']
    const clean = sanitizeDesign(d)
    expect(clean.colors).toEqual(['#26766B'])
  })
  it('sanitizeDesign 修正不合法的值與數量', () => {
    const bad = { shape: 'hexagon', bg: 'xxx', colors: 'no', pole: 'gold', layers: Array.from({ length: 20 }, () => ({ kind: 'text', text: 'x'.repeat(100), x: 9, y: -3, size: 99 })) }
    const c = sanitizeDesign(bad)
    expect(c.shape).toBe('swallowtail')
    expect(c.layers).toHaveLength(8)
    expect(c.layers[0].text).toHaveLength(24)
    expect(c.layers[0].x).toBe(1)
    expect(c.layers[0].y).toBe(0)
    expect(c.layers[0].size).toBe(1.6) // 上限 1.6（橫長的手繪需要超過旗面高度）
  })
  it('六種形狀都能產生 SVG', () => {
    for (const shape of ['rect', 'square', 'triangle', 'swallowtail', 'shield', 'badge'] as const) {
      expect(flagSVG({ ...defaultDesign(), shape })).toMatch(/^<svg [^>]+>.*<\/svg>$/)
    }
  })
  it('data URL 位元組計算', () => {
    expect(dataUrlBytes('data:image/png;base64,AAAA')).toBe(3)
    expect(dataUrlBytes('data:image/png;base64,AAA=')).toBe(2)
  })
})

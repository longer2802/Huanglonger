import { describe, expect, it } from 'vitest'
import { graphemes, layoutText } from '../src/engine/layout'
import { estimateCues, mergeWithNext, smartSplit, splitCue } from '../src/engine/subtitles'
import { counterText } from '../src/engine/color'
import { parseSubtitles, toSRT, toVTT } from '../src/export/text'
import { frameCount, frameTime } from '../src/export/frames'
import { TEMPLATES, applyTemplate, findNumberToken, getTemplate, mainText, newProject, parseNumber, resizeProject } from '../src/templates'
import type { TextLayer } from '../src/engine/types'

/** 假的量字工具：全形字寬 = 字級，半形 = 0.55 字級（測試不需要真的瀏覽器） */
const measurer = {
  font: '',
  measureText(t: string) {
    const size = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 10)
    let w = 0
    for (const c of t) w += /[\x20-\x7e]/.test(c) ? size * 0.55 : size
    return { width: w }
  },
}

describe('templates', () => {
  it('has at least 60 distinct templates with unique ids and numbers', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(60)
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length)
    expect(new Set(TEMPLATES.map((t) => t.no)).size).toBe(TEMPLATES.length)
    expect(new Set(TEMPLATES.map((t) => t.name)).size).toBe(TEMPLATES.length)
  })
  it('has 10 per original category (the opening series is extra) and the phase-1 templates', () => {
    const by = new Map<string, number>()
    for (const t of TEMPLATES) by.set(t.category, (by.get(t.category) ?? 0) + 1)
    for (const [c, n] of by) if (c !== 'opening') expect(n).toBe(10)
    const names = ['台灣綜藝爆字', '彩虹立體彈跳', '漫畫爆炸登場', '復古紅色招牌', '黑底機械翻牌', '多層文字殘影', '日系極簡排版', '電影預告標題', '店家公休印章', '咖啡廳動態菜單', '商務簡報揭幕', '動態數字成長']
    for (const n of names) expect(TEMPLATES.some((t) => t.name === n)).toBe(true)
  })
  it('switching templates keeps the user text (acceptance #2)', () => {
    let p = newProject({ text: '週末限定' })
    for (const t of TEMPLATES) {
      p = applyTemplate(p, t)
      expect(mainText(p)).toBe('週末限定')
    }
  })
  it('emphasises the number token (acceptance #3)', () => {
    expect(findNumberToken('30週，做出100個App')).toBe('100個App')
    expect(findNumberToken('限量50份')).toBe('50份')
    expect(findNumberToken('沒有數字')).toBeNull()
    const p = newProject({ text: '30週，做出100個App', templateId: getTemplate('tw-variety-burst').id })
    const main = p.layers.find((l) => l.kind === 'text') as TextLayer
    const em = main.emphasis?.find((e) => e.match === '100個App')
    expect(em).toBeTruthy()
    expect(em!.scale).toBeGreaterThan(1)
    expect(em!.anim).toBe('slam')
  })
  it('parses numbers for counter mode', () => {
    expect(parseNumber('營收成長 35%')).toMatchObject({ value: 35, suffix: '%' })
    expect(parseNumber('NT$1,280')).toMatchObject({ value: 1280, prefix: 'NT$', thousands: true })
  })
  it('resizing 9:16 → 16:9 keeps every layer inside the frame (acceptance #9)', () => {
    for (const t of TEMPLATES) {
      const p = resizeProject(newProject({ text: '今晚吃火鍋！', templateId: t.id }), 1920, 1080, '16:9')
      for (const l of p.layers) {
        expect(l.x).toBeGreaterThanOrEqual(0)
        expect(l.x).toBeLessThanOrEqual(1)
        expect(l.y).toBeGreaterThanOrEqual(0)
        expect(l.y).toBeLessThanOrEqual(1)
      }
    }
  })
})

describe('layout', () => {
  it('splits graphemes without breaking emoji', () => {
    expect(graphemes('火鍋👨‍👩‍👧')).toEqual(['火', '鍋', '👨‍👩‍👧'])
  })
  it('auto-fits long text inside the box (acceptance #4)', () => {
    const p = newProject({ text: '這是一段非常非常長的文字，用來測試自動縮放是否能完整放進畫面裡面，不會被裁切。'.repeat(3) })
    const l = p.layers.find((x) => x.kind === 'text') as TextLayer
    const lay = layoutText(l, mainText(p), p.width, p.height, measurer)
    expect(lay.width).toBeLessThanOrEqual(l.boxW * p.width + 1)
    expect(lay.height).toBeLessThanOrEqual(l.boxH * p.height + 1)
    expect(lay.glyphs.length).toBe(graphemes(mainText(p)).length)
  })
  it('does not start a line with closing punctuation', () => {
    const p = newProject({ text: '今天天氣很好，我們一起去吃火鍋吧！好不好？可以嗎？' })
    const l = p.layers.find((x) => x.kind === 'text') as TextLayer
    const lay = layoutText({ ...l, boxW: 0.35 }, mainText(p), p.width, p.height, measurer)
    const firsts = new Map<number, string>()
    for (const g of lay.glyphs) if (!firsts.has(g.line)) firsts.set(g.line, g.ch)
    for (const c of firsts.values()) expect('，。！？').not.toContain(c)
  })
})

describe('export timing', () => {
  it('3 s at 30 fps is 90 frames (acceptance #6)', () => {
    expect(frameCount(3000, 30)).toBe(90)
    expect(frameCount(3000, 15)).toBe(45)
    expect(frameCount(1000, 24)).toBe(24)
  })
  it('holds or loops after the end', () => {
    const p = newProject({})
    expect(frameTime({ ...p, duration: 3000, loop: false }, 120, 30)).toBe(3000)
    expect(frameTime({ ...p, duration: 3000, loop: true }, 120, 30)).toBe(1000)
  })
  it('formats counters', () => {
    const c = { from: 0, to: 1280, decimals: 0, thousands: true, prefix: 'NT$', suffix: '', duration: 1000, ease: 'linear' as const }
    expect(counterText(c, 5000)).toBe('NT$1,280')
    expect(counterText(c, 0)).toBe('NT$0')
  })
})

describe('subtitles (acceptance #10)', () => {
  const srt = `1
00:00:00,000 --> 00:00:01,500
大家好

2
00:00:01,600 --> 00:00:03,200
今天分享三個技巧
`
  it('parses SRT and VTT', () => {
    const cues = parseSubtitles(srt)
    expect(cues).toHaveLength(2)
    expect(cues[1]).toMatchObject({ start: 1600, end: 3200, text: '今天分享三個技巧' })
    const vtt = parseSubtitles(toVTT(cues))
    expect(vtt.map((c) => [c.start, c.end, c.text])).toEqual(cues.map((c) => [c.start, c.end, c.text]))
  })
  it('round-trips SRT', () => {
    const cues = parseSubtitles(srt)
    expect(parseSubtitles(toSRT(cues)).map((c) => c.text)).toEqual(['大家好', '今天分享三個技巧'])
    expect(toSRT(cues)).toContain('00:00:01,600 --> 00:00:03,200')
  })
  it('splits text smartly and estimates increasing times', () => {
    const lines = smartSplit('大家好，今天要分享三個小技巧。第一個是早點睡覺，第二個是多喝水！', 10)
    expect(lines.every((l) => [...l].length <= 10)).toBe(true)
    const cues = estimateCues(lines)
    for (let i = 1; i < cues.length; i++) expect(cues[i].start).toBeGreaterThanOrEqual(cues[i - 1].end)
  })
  it('merges and splits cues', () => {
    const cues = parseSubtitles(srt)
    const merged = mergeWithNext(cues, cues[0].id)
    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({ start: 0, end: 3200 })
    const split = splitCue(merged, merged[0].id)
    expect(split).toHaveLength(2)
    expect(split[0].end).toBeLessThanOrEqual(split[1].start)
  })
})

describe('brand kit', () => {
  it('recolours text, strokes and background without touching layout', async () => {
    const { applyBrand } = await import('../src/store/brand')
    const p = newProject({ text: '新品上市', templateId: 'tw-variety-burst' })
    const b = { id: 'b', name: 'T', primary: '#112233', secondary: '#445566', text: '#FFFFFF', bg: '#000000' }
    const q = applyBrand(p, b)
    const t = q.layers.find((l) => l.kind === 'text') as TextLayer
    const t0 = p.layers.find((l) => l.kind === 'text') as TextLayer
    expect(t.style.fill).toEqual({ type: 'solid', color: '#FFFFFF' })
    if (t.style.strokes?.length) expect(t.style.strokes[0].color).toBe('#112233')
    expect([t.x, t.y, t.boxW, t.anim]).toEqual([t0.x, t0.y, t0.boxW, t0.anim])
    expect(mainText(q)).toBe('新品上市')
  })
})

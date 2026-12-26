import { describe, expect, it } from 'vitest'
import { autoCues, KITS, KIT_ORDER, resolveCue, SFX_INFO, soundEvents, soundKey } from '../src/audio/design'
import { SYNTHS } from '../src/audio/sfx'
import { BGM } from '../src/audio/bgm'
import { timing } from '../src/engine/anim'
import type { TextLayer } from '../src/engine/types'
import { applyTemplate, CATEGORIES, getTemplate, mainText, newProject, TEMPLATES } from '../src/templates'
import { applyLayout, LAYOUTS } from '../src/templates/layout'

describe('音效設計', () => {
  it('every sfx id has a synth and a label; every bgm style exists', () => {
    for (const id of Object.keys(SFX_INFO)) expect(typeof SYNTHS[id as keyof typeof SYNTHS]).toBe('function')
    for (const k of KIT_ORDER) expect(KITS[k].bgm === 'none' || !!BGM[KITS[k].bgm as keyof typeof BGM]).toBe(true)
  })

  it('every template comes with sound that plays inside the clip', () => {
    for (const def of TEMPLATES) {
      const p = newProject({ templateId: def.id })
      expect(p.sound, def.id).toBeDefined()
      expect(p.sound!.enabled).toBe(true)
      const ev = soundEvents(p)
      expect(ev.length, `${def.id} 應該至少有一個音效`).toBeGreaterThan(0)
      for (const e of ev) {
        expect(e.t).toBeGreaterThanOrEqual(0)
        expect(e.t).toBeLessThan(p.duration)
      }
      // 綁定圖層的音效都指到真的圖層
      for (const c of p.sound!.cues) if (c.layer) expect(p.layers.some((l) => l.id === c.layer), def.id).toBe(true)
    }
  })

  it('slam hits land on the impact frame, not at the start', () => {
    const p = newProject({ templateId: 'mega-slam', text: '重砸' })
    const main = p.layers.find((l) => l.kind === 'text' && l.role === 'main') as TextLayer
    const tm = timing(main.anim, 2, 1, p.duration - main.start)
    const hit = p.sound!.cues.find((c) => c.layer === main.id && c.on === 'enter')!
    const t = resolveCue(hit, p)[0].t
    expect(t).toBeGreaterThan(main.start + tm.enterStart + tm.enterDur * 0.5)
  })

  it('per-character cues follow the stagger and are capped', () => {
    const p = newProject({ templateId: 'typewriter', text: '一二三四五' })
    const c = p.sound!.cues.find((x) => x.on === 'chars')!
    const ev = resolveCue(c, p)
    expect(ev.length).toBe(5)
    expect(ev[1].t - ev[0].t).toBeGreaterThan(0)
    const long = newProject({ templateId: 'typewriter', text: '字'.repeat(120) })
    const c2 = long.sound!.cues.find((x) => x.on === 'chars')!
    expect(resolveCue(c2, long).length).toBeLessThanOrEqual(40)
  })

  it('switching kits changes the sound for the same animation', () => {
    const p = newProject({ templateId: 'mega-slam' })
    const a = autoCues(p, 'variety').map((c) => c.sfx)
    const b = autoCues(p, 'cute').map((c) => c.sfx)
    expect(a).toContain('impact')
    expect(b).toContain('boing')
  })

  it('sound follows the layer when the layer moves in time', () => {
    const p = newProject({ templateId: 'mega-slam' })
    const k1 = soundKey(p)
    const moved = { ...p, layers: p.layers.map((l) => ({ ...l, start: l.start + 500 })) }
    const t1 = soundEvents(p)[0].t
    const t2 = soundEvents(moved)[0].t
    expect(t2 - t1).toBeCloseTo(500, 0)
    expect(soundKey(moved)).not.toBe(k1)
    expect(soundEvents({ ...p, sound: { ...p.sound!, enabled: false } })).toEqual([])
  })

  it('hidden or deleted layers stay silent', () => {
    const p = newProject({ templateId: 'mega-slam' })
    const hidden = { ...p, layers: p.layers.map((l) => ({ ...l, visible: false })) }
    const unbound = p.sound!.cues.filter((c) => !c.layer).length
    expect(soundEvents(hidden).length).toBe(unbound)
    expect(resolveCue({ id: 'x', sfx: 'pop', gain: 1, layer: 'gone', on: 'enter' }, p)).toEqual([])
  })
})

describe('片頭模板', () => {
  it('has the opening category with at least 24 templates and unique numbers', () => {
    expect(CATEGORIES[0].key).toBe('opening')
    const op = TEMPLATES.filter((t) => t.category === 'opening')
    expect(op.length).toBeGreaterThanOrEqual(24)
    expect(new Set(TEMPLATES.map((t) => t.no)).size).toBe(TEMPLATES.length)
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length)
  })

  it('title and subtitle split keeps both lines when switching templates', () => {
    const p = newProject({ templateId: 'op-vlog-day', text: '週末散步\nDAY 3' })
    const parts = p.layers.filter((l): l is TextLayer => l.kind === 'text' && l.role === 'main')
    expect(parts.map((l) => l.text)).toEqual(['週末散步', 'DAY 3'])
    expect(mainText(p)).toBe('週末散步\nDAY 3')
    const q = applyTemplate(p, getTemplate('op-fitness'))
    expect(mainText(q)).toBe('週末散步\nDAY 3')
    const r = applyTemplate(q, getTemplate('mega-slam'))
    expect(mainText(r)).toBe('週末散步\nDAY 3')
  })

  it('an empty subtitle makes no sound', () => {
    const p = newProject({ templateId: 'op-tech-unbox', text: '只有標題' })
    const rest = p.layers.find((l) => l.kind === 'text' && l.part === 'rest')!
    expect(soundEvents(p).length).toBeGreaterThan(0)
    expect(p.sound!.cues.filter((c) => c.layer === rest.id).flatMap((c) => resolveCue(c, p))).toEqual([])
  })
})

describe('一鍵排版', () => {
  it('moves the whole group and keeps it on screen', () => {
    const p = newProject({ templateId: 'op-podcast', text: '標題\n副標' })
    for (const { key } of LAYOUTS) {
      const q = applyLayout(p, key)
      expect(q.layers.length).toBe(p.layers.length)
      for (const l of q.layers) {
        expect(l.y).toBeGreaterThanOrEqual(0)
        expect(l.y).toBeLessThanOrEqual(1)
        expect(l.x).toBeGreaterThanOrEqual(0)
        expect(l.x).toBeLessThanOrEqual(1)
      }
    }
    const low = applyLayout(p, 'lower')
    const title = (x: typeof p) => x.layers.find((l) => l.kind === 'text' && l.part === 'first')!
    expect(title(low).y).toBeGreaterThan(title(p).y)
    const left = applyLayout(p, 'left')
    expect((title(left) as TextLayer).style.align).toBe('left')
    // 音效綁定圖層 id，排版後還是同一組
    expect(left.sound).toBe(p.sound)
  })
})

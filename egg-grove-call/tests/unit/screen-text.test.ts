import { describe, expect, it } from 'vitest'
import { DISPLAY_TEXT_DEFAULT, lines, normalizeDisplayText, pick, themeVars, THEMES } from '../../src/lib/screenText'

describe('看板文字與變化', () => {
  it('同一個號碼在每台裝置挑到同一個標題；不同號碼會換', () => {
    const l = ['請取餐', '您的餐點好了', '熱騰騰上桌囉']
    expect(pick(l, 8)).toBe(pick(l, 8))
    const seen = new Set(Array.from({ length: 30 }, (_, i) => pick(l, i)))
    expect(seen.size).toBe(3)
  })
  it('隨機配色會在不同號碼換色，且都是內建配色', () => {
    const all = new Set(Array.from({ length: 30 }, (_, i) => themeVars('random', i)['--color-cream']))
    expect(all.size).toBeGreaterThan(1)
    for (const c of all) expect(Object.values(THEMES).some((t) => t.vars['--color-cream'] === c)).toBe(true)
  })
  it('空的標題清單回到預設、大小有上下限', () => {
    const v = normalizeDisplayText({ callLabels: ['  '], numberSize: 999, theme: 'x' as never })
    expect(v.callLabels).toEqual(DISPLAY_TEXT_DEFAULT.callLabels)
    expect(v.numberSize).toBe(130)
    expect(v.theme).toBe('forest')
  })
  it('一行一則，去掉空白行', () => {
    expect(lines('請取餐\n\n  好囉 \n')).toEqual(['請取餐', '好囉'])
  })
})

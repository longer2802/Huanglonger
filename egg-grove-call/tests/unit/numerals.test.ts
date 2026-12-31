import { describe, expect, it } from 'vitest'
import { announceClips, keypad, numberClips, pad3, speechText, toChinese } from '../../src/lib/numerals'

describe('中文讀音', () => {
  it('規格表列的讀音', () => {
    const t: [number, string][] = [[1, '一'], [10, '十'], [11, '十一'], [20, '二十'], [58, '五十八'], [100, '一百'], [101, '一百零一'], [110, '一百一十'], [123, '一百二十三'], [999, '九百九十九'], [105, '一百零五'], [200, '二百'], [210, '二百一十'], [305, '三百零五']]
    for (const [n, s] of t) expect(toChinese(n), String(n)).toBe(s)
  })
  it('001～999 全部可以轉換，且沒有「零」結尾、沒有連續零、百位數十位為 1 時讀「一十」', () => {
    for (let n = 1; n <= 999; n++) {
      const s = toChinese(n)
      expect(s).not.toMatch(/零$|零零/)
      if (n >= 100 && Math.floor(n / 10) % 10 === 1) expect(s).toContain('一十')
      if (n < 100 && n >= 10 && n < 20) expect(s.startsWith('十')).toBe(true)
    }
  })
  it('超出範圍會報錯', () => {
    expect(() => toChinese(0)).toThrow()
    expect(() => toChinese(1000)).toThrow()
  })
  it('三位數顯示', () => {
    expect([1, 8, 58, 123].map(pad3)).toEqual(['001', '008', '058', '123'])
  })
  it('錄音片段組合：058、105', () => {
    expect(announceClips(58)).toEqual(['intro', 'd5', 'ten', 'd8', 'hao', 'outro'])
    expect(announceClips(105)).toEqual(['intro', 'd1', 'hundred', 'd0', 'd5', 'hao', 'outro'])
    expect(numberClips(110)).toEqual(['d1', 'hundred', 'd1', 'ten'])
  })
  it('播報文案', () => {
    expect(speechText('叮咚！{number}號，您的餐點已經完成，可以過來取餐囉！', 58)).toBe('叮咚！五十八號，您的餐點已經完成，可以過來取餐囉！')
    expect(speechText('{number}號，您的餐點好了，可以過來取餐囉！', 101)).toBe('一百零一號，您的餐點好了，可以過來取餐囉！')
    expect(speechText('請取餐', 7)).toBe('七號，請取餐')
  })
  it('數字鍵盤', () => {
    let s = ''
    for (const k of ['0', '5', '8']) s = keypad(s, k)
    expect(s).toBe('58')
    expect(keypad('123', '4')).toBe('123')
    expect(keypad('12', 'back')).toBe('1')
    expect(keypad('12', 'clear')).toBe('')
  })
})

import { showNo } from '../../src/lib/numerals'
describe('畫面顯示位數', () => {
  it('1～99 兩碼，100 以上三碼', () => {
    expect([showNo(1), showNo(9), showNo(58), showNo(99), showNo(100), showNo(999)]).toEqual(['01', '09', '58', '99', '100', '999'])
  })
})

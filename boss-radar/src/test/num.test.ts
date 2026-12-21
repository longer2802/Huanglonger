import { describe, expect, it } from 'vitest'
import { chineseToNumber } from '../lib/num'

describe('中文口語金額', () => {
  it.each([
    ['三千五', 3500], ['一萬兩千', 12000], ['兩萬三', 23000], ['一千零五十', 1050], ['一萬八', 18000], ['四千五', 4500],
    ['兩萬零五百', 20500], ['三百五', 350], ['十八', 18], ['一百零五', 105], ['九千八百五十', 9850], ['兩百五', 250],
    ['2萬2', 22000], ['1.8萬', 18000], ['1萬8千', 18000], ['5k', 5000], ['18500', 18500], ['壹萬貳仟', 12000], ['十二萬', 120000],
  ])('%s = %d', (s, n) => expect(chineseToNumber(s)).toBe(n))
  it('非數字', () => {
    expect(chineseToNumber('營收')).toBeNull()
    expect(chineseToNumber('')).toBeNull()
  })
})

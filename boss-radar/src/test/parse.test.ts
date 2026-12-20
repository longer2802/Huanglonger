import { describe, expect, it } from 'vitest'
import { chineseToNumber, findNumbers, parseEntry } from '../lib/parse'

const TODAY = new Date(2026, 4, 20) // 2026-05-20

describe('chineseToNumber 中文數字', () => {
  it.each([
    ['一萬八', 18000],
    ['四千五', 4500],
    ['一萬八千', 18000],
    ['一萬八千五百', 18500],
    ['兩萬', 20000],
    ['兩萬零五百', 20500],
    ['五千', 5000],
    ['三百五', 350],
    ['十八', 18],
    ['十', 10],
    ['一百零五', 105],
    ['六千二百', 6200],
    ['2萬2', 22000],
    ['1.8萬', 18000],
    ['1萬8千', 18000],
    ['5k', 5000],
    ['18500', 18500],
    ['壹萬貳仟', 12000],
    ['十二萬', 120000],
  ])('%s → %d', (s, n) => {
    expect(chineseToNumber(s)).toBe(n)
  })

  it('非數字回傳 null', () => {
    expect(chineseToNumber('營收')).toBeNull()
    expect(chineseToNumber('')).toBeNull()
  })
})

describe('findNumbers', () => {
  it('支援千分位、全形數字與元', () => {
    expect(findNumbers('18,500元 ６２００塊').map((h) => h.value)).toEqual([18500, 6200])
  })
})

describe('parseEntry 一句話記帳', () => {
  it.each([
    ['今天營收 18500 進貨 6200', 18500, 6200],
    ['今天賣 22000 叫貨 5500', 22000, 5500],
    ['營收一萬八 進貨四千五', 18000, 4500],
    ['營業額2萬2，成本7千', 22000, 7000],
    ['進貨 4800 營收 16000', 16000, 4800],
    ['收入1.5萬 補貨3200元', 15000, 3200],
    ['今天業績 $19,800 採購 $6,100', 19800, 6100],
    ['賣了一萬二千三百 買料三千', 12300, 3000],
  ])('%s', (s, rev, pur) => {
    const r = parseEntry(s, TODAY)
    expect(r.revenue).toBe(rev)
    expect(r.purchase).toBe(pur)
    expect(r.date).toBeNull()
  })

  it('沒有關鍵字：第一個數字是營收、第二個是進貨', () => {
    expect(parseEntry('18500 6200', TODAY)).toMatchObject({ revenue: 18500, purchase: 6200 })
  })

  it('只講營收', () => {
    expect(parseEntry('今天營收一萬五', TODAY)).toMatchObject({ revenue: 15000, purchase: null })
  })

  it('只講進貨', () => {
    expect(parseEntry('叫貨 5500', TODAY)).toMatchObject({ revenue: null, purchase: 5500 })
  })

  it('昨天／前天', () => {
    expect(parseEntry('昨天營收 12000 進貨 4000', TODAY).date).toBe('2026-05-19')
    expect(parseEntry('前天賣 9000', TODAY).date).toBe('2026-05-18')
  })

  it('M/D 與 N號 日期不會被當成金額', () => {
    expect(parseEntry('5/3 營收 15000 進貨 5000', TODAY)).toEqual({ revenue: 15000, purchase: 5000, date: '2026-05-03' })
    expect(parseEntry('12號 賣 8000 叫貨 2000', TODAY)).toEqual({ revenue: 8000, purchase: 2000, date: '2026-05-12' })
    expect(parseEntry('十二號營收九千', TODAY)).toMatchObject({ revenue: 9000, date: '2026-05-12' })
  })

  it('空字串', () => {
    expect(parseEntry('', TODAY)).toEqual({ revenue: null, purchase: null, date: null })
  })
})

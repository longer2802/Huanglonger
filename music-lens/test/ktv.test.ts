import { describe, expect, it } from 'vitest'
import { applyCache, needsTranslation, nextBatch } from '@/lib/ktv'

const texts = ['L0', 'L1', '', 'L3', 'L4', '♪', 'L6', 'L7']
const none: (string | undefined)[] = texts.map(() => undefined)

describe('KTV 翻譯排程', () => {
  it('空行、符號不用翻', () => {
    expect(needsTranslation('')).toBe(false)
    expect(needsTranslation('♪')).toBe(false)
    expect(needsTranslation('Hello')).toBe(true)
  })
  it('從目前這句開始，先往後、再回頭補前面', () => {
    expect(nextBatch(texts, none, 4, 10)).toEqual([4, 6, 7, 3, 1, 0])
  })
  it('一批的數量有上限', () => {
    expect(nextBatch(texts, none, 4, 3)).toEqual([4, 6, 7])
  })
  it('已翻好（含翻不好的空字串）不再翻', () => {
    const done = [...none]
    done[4] = '中文'
    done[6] = ''
    expect(nextBatch(texts, done, 4, 10)).toEqual([7, 3, 1, 0])
  })
  it('還沒開始唱（-1）從第一句開始', () => {
    expect(nextBatch(texts, none, -1, 2)).toEqual([0, 1])
  })
  it('同一批不重複送相同的句子（副歌）', () => {
    expect(nextBatch(['A', 'B', 'A', 'C'], [undefined, undefined, undefined, undefined], 0, 10)).toEqual([0, 1, 3])
  })
  it('全部翻好時回傳空陣列', () => {
    expect(nextBatch(texts, texts.map(() => 'x'), 3, 16)).toEqual([])
  })
  it('快取一行對一行填回，不改順序，不覆蓋已有翻譯', () => {
    const out = applyCache(['A', 'B', 'A', 'C'], [undefined, '已有', undefined, undefined], { A: '甲', B: '乙', C: '' })
    expect(out).toEqual(['甲', '已有', '甲', ''])
  })
})

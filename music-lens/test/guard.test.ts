import { describe, expect, it } from 'vitest'
import { cleanTranslation } from '@/lib/translateGuard'

describe('翻譯檢查', () => {
  it('中文旁的半形標點改全形', () => {
    expect(cleanTranslation('Living in the world agree', '生活在世界中,各方同意')).toBe('生活在世界中，各方同意')
    expect(cleanTranslation('Is it you?', '是你嗎?')).toBe('是你嗎？')
  })
  it('正常翻譯保留', () => {
    expect(cleanTranslation("Don't let go of my hand", '不要放開我的手')).toBe('不要放開我的手')
    expect(cleanTranslation('I love you', 'I 愛你')).toBe('I 愛你')
  })
  it('擋掉實機出現的亂碼', () => {
    expect(cleanTranslation('Looking through my head', 'undergone seized for不安裝運局局長資料積極步驟.6% on襴 Equipment Nagorno不喜歡151 prospect後')).toBe('')
    expect(cleanTranslation('Looking through my head', '廷往積極步驟後效率第七章切實有效的 1996/31 bribery後 fill後監督機制後')).toBe('')
  })
  it('擋掉沒有中文、重複字', () => {
    expect(cleanTranslation('hello', 'hello hello')).toBe('')
    expect(cleanTranslation('dream', '夢夢夢夢夢')).toBe('')
  })
})

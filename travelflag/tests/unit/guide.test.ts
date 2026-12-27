import { describe, expect, it } from 'vitest'
import { buildGuide, cleanText, estimateSeconds, parseSections, sectionKind, splitSentences, type Article } from '../../src/services/guide'
import { chunk } from '../../src/services/speech'
import { looksSimplified } from '../../src/services/opencc'

describe('文字清理與分句', () => {
  it('移除註腳與讀音括號', () => {
    expect(cleanText('赤崁樓[1]（臺語：Tshiah-khám-lâu）是古蹟[註 2]。', 'zh')).toBe('赤崁樓是古蹟。')
    expect(cleanText('Tokyo Tower (Japanese: 東京タワー) is a tower.[3]', 'en')).toBe('Tokyo Tower (Japanese: 東京タワー) is a tower.')
  })
  it('中文分句不切斷', () => {
    expect(splitSentences('第一句。第二句！第三句？', 'zh')).toEqual(['第一句。', '第二句！', '第三句？'])
    expect(splitSentences('「引號句。」後面。', 'zh')).toEqual(['「引號句。」', '後面。'])
  })
  it('英文分句避開縮寫與小數', () => {
    expect(splitSentences('It is 332.9 m tall. St. Paul visited. Done.', 'en')).toEqual(['It is 332.9 m tall.', 'St. Paul visited.', 'Done.'])
  })
  it('朗讀切塊不超過上限', () => {
    const long = '這是一段很長的句子，'.repeat(40) + '結束。'
    const parts = chunk(long, 180)
    expect(parts.every((p) => p.length <= 180)).toBe(true)
    expect(parts.join('')).toBe(long)
  })
  it('簡體偵測', () => {
    expect(looksSimplified('这是一个关于历史的说明，这里们说过国家')).toBe(true)
    expect(looksSimplified('這是一個關於歷史的說明')).toBe(false)
  })
})

/** 測試用假文章（test fixture），格式同 Wikipedia extracts API 的 explaintext＋exsectionformat=wiki */
const FIXTURE: Article = {
  title: '測試樓',
  wiki: 'zh',
  url: 'https://zh.wikipedia.org/wiki/test',
  retrievedAt: 0,
  extract: [
    '測試樓是一座測試用建築。它位於測試市。這段是導言的第三句。',
    '== 歷史 ==',
    '測試樓最早建於測試年代。後來經過多次整修。',
    '=== 早期 ===',
    '早期的測試樓規模較小。',
    '== 建築特色 ==',
    '建築採用測試風格。屋頂有測試裝飾。',
    '== 參考資料 ==',
    '某某書，第 12 頁。',
    '== 外部連結 ==',
    '官方網站。',
  ].join('\n'),
}

describe('導覽整理（擷取式，不新增內容）', () => {
  it('解析章節並略過參考資料、外部連結', () => {
    const s = parseSections(FIXTURE.extract)
    expect(s.map((x) => x.heading)).toEqual(['', '歷史', '早期', '建築特色'])
  })
  it('章節類型', () => {
    expect(sectionKind('歷史')).toBe('history')
    expect(sectionKind('Architecture')).toBe('feature')
    expect(sectionKind('')).toBe('intro')
    expect(sectionKind('早期', 'history')).toBe('history')
  })
  it('快速認識只用導言＋開場；每一句都來自原文', () => {
    const g = buildGuide(FIXTURE, 'zh-TW', 'quick', { distance: 120 })
    expect(g.segments).toHaveLength(1)
    expect(g.segments[0].text.startsWith('這裡是測試樓。距離你大約 120 公尺。')).toBe(true)
    const body = g.segments[0].text.replace('這裡是測試樓。距離你大約 120 公尺。', '')
    for (const sent of splitSentences(body, 'zh')) expect(FIXTURE.extract).toContain(sent)
    expect(g.license).toBe('CC BY-SA 4.0')
  })
  it('標準導覽依序包含歷史與特色，不含參考資料', () => {
    const g = buildGuide(FIXTURE, 'zh-TW', 'standard')
    const kinds = g.segments.map((s) => s.kind)
    expect(kinds).toEqual(['intro', 'history', 'feature'])
    const all = g.segments.map((s) => s.text).join('')
    expect(all).not.toContain('第 12 頁')
    expect(all).not.toContain('官方網站')
  })
  it('原文不足時導覽變短，不補內容', () => {
    const g = buildGuide(FIXTURE, 'zh-TW', 'deep')
    expect(g.estSeconds).toBeLessThan(300)
  })
  it('時間估算', () => {
    expect(estimateSeconds(460, 'zh-TW')).toBe(100)
    expect(estimateSeconds(1400, 'en-US', 1.4)).toBe(71)
  })
})

import { splitSentences as split2, cleanText as clean2 } from '../../src/services/guide'
import { groupTrips } from '../../src/stats/passport'
import { GUIDE_LANGS } from '../../src/lib/types'
describe('韓文導覽與旅行次數', () => {
  it('提供繁中、英文、日文、韓文四種導覽語言', () => {
    expect(GUIDE_LANGS.map((l) => l.code)).toEqual(['zh-TW', 'en-US', 'ja-JP', 'ko-KR'])
  })
  it('韓文以空格分詞、依句號分句、換行轉空格', () => {
    expect(split2('경복궁은 조선의 궁궐이다. 1395년에 지어졌다.', 'ko')).toEqual(['경복궁은 조선의 궁궐이다.', '1395년에 지어졌다.'])
    expect(clean2('서울의\n궁궐', 'ko')).toBe('서울의 궁궐')
  })
  it('插旗日期相隔超過 2 天才算新的一趟', () => {
    expect(groupTrips(['2025-01-01', '2025-01-03', '2025-01-10', '2025-01-10'])).toEqual([['2025-01-01', '2025-01-03'], ['2025-01-10']])
  })
})

import { describe, expect, it } from 'vitest'
import { alignSnippet } from '@/lib/align'
import { parseLrc } from '@/lib/lrc'
import { readIncoming } from '@/lib/incoming'

const { lines } = parseLrc(`[00:01.00]This is for all my ladies who don't get hyped enough
[00:05.00]If you've been done wrong, then this your song
[00:09.00]Turn it up, turn it up
[00:13.00]Hello hello
[00:17.00]Turn it up, turn it up
[00:21.00]我們一起唱這首歌`)

describe('歌詞片段對準', () => {
  it('完全相同', () => expect(alignSnippet(lines, "If you've been done wrong, then this your song")).toBe(1))
  it('大小寫、標點、括號不同', () => expect(alignSnippet(lines, 'this is for ALL my ladies who dont get hyped enough (hey, ladies)')).toBe(0))
  it('多行片段取最後一行', () => expect(alignSnippet(lines, "This is for all my ladies\nIf you've been done wrong, then this your song")).toBe(1))
  it('副歌重複時用前一行分辨', () => expect(alignSnippet(lines, 'Hello hello\nTurn it up, turn it up')).toBe(4))
  it('中文逐字比對', () => expect(alignSnippet(lines, '我們一起唱這首歌')).toBe(5))
  it('對不上回傳 -1', () => {
    expect(alignSnippet(lines, 'completely unrelated words here')).toBe(-1)
    expect(alignSnippet(lines, '')).toBe(-1)
  })
})

describe('捷徑回傳歌詞片段', () => {
  it('第一行歌名 by 歌手，其餘為片段', () => {
    const r = readIncoming('?from=shortcut&result=' + encodeURIComponent('THIS IS FOR by TWICE\nTurn it up, turn it up'))
    expect(r).toEqual({ title: 'THIS IS FOR', artist: 'TWICE', snippet: 'Turn it up, turn it up', from: 'shortcut' })
  })
  it('沒有片段時不帶 snippet', () => {
    expect(readIncoming('?from=shortcut&result=' + encodeURIComponent('晴天 by 周杰倫'))).toEqual({ title: '晴天', artist: '周杰倫', from: 'shortcut' })
  })
})

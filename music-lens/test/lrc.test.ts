import { describe, expect, it } from 'vitest'
import { findLineIndex, findWordIndex, formatTime, parseClock, parseLrc, parsePlain, toBilingualLrc } from '@/lib/lrc'
import { DEMO_LRC } from '@/lib/demo'

describe('LRC 解析', () => {
  it('解析標準時間標籤與 metadata', () => {
    const r = parseLrc('[ti:測試]\n[ar:某人]\n[00:01.50]hello\n[00:03.20]world')
    expect(r.meta.title).toBe('測試')
    expect(r.meta.artist).toBe('某人')
    expect(r.lines.map((l) => [l.time, l.text])).toEqual([
      [1.5, 'hello'],
      [3.2, 'world'],
    ])
  })
  it('支援三位毫秒與冒號分隔', () => {
    const r = parseLrc('[01:02.345]a\n[01:03:50]b')
    expect(r.lines[0].time).toBeCloseTo(62.345)
    expect(r.lines[1].time).toBeCloseTo(63.5)
  })
  it('同一行多個時間標籤會展開並排序', () => {
    const r = parseLrc('[00:10.00][00:30.00]chorus\n[00:20.00]verse')
    expect(r.lines.map((l) => l.text)).toEqual(['chorus', 'verse', 'chorus'])
  })
  it('雙語 LRC：同時間第二行視為翻譯', () => {
    const r = parseLrc('[00:01.00]Hello\n[00:01.00]你好\n[00:02.00]Bye\n[00:02.00]再見')
    expect(r.lines).toHaveLength(2)
    expect(r.lines[0].translation).toBe('你好')
    expect(r.lines[1].translation).toBe('再見')
  })
  it('[offset:+500] 讓歌詞提前 0.5 秒', () => {
    const r = parseLrc('[offset:+500]\n[00:02.00]x')
    expect(r.lines[0].time).toBeCloseTo(1.5)
  })
  it('逐字時間只在來源提供時啟用', () => {
    const r = parseLrc('[00:01.00]<00:01.00>Hel<00:01.40>lo <00:01.80>you')
    expect(r.hasWordTiming).toBe(true)
    expect(r.lines[0].text).toBe('Hello you')
    expect(r.lines[0].words?.map((w) => w.text)).toEqual(['Hel', 'lo ', 'you'])
    expect(findWordIndex(r.lines[0].words, 1.5)).toBe(1)
    expect(parseLrc('[00:01.00]plain').hasWordTiming).toBe(false)
  })
  it('忽略無效行，空行保留為間奏', () => {
    const r = parseLrc('garbage\n[xx:yy]bad\n[00:05.00]\n[00:06.00]ok')
    expect(r.lines.map((l) => l.text)).toEqual(['', 'ok'])
  })
  it('純文字歌詞沒有時間', () => {
    const p = parsePlain('a\n\nb\r\nc')
    expect(p.map((l) => l.text)).toEqual(['a', 'b', 'c'])
    expect(Number.isNaN(p[0].time)).toBe(true)
  })
  it('輸出雙語 LRC 後可再解析回相同內容', () => {
    const r = parseLrc(DEMO_LRC)
    const again = parseLrc(toBilingualLrc(r.lines, r.meta))
    expect(again.lines.map((l) => [l.time, l.text, l.translation])).toEqual(r.lines.map((l) => [l.time, l.text, l.translation]))
  })
  it('示範歌曲每句都有翻譯', () => {
    const r = parseLrc(DEMO_LRC)
    expect(r.lines.filter((l) => l.text).every((l) => l.translation)).toBe(true)
  })
})

describe('時間工具', () => {
  it('二分搜尋目前歌詞', () => {
    const lines = [{ time: 1 }, { time: 3 }, { time: 5 }]
    expect(findLineIndex(lines, 0.5)).toBe(-1)
    expect(findLineIndex(lines, 1)).toBe(0)
    expect(findLineIndex(lines, 4.9)).toBe(1)
    expect(findLineIndex(lines, 99)).toBe(2)
    expect(findLineIndex([], 1)).toBe(-1)
  })
  it('parseClock 與 formatTime', () => {
    expect(parseClock('1:23')).toBe(83)
    expect(parseClock('02:32')).toBe(152)
    expect(parseClock('1:02:03')).toBe(3723)
    expect(parseClock('abc')).toBeNaN()
    expect(formatTime(83.9)).toBe('1:23')
    expect(formatTime(-1)).toBe('0:00')
  })
})

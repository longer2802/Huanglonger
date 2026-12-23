import { describe, expect, it } from 'vitest'
import { parseLrc } from '@/lib/lrc'
import { detectSections, nextSection, whereAmI } from '@/lib/structure'

// 自寫測試歌詞：主歌1 → 副歌 → 主歌2 → 副歌 → 副歌
const { lines } = parseLrc(`[00:10.00]走在清晨的街上
[00:15.00]風吹過熟悉的窗
[00:20.00]不應該 讓你走
[00:25.00]不應該 放開手
[00:30.00]夜裡的燈還亮著
[00:35.00]你的杯子還放著
[00:40.00]不應該 讓你走
[00:45.00]不應該 放開手
[00:50.00]
[00:55.00]不應該 讓你走
[01:00.00]不應該 放開手`)

describe('主歌／副歌偵測', () => {
  const secs = detectSections(lines)
  it('重複的連續句是副歌，中間是主歌', () => {
    expect(secs.map((s) => `${s.kind}@${s.time}`)).toEqual(['verse@10', 'chorus@20', 'verse@30', 'chorus@40', 'chorus@55'])
  })
  it('不在副歌時，按副歌跳到時間最近的那一次', () => {
    expect(nextSection(secs, 'chorus', 4, 31)?.section.time).toBe(40)
    expect(nextSection(secs, 'chorus', 0, 11)?.section.time).toBe(20)
  })
  it('已在副歌時，再按跳到下一次副歌，最後一次再回到第一次', () => {
    expect(nextSection(secs, 'chorus', 2, 21)).toMatchObject({ n: 2, total: 3 })
    expect(nextSection(secs, 'chorus', 6, 41)?.section.time).toBe(55)
    expect(nextSection(secs, 'chorus', 9, 56)?.section.time).toBe(20)
  })
  it('主歌同樣可循環', () => {
    expect(nextSection(secs, 'verse', 0, 11)?.section.time).toBe(30)
    expect(nextSection(secs, 'verse', 7, 46)?.section.time).toBe(30)
  })
  it('顯示目前在第幾段', () => {
    expect(whereAmI(secs, 7)).toEqual({ kind: 'chorus', n: 2, total: 3 })
    expect(whereAmI(secs, 5)).toEqual({ kind: 'verse', n: 2, total: 2 })
  })
  it('沒有重複的歌詞不分段', () => {
    expect(detectSections(parseLrc('[00:01.00]一\n[00:02.00]二二\n[00:03.00]三三\n[00:04.00]四四\n[00:05.00]五五').lines)).toEqual([])
  })
})

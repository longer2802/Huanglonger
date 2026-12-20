import { describe, expect, it } from 'vitest'
import { fromCSV, fromJSON, sampleData, settingsFor, toCSV, toJSON, emptyData } from '../lib/store'

describe('備份匯出匯入', () => {
  it('JSON 來回一致', () => {
    const d = sampleData(new Date(2026, 4, 20))
    const back = fromJSON(toJSON(d))
    expect(back.entries).toEqual(d.entries)
    expect(back.months).toEqual(d.months)
    expect(back.sample).toBe(false)
  })

  it('CSV 來回一致（含逗號備註）', () => {
    const d = { ...emptyData(), entries: [{ id: 'a', date: '2026-05-01', revenue: 1000, purchase: 300, note: '雨天,人少' }] }
    const rows = fromCSV(toCSV(d))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ date: '2026-05-01', revenue: 1000, purchase: 300, note: '雨天,人少' })
  })

  it('壞檔丟錯', () => {
    expect(() => fromJSON('{"foo":1}')).toThrow()
    expect(() => fromCSV('hello')).toThrow()
  })

  it('新月份沿用上個月設定', () => {
    const d = sampleData(new Date(2026, 4, 20))
    expect(settingsFor(d, '2026-06').rent).toBe(28000)
  })

  it('範例資料只到昨天且為匿名範例', () => {
    const d = sampleData(new Date(2026, 4, 20))
    expect(d.entries.every((e) => e.date < '2026-05-20')).toBe(true)
    expect(d.sample).toBe(true)
  })
})

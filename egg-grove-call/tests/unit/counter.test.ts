import { describe, expect, it } from 'vitest'
import { applyCall, freshCounter, newCycle, rollDay, suggestNext } from '../../src/lib/counter'
import { boardView, dailyStats, nextToPlay } from '../../src/lib/queue'
import { businessDate, hoursStatus, waitLevel } from '../../src/lib/time'
import { DEFAULT_HOURS } from '../../src/lib/time'
import type { CallEvent, CounterState } from '../../src/lib/types'

const o = { specificUpdatesCounter: false, now: 1 }
function run(c: CounterState, ...steps: [Parameters<typeof applyCall>[1], number | null][]) {
  const out: number[] = []
  for (const [k, n] of steps) {
    const r = applyCall(c, k, n, o)
    if (!r.ok) throw new Error(r.error)
    out.push(r.number); c = r.counter
  }
  return { c, out }
}

describe('叫號計數器', () => {
  it('下一號跳過今日已叫出的號碼', () => {
    const { c, out } = run(freshCounter('d', 51, 0), ['next', null], ['specific', 53], ['specific', 55], ['specific', 52], ['next', null], ['next', null], ['next', null])
    expect(out).toEqual([51, 53, 55, 52, 54, 56, 57])
    expect(c.lastNumber).toBe(57)
  })
  it('指定叫號預設不更新連續計數器；設定開啟才往前推', () => {
    const a = applyCall(freshCounter('d', 1, 0), 'specific', 80, o)
    expect(a.ok && a.counter.lastNumber).toBe(0)
    const b = applyCall(freshCounter('d', 1, 0), 'specific', 80, { ...o, specificUpdatesCounter: true })
    expect(b.ok && b.counter.lastNumber).toBe(80)
  })
  it('重新叫號只產生新事件，不改計數器', () => {
    const { c } = run(freshCounter('d', 1, 0), ['next', null], ['next', null])
    const r = applyCall(c, 'recall', 1, o)
    expect(r.ok && r.recall).toBe(true)
    expect(r.ok && r.counter.lastNumber).toBe(2)
    expect(r.ok && r.sequence).toBe(3)
  })
  it('到 999 不自動循環，要確認後開新一輪', () => {
    let c = freshCounter('d', 998, 0)
    c = run(c, ['next', null], ['next', null]).c
    expect(suggestNext(c)).toBeNull()
    expect(applyCall(c, 'next', null, o)).toEqual({ ok: false, error: 'reached-max' })
    c = newCycle(c, 1, 2)
    expect(applyCall(c, 'next', null, o).ok && c.cycle).toBe(2)
  })
  it('換日自動重新計號，流水序號不歸零', () => {
    const c = run(freshCounter('2026-12-30', 1, 0), ['next', null], ['next', null]).c
    const d = rollDay(c, '2026-12-31', 1, 5)
    expect(d.lastNumber).toBe(0)
    expect(d.lastSeq).toBe(2)
    expect(rollDay(c, '2026-12-30', 1, 5)).toBe(c)
  })
  it('號碼範圍檢查', () => {
    expect(applyCall(freshCounter('d', 1, 0), 'specific', 0, o).ok).toBe(false)
    expect(applyCall(freshCounter('d', 1, 0), 'specific', 1000, o).ok).toBe(false)
  })
})

const ev = (seq: number, n: number, status: CallEvent['status'], extra: Partial<CallEvent> = {}): CallEvent => ({
  eventId: String(seq), storeId: 's', businessDate: 'd', cycle: 1, sequence: seq, number: n, type: 'next', createdAt: 1000, createdBy: 'u', status, retryCount: 0, ...extra,
})

describe('播報佇列', () => {
  it('一次一筆、依序；有其他裝置在播就等待', () => {
    expect(nextToPlay([ev(1, 1, 'completed'), ev(2, 2, 'pending'), ev(3, 3, 'pending')], 2000, 60000, null, false, 'me').play?.number).toBe(2)
    const r = nextToPlay([ev(1, 1, 'playing', { playedBy: 'other', startedAt: 1900 }), ev(2, 2, 'pending')], 2000, 60000, null, false, 'me')
    expect(r.play).toBeNull()
    expect(r.busy).toBe(true)
  })
  it('自己重新整理前播到一半的那筆會放回佇列', () => {
    const r = nextToPlay([ev(1, 1, 'playing', { playedBy: 'me', startedAt: 1900 })], 2000, 60000, null, false, 'me')
    expect(r.stuck.map((e) => e.number)).toEqual([1])
  })
  it('過期不播；暫停時不播；恢復後重新計算過期時間', () => {
    expect(nextToPlay([ev(1, 1, 'pending')], 500_000, 180_000, null, false, 'me').expire).toHaveLength(1)
    expect(nextToPlay([ev(1, 1, 'pending')], 2000, 180_000, null, true, 'me').play).toBeNull()
    expect(nextToPlay([ev(1, 1, 'pending')], 500_000, 180_000, 450_000, false, 'me').play?.number).toBe(1)
  })
  it('看板主號碼與正在播報一致：051 播放中時不會先顯示 053', () => {
    const events = [ev(1, 51, 'playing', { startedAt: 1 }), ev(2, 52, 'pending'), ev(3, 53, 'pending')]
    const pick = { a: { number: 51, cycle: 1, firstCalledAt: 1, lastCalledAt: 1, recallCount: 0, status: 'waiting' as const }, b: { number: 52, cycle: 1, firstCalledAt: 2, lastCalledAt: 2, recallCount: 0, status: 'waiting' as const } }
    const b = boardView(events, pick, 1, true)
    expect(b.current).toBe(51)
    expect(b.speaking).toBe(true)
    expect(b.waiting).toEqual([])
    expect(b.queued).toBe(2)
    // 沒有主要播報裝置：直接顯示最新叫號
    expect(boardView(events, pick, 1, false).current).toBe(51)
  })
  it('完成取餐後從看板移除', () => {
    const events = [ev(1, 1, 'completed'), ev(2, 2, 'completed')]
    const p = { a: { number: 1, cycle: 1, firstCalledAt: 1, lastCalledAt: 1, recallCount: 0, status: 'picked' as const }, b: { number: 2, cycle: 1, firstCalledAt: 2, lastCalledAt: 2, recallCount: 0, status: 'waiting' as const } }
    expect(boardView(events, p, 1, true)).toMatchObject({ current: 2, waiting: [] })
  })
  it('每日統計區分叫號事件、號碼數與完成取餐', () => {
    const events = [ev(1, 1, 'completed'), ev(2, 1, 'completed', { type: 'recall' }), ev(3, 2, 'cancelled')]
    const p = { a: { number: 1, cycle: 1, firstCalledAt: 0, lastCalledAt: 1, recallCount: 1, status: 'picked' as const, pickedAt: 60000 } }
    expect(dailyStats(events, p)).toMatchObject({ callEvents: 2, distinctNumbers: 1, picked: 1, recalls: 1, cancelled: 1, avgWaitMs: 60000 })
  })
})

describe('時間', () => {
  it('營業日以台北時區計算', () => {
    expect(businessDate(Date.parse('2026-12-31T16:30:00Z'))).toBe('2027-01-01')
  })
  it('預設營業時間：星期三公休、假日到 13:30', () => {
    expect(hoursStatus(Date.parse('2026-12-30T01:00:00Z'), DEFAULT_HOURS).label).toContain('公休')
    expect(hoursStatus(Date.parse('2027-01-02T05:00:00Z'), DEFAULT_HOURS)).toMatchObject({ open: true })
    expect(hoursStatus(Date.parse('2027-01-01T04:00:00Z'), DEFAULT_HOURS)).toMatchObject({ open: false })
  })
  it('等待時間顏色', () => {
    expect([60_000, 200_000, 400_000].map((x) => waitLevel(x, 3, 5))).toEqual(['ok', 'warn', 'alert'])
  })
})

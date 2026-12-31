// 叫號計數器的純函式：在 Transaction 裡執行，多支手機同時按也不會重複或覆蓋。
import { MAX_NO, pad3, validNo } from './numerals'
import type { CounterState } from './types'

export function freshCounter(date: string, startNumber: number, now: number, lastSeq = 0, cycle = 1): CounterState {
  return { businessDate: date, lastSeq, lastNumber: startNumber - 1, cycle, called: {}, startNumber, open: true, paused: false, pausedAt: null, resumedAt: null, updatedAt: now }
}

/** 換日：營業日不同就自動重新計號（流水序號不歸零） */
export function rollDay(c: CounterState | null, date: string, startNumber: number, now: number): CounterState {
  if (!c) return freshCounter(date, startNumber, now)
  if (c.businessDate === date) return c
  return freshCounter(date, startNumber, now, c.lastSeq, 1)
}

export function isCalled(c: CounterState, n: number): boolean {
  return !!c.called?.[pad3(n)]
}

/** 下一號的建議值：從連續計數器往後找，跳過今日本輪已叫出的號碼；到 999 回傳 null */
export function suggestNext(c: CounterState): number | null {
  for (let n = Math.max(1, c.lastNumber + 1); n <= MAX_NO; n++) if (!isCalled(c, n)) return n
  return null
}

export type Kind = 'next' | 'specific' | 'recall' | 'previous'
export type Outcome =
  | { ok: true; counter: CounterState; number: number; sequence: number; recall: boolean }
  | { ok: false; error: 'reached-max' | 'invalid-number' }

/**
 * 叫號：
 * - next：連續計數器往後找下一個沒叫過的號碼
 * - specific：指定號碼；只有設定允許時才更新連續計數器（而且只往前推）
 * - recall：重新叫號（只產生新的播報事件，不改計數器、不新增待取餐）
 * - previous：上一號＝重叫「目前連續計數器的號碼」的前一號，不改計數器
 */
export function applyCall(c: CounterState, kind: Kind, n: number | null, opt: { specificUpdatesCounter: boolean; now: number }): Outcome {
  let number: number
  if (kind === 'next') {
    const s = suggestNext(c)
    if (s === null) return { ok: false, error: 'reached-max' }
    number = s
  } else {
    if (!validNo(n)) return { ok: false, error: 'invalid-number' }
    number = n
  }
  // 本輪已叫過的號碼再叫一次＝重新叫號：不新增待取餐、不改計數器
  const recall = kind !== 'next' && isCalled(c, number)
  const called = { ...(c.called ?? {}), [pad3(number)]: true as const }
  let lastNumber = c.lastNumber
  if (kind === 'next') lastNumber = number
  if (kind === 'specific' && opt.specificUpdatesCounter && number > lastNumber) lastNumber = number
  const sequence = c.lastSeq + 1
  return { ok: true, number, sequence, recall, counter: { ...c, lastSeq: sequence, lastNumber, called, open: true, updatedAt: opt.now } }
}

/** 到 999 後，店員確認才從起始號碼開始新的一輪 */
export function newCycle(c: CounterState, startNumber: number, now: number): CounterState {
  return { ...c, cycle: c.cycle + 1, lastNumber: startNumber - 1, startNumber, called: {}, updatedAt: now }
}

export const seqKey = (seq: number) => String(seq).padStart(10, '0')
export const pendingKey = (cycle: number, n: number) => `c${cycle}_${pad3(n)}`

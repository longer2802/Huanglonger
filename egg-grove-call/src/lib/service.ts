// 叫號服務：遙控器、看板、測試共用。所有會互相競爭的寫入都走 Transaction。
import type { Db } from '../backend/types'
import { applyCall, newCycle, pendingKey, rollDay, seqKey, type Kind } from './counter'
import { P } from './paths'
import { businessDate } from './time'
import type { CallEvent, CounterState, PendingPickup, PrimaryLease, StoreSettings } from './types'

export type CallErrorCode = 'reached-max' | 'invalid-number' | 'not-called' | 'offline' | 'not-pending' | 'denied' | 'failed'
export class CallError extends Error {
  code: CallErrorCode
  constructor(code: CallErrorCode, msg: string) { super(msg); this.code = code }
}

export const LEASE_MS = 20_000

export interface CallResult { number: number; sequence: number; eventKey: string; recall: boolean; date: string }

export function createService(db: Db, storeId: string) {
  const p = P(storeId)

  async function call(kind: Kind, n: number | null, by: string, s: Pick<StoreSettings, 'startNumber' | 'specificUpdatesCounter'>): Promise<CallResult> {
    const now = db.now()
    const date = businessDate(now)
    let out: ReturnType<typeof applyCall> | null = null
    const tx = await db.transaction<CounterState>(p.counter, (cur) => {
      const base = rollDay(cur, date, s.startNumber, now)
      const r = applyCall(base, kind, n, { specificUpdatesCounter: s.specificUpdatesCounter, now })
      out = r
      return r.ok ? r.counter : undefined
    })
    const r = out as ReturnType<typeof applyCall> | null
    if (!r) throw new CallError('failed', '叫號失敗')
    if (!r.ok) throw new CallError(r.error, r.error === 'reached-max' ? '已經叫到 999 號，請確認是否從頭開始' : '號碼需在 001～999 之間')
    if (!tx.committed || !tx.value) throw new CallError('failed', '叫號沒有寫入，請再試一次')
    const c = tx.value
    const key = seqKey(r.sequence)
    const ev: CallEvent = {
      eventId: key, storeId, businessDate: date, cycle: c.cycle, sequence: r.sequence, number: r.number,
      type: r.recall ? 'recall' : kind, createdAt: now, createdBy: by, status: 'pending',
      startedAt: null, completedAt: null, retryCount: 0, playedBy: null, receivedAt: null, reason: null,
    }
    await db.set(p.event(date, key), ev)
    // 待取餐：同一號碼重新叫號只更新時間與次數，不新增一筆
    await db.transaction<PendingPickup>(p.pickup(date, pendingKey(c.cycle, r.number)), (cur) =>
      cur
        ? { ...cur, lastCalledAt: now, recallCount: cur.recallCount + 1, status: 'waiting', pickedAt: null }
        : { number: r.number, cycle: c.cycle, firstCalledAt: now, lastCalledAt: now, recallCount: 0, status: 'waiting', pickedAt: null })
    return { number: r.number, sequence: r.sequence, eventKey: key, recall: r.recall, date }
  }

  /** 取消尚未播放的叫號 */
  async function cancel(date: string, key: string, reason = 'cancelled-by-staff') {
    const r = await db.transaction<CallEvent>(p.event(date, key), (cur) =>
      cur && cur.status === 'pending' ? { ...cur, status: 'cancelled', reason, completedAt: db.now() } : undefined)
    if (!r.committed) throw new CallError('not-pending', '這筆已經在播或播完，無法取消')
  }

  async function clearQueue(date: string, events: CallEvent[]) {
    let n = 0
    for (const e of events) if (e.status === 'pending') { try { await cancel(date, e.eventId, 'queue-cleared'); n++ } catch { /* 剛好開始播 */ } }
    return n
  }

  async function setPicked(date: string, cycle: number, num: number, picked: boolean) {
    await db.transaction<PendingPickup>(p.pickup(date, pendingKey(cycle, num)), (cur) =>
      cur ? { ...cur, status: picked ? 'picked' : 'waiting', pickedAt: picked ? db.now() : null } : undefined)
  }

  async function mutateCounter(fn: (c: CounterState) => CounterState, startNumber: number) {
    const now = db.now()
    const date = businessDate(now)
    const r = await db.transaction<CounterState>(p.counter, (cur) => fn(rollDay(cur, date, startNumber, now)))
    if (!r.committed) throw new CallError('failed', '更新失敗')
    return r.value!
  }
  const pause = (startNumber: number) => mutateCounter((c) => ({ ...c, paused: true, pausedAt: db.now(), updatedAt: db.now() }), startNumber)
  const resume = (startNumber: number) => mutateCounter((c) => ({ ...c, paused: false, resumedAt: db.now(), updatedAt: db.now() }), startNumber)
  const setOpen = (open: boolean, startNumber: number) => mutateCounter((c) => ({ ...c, open, updatedAt: db.now() }), startNumber)
  /** 每日重新開始／手動重置：開新一輪，歷史事件與待取餐紀錄全部保留 */
  const restart = (startNumber: number) => mutateCounter((c) => newCycle(c, startNumber, db.now()), startNumber)

  // ── 看板 ──
  /** 主要播報裝置租約：沒有人持有或心跳過期才可接手 */
  async function claimPrimary(deviceId: string, uid: string, force = false) {
    const now = db.now()
    const r = await db.transaction<PrimaryLease>(p.primary, (cur) =>
      force || !cur || cur.deviceId === deviceId || now - cur.heartbeatAt > LEASE_MS ? { deviceId, uid, heartbeatAt: now } : undefined)
    return r.committed
  }
  /** 播放前搶下這筆事件：只有還是 pending 才會成功，兩台看板不會同時播同一筆 */
  async function startPlaying(date: string, key: string, deviceId: string) {
    const now = db.now()
    const r = await db.transaction<CallEvent>(p.event(date, key), (cur) =>
      cur && cur.status === 'pending' ? { ...cur, status: 'playing', startedAt: now, playedBy: deviceId, receivedAt: cur.receivedAt ?? now } : undefined)
    return r.committed
  }
  async function finish(date: string, key: string, ok: boolean, reason: string | null, retry = 0) {
    await db.update(p.event(date, key), { status: ok ? 'completed' : 'failed', completedAt: db.now(), reason, retryCount: retry })
  }
  async function markReceived(date: string, key: string) {
    await db.update(p.event(date, key), { receivedAt: db.now() })
  }
  async function expire(date: string, key: string) {
    await db.transaction<CallEvent>(p.event(date, key), (cur) =>
      cur && cur.status === 'pending' ? { ...cur, status: 'cancelled', reason: 'expired', completedAt: db.now() } : undefined)
  }

  return { call, cancel, clearQueue, setPicked, pause, resume, setOpen, restart, claimPrimary, startPlaying, finish, markReceived, expire, paths: p }
}
export type Service = ReturnType<typeof createService>

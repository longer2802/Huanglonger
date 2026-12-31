// 看板端的佇列判斷（純函式）
import type { CallEvent, PendingPickup, PrimaryLease } from './types'
import { LEASE_MS } from './service'
import { hourOf } from './time'

export const sortEvents = (o: Record<string, CallEvent> | null | undefined): CallEvent[] =>
  Object.values(o ?? {}).filter((e) => e && typeof e.sequence === 'number').sort((a, b) => a.sequence - b.sequence)

/**
 * 下一筆要播的事件：依流水序號，一次一筆。
 * - 有 playing 中的事件就等它播完（除非它的播放裝置已經不是主裝置／卡住太久）
 * - 太舊的 pending（例如斷線恢復後才送達）不播，標成過期，避免突然大量播報
 */
export function nextToPlay(events: CallEvent[], now: number, staleMs: number, resumedAt: number | null | undefined, paused: boolean, me: string) {
  const expire: CallEvent[] = []
  const stuck: CallEvent[] = []
  let play: CallEvent | null = null
  let busy = false
  for (const e of events) {
    if (e.status === 'playing') {
      // 自己重新整理前正在播的那筆，或卡住超過 60 秒：視為中斷，重新排入
      if (e.playedBy === me || now - (e.startedAt ?? 0) > 60_000) stuck.push(e)
      else busy = true
    }
  }
  if (paused) return { play, expire, stuck, busy }
  const ref = Math.max(resumedAt ?? 0, 0)
  for (const e of events) {
    if (e.status !== 'pending') continue
    if (now - Math.max(e.createdAt, ref) > staleMs) { expire.push(e); continue }
    if (!play && !busy) play = e
  }
  return { play, expire, stuck, busy }
}

export function leaseAlive(l: PrimaryLease | null | undefined, now: number) {
  return !!l && now - l.heartbeatAt <= LEASE_MS
}

/**
 * 看板畫面：主號碼＝正在播的那筆；沒有在播就顯示最近一筆播完／失敗的。
 * 沒有主要播報裝置在線時，直接顯示最新的叫號（靜音）。
 */
export function boardView(events: CallEvent[], pickups: Record<string, PendingPickup> | null | undefined, cycle: number, primaryAlive: boolean) {
  const live = events.filter((e) => e.cycle === cycle && e.status !== 'cancelled')
  const playing = live.find((e) => e.status === 'playing') ?? null
  const done = [...live].reverse().find((e) => e.status === 'completed' || e.status === 'failed') ?? null
  const latest = live.at(-1) ?? null
  const cur = playing ?? (primaryAlive ? done : latest) ?? done
  const current = cur?.number ?? null
  // 已經播報過（或沒有主裝置時已叫出）的號碼；還在佇列裡沒輪到的先不顯示
  const announced = new Set(live.filter((e) => !primaryAlive || e.status !== 'pending').map((e) => e.number))
  const waiting = Object.values(pickups ?? {})
    .filter((x) => x.cycle === cycle && x.status === 'waiting' && x.number !== current && announced.has(x.number))
    .sort((a, b) => b.lastCalledAt - a.lastCalledAt)
    .map((x) => x.number)
  return { current, speaking: !!playing, waiting, queued: live.filter((e) => e.status === 'pending').length }
}

/** 每日統計：明確區分叫號事件、不同號碼、完成取餐，不把叫號次數當成訂單數 */
export function dailyStats(events: CallEvent[], pickups: Record<string, PendingPickup> | null | undefined) {
  const ev = events.filter((e) => e.status !== 'cancelled')
  const ps = Object.values(pickups ?? {})
  const picked = ps.filter((x) => x.status === 'picked' && x.pickedAt)
  const waits = picked.map((x) => x.pickedAt! - x.firstCalledAt).filter((x) => x >= 0)
  const byHour: Record<number, number> = {}
  for (const e of ev) if (e.type !== 'recall') byHour[hourOf(e.createdAt)] = (byHour[hourOf(e.createdAt)] ?? 0) + 1
  return {
    callEvents: ev.length,
    distinctNumbers: ps.length,
    picked: picked.length,
    recalls: ev.filter((e) => e.type === 'recall').length,
    failed: ev.filter((e) => e.status === 'failed').length,
    cancelled: events.length - ev.length,
    avgWaitMs: waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : null,
    byHour,
  }
}

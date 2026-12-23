// 伺服器端（單一執行個體記憶體）額度狀態。限制見 lib/quota.ts 的說明。
import { type QuotaState } from './quota'

const g = globalThis as unknown as { __mlQuota?: QuotaState }
export function getState(): QuotaState {
  if (!g.__mlQuota) g.__mlQuota = { day: '', usedToday: 0, usedTotal: 0, inFlight: 0 }
  return g.__mlQuota
}
export function setState(s: QuotaState) {
  g.__mlQuota = s
}
/** 以台灣時間計算「今天」 */
export const todayTW = (d = new Date()) => new Date(d.getTime() + 8 * 3600_000).toISOString().slice(0, 10)

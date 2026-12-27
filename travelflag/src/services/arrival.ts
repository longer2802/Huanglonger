import { distance } from '../lib/geo'
import type { Attraction } from '../lib/types'

/**
 * 抵達偵測（純函式狀態機，方便測試）：
 * - 進入範圍：距離 ≤ 有效半徑
 * - 離開範圍：距離 > 有效半徑 × 1.4（遲滯，避免在邊界反覆進出）
 * - 冷卻：同一景點通知過後 cooldown 內不再跳出
 * - 精準度：accuracy 大於 max(80, 半徑) 時不判定，提示重新定位
 */
export interface ArrivalState {
  inside: Record<string, true>
  notifiedAt: Record<string, number>
}
export interface ArrivalOpts {
  radius: number // 使用者設定的偵測範圍
  cooldownMs: number
}
export interface ArrivalResult {
  state: ArrivalState
  /** 這次新進入、要跳出資訊卡的景點（依分數排序；多個時給候選清單） */
  arrived: (Attraction & { distance: number })[]
  /** 精準度不足 */
  lowAccuracy: boolean
}

export const emptyArrival = (): ArrivalState => ({ inside: {}, notifiedAt: {} })

export function effectiveRadius(a: Attraction, userRadius: number) {
  // 大型公園、城堡、寺院等可以大一點，但不超過使用者設定的 2.5 倍
  return Math.min(Math.max(userRadius, a.radius ?? 0), userRadius * 2.5)
}

export function step(prev: ArrivalState, pos: { lat: number; lon: number; accuracy: number; at: number }, list: Attraction[], o: ArrivalOpts): ArrivalResult {
  const state: ArrivalState = { inside: { ...prev.inside }, notifiedAt: { ...prev.notifiedAt } }
  if (pos.accuracy > Math.max(80, o.radius)) return { state, arrived: [], lowAccuracy: true }
  const arrived: (Attraction & { distance: number })[] = []
  for (const a of list) {
    const d = distance(pos.lat, pos.lon, a.lat, a.lon)
    const r = effectiveRadius(a, o.radius)
    if (state.inside[a.id]) {
      if (d > r * 1.4) delete state.inside[a.id]
      continue
    }
    if (d <= r) {
      state.inside[a.id] = true
      const last = state.notifiedAt[a.id]
      if (last === undefined || pos.at - last >= o.cooldownMs) {
        state.notifiedAt[a.id] = pos.at
        arrived.push({ ...a, distance: d })
      }
    }
  }
  arrived.sort((x, y) => y.score - x.score)
  return { state, arrived, lowAccuracy: false }
}

export const RADII = [100, 200, 500, 1000, 3000]
export const COOLDOWN_MS = 30 * 60 * 1000

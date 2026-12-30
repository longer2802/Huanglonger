import type { RewardRow } from '../storage/db'

/** 森林養成：獎勵只能靠學習取得，沒有付費、抽卡或任何購買機制 */
export const PLANT_STAGES = [
  { min: 0, name: '種子' },
  { min: 15, name: '發芽' },
  { min: 35, name: '幼苗' },
  { min: 60, name: '小樹' },
  { min: 85, name: '大樹' },
  { min: 100, name: '開花結果' },
] as const

export const PLANT_KINDS = ['榕樹', '櫻花', '楓樹', '樟樹', '油桐花', '蘋果樹'] as const

export function stageOf(growth: number) {
  let i = 0
  PLANT_STAGES.forEach((s, k) => growth >= s.min && (i = k))
  return i
}

export const emptyRewards = (profileId: string): RewardRow => ({ profileId, seeds: 1, sun: 0, water: 0, stars: 0, plants: [], badges: [], decorations: [] })

export interface SessionGain {
  seeds: number
  sun: number
  water: number
  stars: number
}

/** 一局遊戲的獎勵：完成一局得 1 顆種子，答對一題得 1 個陽光，複習答對得水滴，連擊得星星 */
export function gainFor(s: { correct: number; bestStreak: number; total: number; reviewCorrect?: number }): SessionGain {
  return {
    seeds: s.total >= 5 ? 1 : 0,
    sun: s.correct,
    water: (s.reviewCorrect ?? 0) + Math.floor(s.correct / 3),
    stars: s.bestStreak >= 5 ? 2 : s.bestStreak >= 3 ? 1 : 0,
  }
}

export function addGain(r: RewardRow, g: SessionGain): RewardRow {
  return { ...r, seeds: r.seeds + g.seeds, sun: r.sun + g.sun, water: r.water + g.water, stars: r.stars + g.stars }
}

export const WATER_COST = { sun: 2, water: 1, growth: 12 }

/** 種下一顆種子 */
export function plantSeed(r: RewardRow, kind: string, now: number): RewardRow | null {
  if (r.seeds < 1) return null
  return { ...r, seeds: r.seeds - 1, plants: [...r.plants, { id: now.toString(36) + r.plants.length, kind, growth: 0, plantedAt: now }] }
}

/** 照顧植物：用 2 個陽光 + 1 滴水讓植物長大 */
export function nurture(r: RewardRow, plantId: string): RewardRow | null {
  const p = r.plants.find((x) => x.id === plantId)
  if (!p || p.growth >= 100 || r.sun < WATER_COST.sun || r.water < WATER_COST.water) return null
  return {
    ...r,
    sun: r.sun - WATER_COST.sun,
    water: r.water - WATER_COST.water,
    plants: r.plants.map((x) => (x.id === plantId ? { ...x, growth: Math.min(100, x.growth + WATER_COST.growth) } : x)),
  }
}

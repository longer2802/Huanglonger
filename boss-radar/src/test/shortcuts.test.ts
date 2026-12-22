import { describe, expect, it } from 'vitest'
import { simulate, type SimInput } from '../lib/breakeven'
import { applyShortcut, autoLabel, cleanShortcut, loadSim, saveSim, SIM_KEY } from '../lib/shortcuts'

const unit: SimInput = { mode: 'unit', price: 100, unitCost: 40, costRate: 40, fixed: 150000, days: 26, targetProfit: 0 }
const rate: SimInput = { mode: 'rate', price: 120, unitCost: 0, costRate: 38, fixed: 145000, days: 26, targetProfit: 0 }

function mem() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

describe('快捷鍵套用', () => {
  it('每份模式：售價 +5 不改每份成本，兩平下降', () => {
    const n = applyShortcut(unit, 'price', 5)
    expect(n.price).toBe(105)
    expect(n.unitCost).toBe(40)
    const a = simulate(unit), b = simulate(n)
    expect(a.ok && b.ok && b.breakeven < a.breakeven).toBe(true)
  })

  it('成本率模式：售價 +5 時每份食材成本不變，成本率換算、兩平下降', () => {
    const n = applyShortcut(rate, 'price', 5)
    expect(n.price).toBe(125)
    expect(n.costRate).toBeCloseTo((38 * 120) / 125, 2) // 36.48
    expect((n.price * n.costRate) / 100).toBeCloseTo(45.6, 1)
    const a = simulate(rate), b = simulate(n)
    expect(a.ok && b.ok && b.breakeven < a.breakeven).toBe(true)
  })

  it('食材成本 −5% 兩種模式', () => {
    expect(applyShortcut(unit, 'costPct', -5).unitCost).toBe(38)
    expect(applyShortcut(rate, 'costPct', -5).costRate).toBe(36.1)
  })

  it('固定成本、天數、目標利潤有上下限', () => {
    expect(applyShortcut(unit, 'fixed', 30000).fixed).toBe(180000)
    expect(applyShortcut(unit, 'fixed', -999999).fixed).toBe(0)
    expect(applyShortcut(unit, 'days', -2).days).toBe(24)
    expect(applyShortcut({ ...unit, days: 2 }, 'days', -5).days).toBe(1)
    expect(applyShortcut(unit, 'days', 10).days).toBe(31)
    expect(applyShortcut(unit, 'profit', -5000).targetProfit).toBe(0)
    expect(applyShortcut(unit, 'profit', 30000).targetProfit).toBe(30000)
  })

  it('自動命名', () => {
    expect(autoLabel('price', 10)).toBe('售價 +10 元')
    expect(autoLabel('costPct', -3)).toBe('食材成本 −3%')
    expect(autoLabel('fixed', 5000)).toBe('固定成本 +5,000')
  })
})

describe('試算保存', () => {
  it('同一份正式設定：保存試算數字、上一步與自訂快捷鍵', () => {
    const s = mem()
    const base = JSON.stringify(unit)
    saveSim({ custom: [{ id: 'a', label: '雞蛋漲價', kind: 'costPct', amount: 8, custom: true }], base, s: { ...unit, price: 105 }, history: [unit] }, s)
    const st = loadSim(base, s)
    expect(st.s?.price).toBe(105)
    expect(st.history).toHaveLength(1)
    expect(st.custom[0].label).toBe('雞蛋漲價')
  })

  it('正式設定改變：試算重新開始，但自訂快捷鍵保留', () => {
    const s = mem()
    saveSim({ custom: [{ id: 'a', label: 'x', kind: 'price', amount: 3, custom: true }], base: 'old', s: unit, history: [unit] }, s)
    const st = loadSim('new', s)
    expect(st.s).toBeNull()
    expect(st.history).toHaveLength(0)
    expect(st.custom).toHaveLength(1)
  })

  it('壞資料不會讓頁面壞掉', () => {
    const s = mem()
    s.m.set(SIM_KEY, '{not json')
    expect(loadSim('b', s).custom).toEqual([])
    s.m.set(SIM_KEY, JSON.stringify({ custom: [{ id: 1 }, { id: 'z', kind: 'nope', amount: 1 }, { id: 'y', kind: 'days', amount: 0 }], base: 'b', s: { price: 'NaN' } }))
    const st = loadSim('b', s)
    expect(st.custom).toEqual([])
    expect(st.s).toBeNull()
    expect(cleanShortcut({ id: 'k', kind: 'profit', amount: 20000 })?.label).toBe('目標利潤 +20,000')
  })
})

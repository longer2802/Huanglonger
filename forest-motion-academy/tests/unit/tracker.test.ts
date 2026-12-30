import { describe, expect, it } from 'vitest'
import { PlayerTracker } from '../../src/tracking/PlayerTracker'
import { ASPECT, makePose } from './poseFactory'

describe('雙人身分追蹤', () => {
  it('依站位區認定：左邊是玩家一、右邊是玩家二（與偵測陣列順序無關）', () => {
    const tr = new PlayerTracker(2)
    // 陣列順序故意相反
    const ps = tr.update([makePose({ cx: 0.75 }), makePose({ cx: 0.25, U: 0.1 })], ASPECT, 0)
    expect(ps[0].body!.cx).toBeCloseTo(0.25, 1)
    expect(ps[1].body!.cx).toBeCloseTo(0.75, 1)
    expect(ps.every((p) => p.reliable)).toBe(true)
  })
  it('每一影格陣列順序亂跳，玩家 ID 仍穩定', () => {
    const tr = new PlayerTracker(2)
    for (let f = 0; f < 30; f++) {
      const a = makePose({ cx: 0.25 + Math.sin(f / 5) * 0.03 })
      const b = makePose({ cx: 0.75, U: 0.2 })
      const ps = tr.update(f % 2 ? [a, b] : [b, a], ASPECT, f * 33)
      expect(ps[0].body!.cx).toBeLessThan(0.5)
      expect(ps[1].body!.cx).toBeGreaterThan(0.5)
    }
  })
  it('兩人交換位置：身分不跟著交換，兩人都標示「不在站位區」並暫停判定', () => {
    const tr = new PlayerTracker(2)
    let ps = tr.update([makePose({ cx: 0.25 }), makePose({ cx: 0.75, U: 0.12 })], ASPECT, 0)
    // 慢慢交叉走過去（每影格移動一點）
    const steps = 40
    for (let f = 1; f <= steps; f++) {
      const k = f / steps
      // 中途兩人曾經靠很近（重疊），之後交換完成
      ps = tr.update([makePose({ cx: 0.25 + 0.5 * k }), makePose({ cx: 0.75 - 0.5 * k, U: 0.12 })], ASPECT, f * 33)
    }
    expect(ps[0].body!.U).toBeCloseTo(0.16, 2)
    expect(ps[0].body!.cx).toBeGreaterThan(0.5)
    expect(ps[0].status).toBe('outOfZone')
    expect(ps[1].status).toBe('outOfZone')
    expect(ps.some((p) => p.reliable)).toBe(false)
  })
  it('兩人重疊時暫停判定', () => {
    const tr = new PlayerTracker(2)
    tr.update([makePose({ cx: 0.45 }), makePose({ cx: 0.55 })], ASPECT, 0)
    const ps = tr.update([makePose({ cx: 0.47 }), makePose({ cx: 0.53 })], ASPECT, 33)
    expect(ps.map((p) => p.status)).toEqual(['overlap', 'overlap'])
  })
  it('玩家離開畫面後重新進入：依站位區恢復身分', () => {
    const tr = new PlayerTracker(2)
    tr.update([makePose({ cx: 0.25 }), makePose({ cx: 0.75 })], ASPECT, 0)
    let ps = tr.update([makePose({ cx: 0.75 })], ASPECT, 33)
    expect(ps[0].status).toBe('lost')
    expect(ps[1].status).toBe('tracking')
    for (let t = 66; t < 2000; t += 33) ps = tr.update([makePose({ cx: 0.75 })], ASPECT, t)
    ps = tr.update([makePose({ cx: 0.75 }), makePose({ cx: 0.22 })], ASPECT, 2033)
    expect(ps[0].status).toBe('tracking')
    expect(ps[0].body!.cx).toBeLessThan(0.5)
  })
  it('只有一個人站在右邊時，不會被誤認成玩家一', () => {
    const tr = new PlayerTracker(2)
    const ps = tr.update([makePose({ cx: 0.8 })], ASPECT, 0)
    expect(ps[0].status).toBe('lost')
    expect(ps[1].status).toBe('tracking')
  })
  it('部分遮擋（肩膀看不到）時標示信心不足', () => {
    const tr = new PlayerTracker(1)
    tr.update([makePose({})], ASPECT, 0)
    const ps = tr.update([makePose({ hide: [11, 12] })], ASPECT, 33)
    expect(ps[0].status).toBe('lowConfidence')
    expect(ps[0].reliable).toBe(false)
  })
})

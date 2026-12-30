import { describe, expect, it } from 'vitest'
import { layoutTargets, touchedTarget } from '../../src/game-modes/airtap'
import { measureBody } from '../../src/vision/body'
import { ASPECT, makePose } from './poseFactory'

const bounds = { x0: 0, y0: 0.22, x1: 1, y1: 1 }

describe('空中拍答案', () => {
  it('答案在手臂可及範圍內、在畫面與題目區之外、互不重疊', () => {
    for (const U of [0.1, 0.16, 0.22]) {
      const b = measureBody(makePose({ U }), ASPECT)
      const ts = layoutTargets(b, 4, ASPECT, bounds, { x0: 0, x1: 1 })
      for (const t of ts) {
        expect(t.y - t.r).toBeGreaterThanOrEqual(bounds.y0 - 1e-6)
        expect(t.x).toBeGreaterThan(0)
        expect(t.x).toBeLessThan(1)
        const d = Math.hypot(t.x * ASPECT - b.shoulderC.x, t.y - b.shoulderC.y)
        expect(d).toBeLessThan(U * 2.2 + t.r)
      }
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(Math.hypot((ts[i].x - ts[j].x) * ASPECT, ts[i].y - ts[j].y)).toBeGreaterThanOrEqual(ts[i].r + ts[j].r - 1e-6)
    }
  })
  it('雙人時答案不會跑到另一位玩家的區域', () => {
    const b = measureBody(makePose({ cx: 0.4, U: 0.16 }), ASPECT)
    const ts = layoutTargets(b, 4, ASPECT, bounds, { x0: 0, x1: 0.5 })
    expect(ts.every((t) => t.x + t.r / ASPECT <= 0.5 + 1e-6)).toBe(true)
  })
  it('手舉到答案位置時碰撞成立；放下時沒有碰到', () => {
    const b = measureBody(makePose({ armL: 'up' }), ASPECT)
    const hand = b.screenLeft.hand
    const t = [{ x: hand.x / ASPECT, y: hand.y, r: 0.06 }, { x: 0.9, y: 0.3, r: 0.06 }]
    expect(touchedTarget(b, t, ASPECT)).toBe(0)
    expect(touchedTarget(measureBody(makePose({}), ASPECT), t, ASPECT)).toBeNull()
  })
})

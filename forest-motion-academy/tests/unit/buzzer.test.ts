import { describe, expect, it } from 'vitest'
import { BuzzerArbiter, type BuzzInput } from '../../src/game-engine/BuzzerArbiter'

const DOWN: BuzzInput = { raised: false, down: true, reliable: true }
const UP: BuzzInput = { raised: true, down: false, reliable: true }

/** 以 33ms 影格模擬：timeline[i] = 每位玩家在各影格的輸入 */
function run(players: number, fn: (t: number) => BuzzInput[], until = 2000, frame = 33) {
  const a = new BuzzerArbiter(players, () => frame)
  a.open(0)
  for (let t = 0; t <= until; t += frame) {
    const r = a.update(t, fn(t))
    if (r) return { r, t }
  }
  return null
}

describe('搶答仲裁', () => {
  it('單人：放下後舉手，持續確認時間後取得答題權', () => {
    const res = run(1, (t) => [t < 300 ? DOWN : UP])
    expect(res?.r.winners).toEqual([0])
    expect(res!.r.times[0]).toBeGreaterThanOrEqual(297)
  })
  it('雙人：先舉手的人勝出（差距超過平手區間）', () => {
    const res = run(2, (t) => [t < 300 ? DOWN : UP, t < 700 ? DOWN : UP])
    expect(res?.r.winners).toEqual([0])
  })
  it('玩家二較快時，處理順序不會讓玩家一佔優勢', () => {
    const res = run(2, (t) => [t < 700 ? DOWN : UP, t < 300 ? DOWN : UP])
    expect(res?.r.winners).toEqual([1])
  })
  it('同時舉手（差距 < 150ms）判定平手，兩人都可作答', () => {
    const res = run(2, (t) => [t < 300 ? DOWN : UP, t < 400 ? DOWN : UP])
    expect(res?.r.winners).toEqual([0, 1])
  })
  it('提前舉手（開放前就舉著）不得取得搶答權，必須先放下', () => {
    const res = run(2, (t) => [UP, t < 500 ? DOWN : UP])
    expect(res?.r.winners).toEqual([1])
  })
  it('提前舉手的人放下再舉，可以重新參與', () => {
    const res = run(1, (t) => [t < 200 ? UP : t < 400 ? DOWN : UP])
    expect(res?.r.winners).toEqual([0])
    expect(res!.r.times[0]).toBeGreaterThanOrEqual(400)
  })
  it('短暫舉手（< 確認時間）不算，例如摸頭或揮手', () => {
    const res = run(1, (t) => [t >= 300 && t < 360 ? UP : DOWN], 1500)
    expect(res).toBeNull()
  })
  it('追蹤不可靠（重疊／離開站位）期間不能搶答', () => {
    const res = run(2, (t) => [t < 300 ? DOWN : { ...UP, reliable: false }, t < 600 ? DOWN : UP])
    expect(res?.r.winners).toEqual([1])
  })
  it('低 FPS（10fps）時自動放寬平手區間', () => {
    const a = new BuzzerArbiter(2, () => 100)
    expect(a.tieWindowMs).toBe(200)
    expect(a.confirmMs).toBe(200)
    const res = run(2, (t) => [t < 300 ? DOWN : UP, t < 480 ? DOWN : UP], 2000, 100)
    expect(res?.r.winners).toEqual([0, 1])
  })
  it('判定完成後結果固定，不會重複觸發', () => {
    const a = new BuzzerArbiter(1, () => 33)
    a.open(0)
    let first = null
    for (let t = 0; t < 1500; t += 33) {
      const r = a.update(t, [t < 100 ? DOWN : UP])
      if (r && !first) first = r
      if (first) expect(r).toBe(first)
    }
  })
})

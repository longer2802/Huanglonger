import { describe, expect, it } from 'vitest'
import { measureBody } from '../../src/vision/body'
import { GestureRecognizer, HoldTracker } from '../../src/gestures/GestureRecognizer'
import { DEFAULT_CALIB, SEATED_CALIB } from '../../src/calibration/types'
import { ASPECT, makePose, type PoseSpec } from './poseFactory'

const posture = (s: PoseSpec, calib = DEFAULT_CALIB) => new GestureRecognizer(calib).update(measureBody(makePose(s), ASPECT))

describe('姿勢判定（人工關鍵點）', () => {
  it('雙手放下 = neutral', () => expect(posture({}).posture).toBe('neutral'))
  it('單獨舉左手 = left（A）', () => expect(posture({ armL: 'up' }).posture).toBe('left'))
  it('單獨舉右手 = right（B）', () => expect(posture({ armR: 'up' }).posture).toBe('right'))
  it('雙手舉高 = both（C），雙手優先於單手', () => expect(posture({ armL: 'up', armR: 'up' }).posture).toBe('both'))
  it('雙手張開 = out（D）', () => expect(posture({ armL: 'out', armR: 'out' }).posture).toBe('out'))
  it('雙手交叉胸前 = cross（暫停）', () => expect(posture({ armL: 'cross', armR: 'cross' }).posture).toBe('cross'))
  it('摸頭不算舉手', () => {
    const g = posture({ armL: 'head' })
    expect(g.raised).toBe(false)
    expect(g.posture).not.toBe('left')
  })
  it('只舉一半（手在肩膀附近）不算舉手', () => expect(posture({ armR: 'half' }).raised).toBe(false))
  it('一手舉高、一手張開 = other（不誤判成任何選項）', () => expect(posture({ armL: 'up', armR: 'out' }).posture).toBe('other'))
  it('大人（肩寬大）與小孩（肩寬小）用同一套比例判定', () => {
    expect(posture({ U: 0.24, armL: 'up' }).posture).toBe('left')
    expect(posture({ U: 0.08, armL: 'up' }).posture).toBe('left')
  })
  it('肩膀看不到時拒絕判定', () => expect(posture({ armL: 'up', hide: [11, 12] }).posture).toBe('unknown'))
  it('人太遠（肩寬太小）拒絕判定', () => expect(posture({ U: 0.03, armL: 'up' }).posture).toBe('unknown'))
  it('坐姿模式：手舉過肩膀就算', () => expect(posture({ armL: 'half' }, SEATED_CALIB).posture).toBe('left'))
})

describe('左右傾斜（含遲滯）', () => {
  it('向畫面左傾 / 右傾 / 正直', () => {
    expect(posture({ leanDeg: -15 }).lean).toBe('left')
    expect(posture({ leanDeg: 15 }).lean).toBe('right')
    expect(posture({ leanDeg: 3 }).lean).toBe('center')
  })
  it('遲滯：進入右傾後，角度降到 8 度仍維持右傾；降到 5 度才回中', () => {
    const r = new GestureRecognizer(DEFAULT_CALIB)
    const at = (d: number) => r.update(measureBody(makePose({ leanDeg: d }), ASPECT)).lean
    expect(at(14)).toBe('right')
    expect(at(8)).toBe('right')
    expect(at(5)).toBe('center')
  })
  it('個人中立角校正：習慣微傾 5 度的人不會被誤判', () => {
    const r = new GestureRecognizer({ ...DEFAULT_CALIB, leanNeutralDeg: 5, leanEnterDeg: 10 })
    expect(r.update(measureBody(makePose({ leanDeg: 12 }), ASPECT)).lean).toBe('center')
  })
})

describe('蹲下（運動模式）', () => {
  it('有站姿校正、看得到下半身才判定', () => {
    const stand = measureBody(makePose({}), ASPECT)
    const r = new GestureRecognizer({ ...DEFAULT_CALIB, standHipY: stand.hipC!.y })
    expect(r.update(stand).squat).toBe(false)
    expect(r.update(measureBody(makePose({ squat: 0.4 }), ASPECT)).squat).toBe(true)
    const r2 = new GestureRecognizer({ ...DEFAULT_CALIB, standHipY: stand.hipC!.y })
    expect(r2.update(measureBody(makePose({ squat: 0.4, hide: [25, 26, 27, 28] }), ASPECT)).squat).toBe(false)
  })
})

describe('HoldTracker：維持動作確認', () => {
  it('必須先回到中立才開始接受（搶答的舉手不會直接變成作答）', () => {
    const h = new HoldTracker<'A'>(700)
    for (let t = 0; t <= 1000; t += 33) expect(h.update('A', false, t)).toBeNull()
    expect(h.progress).toBe(0)
    h.update(null, true, 1033)
    let done = null
    for (let t = 1066; t <= 1900 && !done; t += 33) done = h.update('A', false, t)
    expect(done).toBe('A')
  })
  it('維持不到 700ms 不確認；中斷時進度退回', () => {
    const h = new HoldTracker<'A' | 'B'>(700, 2, false)
    for (let t = 0; t <= 400; t += 33) h.update('A', false, t)
    expect(h.done).toBeNull()
    const p = h.progress
    h.update(null, true, 433)
    expect(h.progress).toBeLessThan(p)
  })
  it('完成後鎖定，不會重複觸發', () => {
    const h = new HoldTracker<'A'>(300, 2, false)
    const hits: string[] = []
    for (let t = 0; t <= 2000; t += 33) {
      const r = h.update('A', false, t)
      if (r) hits.push(r)
    }
    expect(hits).toEqual(['A'])
  })
  it('換動作時要先退回 0 才會換成新選項', () => {
    const h = new HoldTracker<'A' | 'B'>(700, 2, false)
    for (let t = 0; t <= 330; t += 33) h.update('A', false, t)
    h.update('B', false, 363)
    expect(h.current).toBe('A')
  })
})

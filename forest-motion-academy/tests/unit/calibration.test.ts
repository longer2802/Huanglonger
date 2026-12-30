import { describe, expect, it } from 'vitest'
import { PlayerCalibration } from '../../src/calibration/CalibrationManager'
import { PlayerTracker, zonesFor } from '../../src/tracking/PlayerTracker'
import { GestureRecognizer } from '../../src/gestures/GestureRecognizer'
import { measureBody } from '../../src/vision/body'
import { ASPECT, makePose, type PoseSpec } from './poseFactory'

/** 人工骨架（非攝影機）：完整跑一次校正，校正後的門檻仍能辨識同樣的動作 */
describe('校正流程', () => {
  it('依序完成每個步驟，並產生可用的個人門檻', () => {
    const tr = new PlayerTracker(1)
    const cal = new PlayerCalibration(zonesFor(1)[0], false)
    let t = 0
    const run = (s: PoseSpec, ms: number) => {
      for (let k = 0; k < ms / 33; k++) {
        t += 33
        cal.update(tr.update([makePose(s)], ASPECT, t)[0], t, true)
      }
    }
    run({}, 2500)
    expect(cal.step).toBe('raiseLeft')
    run({ armL: 'up' }, 900)
    expect(cal.step).toBe('raiseRight')
    run({}, 300)
    run({ armR: 'up' }, 900)
    run({}, 300)
    run({ armL: 'up', armR: 'up' }, 900)
    run({}, 300)
    run({ leanDeg: -15 }, 900)
    run({}, 300)
    run({ leanDeg: 15 }, 900)
    expect(cal.step).toBe('done')
    const r = new GestureRecognizer(cal.result!)
    const pos = (s: PoseSpec) => {
      r.update(measureBody(makePose({}), ASPECT))
      return r.update(measureBody(makePose(s), ASPECT))
    }
    expect(pos({ armL: 'up' }).posture).toBe('left')
    expect(pos({ armR: 'up' }).posture).toBe('right')
    expect(pos({ armL: 'up', armR: 'up' }).posture).toBe('both')
    expect(pos({ armL: 'out', armR: 'out' }).posture).toBe('out')
    expect(pos({ leanDeg: -15 }).lean).toBe('left')
    expect(pos({ armL: 'head' }).posture).not.toBe('left')
  })
})

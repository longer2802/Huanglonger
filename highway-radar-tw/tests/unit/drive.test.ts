import { describe, expect, it } from 'vitest'
import { decide, distLabel, headingOf, maneuvers, next, OffRoute, progress, remainingRoads, roadAt, SWITCH_MIN, type LL } from '@/lib/drive'
import type { RouteOut } from '@/lib/types'

// 一條往北的直線路線：約 0.01 度 ≈ 1.1 公里一段
const line: LL[] = Array.from({ length: 11 }, (_, i) => [120.5, 23 + i * 0.01])
const route = (id: string, roads: string[], arriveMin: number, extra: Partial<RouteOut> = {}): RouteOut =>
  ({
    id,
    label: roads.join(' → '),
    roads,
    arriveAt: arriveMin * 60000,
    geometry: line,
    transfers: roads.length > 1 ? [{ at: '測試系統交流道', from: roads[0], to: roads[1], lon: 120.5, lat: 23.05 }] : [],
    exit: { lon: 120.5, lat: 23.1, name: '終點交流道' },
    entry: { lon: 120.5, lat: 23, name: '起點交流道' },
    segments: roads.map((road) => ({ road, isRamp: false, km: 5.5 })),
    ...extra,
  }) as unknown as RouteOut

describe('即時導航：路線上的位置與下一個動作', () => {
  it('投影到路線上：沿線距離與偏離距離', () => {
    const p = progress(line, [120.5, 23.05])
    expect(p.totalM).toBeGreaterThan(11000)
    expect(p.totalM).toBeLessThan(11200)
    expect(p.alongM).toBeCloseTo(p.totalM / 2, -2)
    expect(p.offM).toBeLessThan(1)
    expect(progress(line, [120.51, 23.05]).offM).toBeGreaterThan(900)
  })
  it('下一個動作：先轉換，過了轉換點再提示下交流道', () => {
    const r = route('a', ['國道1號', '國道3號'], 100)
    const ms = maneuvers(r)
    expect(ms.map((m) => m.kind)).toEqual(['transfer', 'exit'])
    expect(ms[0].title).toBe('在 測試系統交流道 轉 國3')
    expect(next(ms, 1000)?.kind).toBe('transfer')
    expect(next(ms, 7000)?.kind).toBe('exit')
    expect(ms[1].title).toBe('在 終點交流道 下國道')
  })
  it('目前道路與剩下要走的道路', () => {
    const r = route('a', ['國道1號', '國道3號'], 100)
    expect(roadAt(r, 1000, 11100)).toBe('國道1號')
    expect(roadAt(r, 9000, 11100)).toBe('國道3號')
    expect(remainingRoads(r, '國道3號')).toEqual(['國道3號'])
    expect(remainingRoads(r, undefined)).toEqual(['國道1號', '國道3號'])
  })
})

describe('即時導航：偏離路線與改道', () => {
  it('還沒上路線前不判斷偏離；上過路線後連續 3 次離開 200 公尺以上才算偏離', () => {
    const o = new OffRoute()
    expect(o.update(5000, 10)).toBe(false) // 前往入口途中
    expect(o.update(5000, 10)).toBe(false)
    expect(o.update(5000, 10)).toBe(false)
    expect(o.update(20, 10)).toBe(false) // 上了國道
    expect(o.update(400, 10)).toBe(false)
    expect(o.update(400, 10)).toBe(false)
    expect(o.update(400, 10)).toBe(true)
    // 一次飄移不算
    const p = new OffRoute()
    p.update(10, 10)
    expect(p.update(400, 10)).toBe(false)
    expect(p.update(30, 10)).toBe(false)
    expect(p.update(400, 10)).toBe(false)
    // 定位誤差大時扣掉誤差
    const q = new OffRoute()
    q.update(10, 10)
    for (let i = 0; i < 5; i++) expect(q.update(260, 100)).toBe(false)
  })
  it('定期更新：新推薦比繼續原路線快 5 分鐘以上才換，否則維持原路線並更新時間', () => {
    const keep = ['國道1號']
    const same = route('r1', ['國道1號'], 120)
    const faster = route('r0', ['國道3號'], 120 - SWITCH_MIN - 1)
    const d = decide([faster, same], 'r0', keep, false)
    expect(d.switched).toBe(true)
    expect(d.route.id).toBe('r0')
    expect(Math.round(d.savingMin)).toBe(SWITCH_MIN + 1)
    const slight = route('r0', ['國道3號'], 118)
    const k = decide([slight, same], 'r0', keep, false)
    expect(k.switched).toBe(false)
    expect(k.route.id).toBe('r1')
  })
  it('偏離路線：直接採用新的推薦路線', () => {
    const d = decide([route('r0', ['國道3號'], 100), route('r1', ['國道1號'], 90)], 'r0', ['國道1號'], true)
    expect(d.route.id).toBe('r0')
    expect(d.switched).toBe(true)
  })
  it('原路線因封閉不再是候選：改用推薦路線', () => {
    const d = decide([route('r0', ['國道3號'], 100)], 'r0', ['國道1號'], false)
    expect(d.route.id).toBe('r0')
    expect(d.switched).toBe(true)
  })
  it('方向與距離文字', () => {
    expect(Math.round(headingOf([120.5, 23], [120.5, 23.01]))).toBe(0)
    expect(Math.round(headingOf([120.5, 23], [120.51, 23]))).toBe(90)
    expect(distLabel(12345)).toBe('12 公里')
    expect(distLabel(2340)).toBe('2.3 公里')
    expect(distLabel(480)).toBe('500 公尺')
  })
})

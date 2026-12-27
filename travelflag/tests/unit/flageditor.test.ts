import { describe, expect, it } from 'vitest'
import { gesture, normAngle } from '../../src/components/FlagEditor'

const start = { x: 0.5, y: 0.5, size: 0.4, rotate: 0 }
describe('旗幟圖層手勢（手指直接操作）', () => {
  it('一指拖曳：依旗面大小換算移動，且不會拖出旗面', () => {
    expect(gesture(start, 300, 200, { kind: 'move', from: { x: 0, y: 0 }, to: { x: 30, y: -20 } })).toMatchObject({ x: 0.6, y: 0.4, size: 0.4 })
    expect(gesture(start, 300, 200, { kind: 'move', from: { x: 0, y: 0 }, to: { x: 999, y: 999 } })).toMatchObject({ x: 1, y: 1 })
  })
  it('兩指：拉開兩倍 → 放大兩倍；轉 90 度 → 旋轉 90 度；中點移動 → 圖層移動', () => {
    const r = gesture(start, 300, 200, { kind: 'pinch', from: [{ x: 100, y: 100 }, { x: 140, y: 100 }], to: [{ x: 130, y: 70 }, { x: 130, y: 150 }] })
    expect(r.size).toBeCloseTo(0.8)
    expect(r.rotate).toBe(90)
    expect(r.x).toBeCloseTo(0.5 + 10 / 300)
    expect(r.y).toBeCloseTo(0.5 + 10 / 200)
  })
  it('右下角圓點：以中心縮放旋轉，大小有上下限', () => {
    const r = gesture(start, 300, 200, { kind: 'handle', center: { x: 0, y: 0 }, from: { x: 10, y: 10 }, to: { x: 30, y: 30 } })
    expect(r.size).toBeCloseTo(1.2)
    expect(r.rotate).toBe(0)
    expect(gesture(start, 300, 200, { kind: 'handle', center: { x: 0, y: 0 }, from: { x: 10, y: 0 }, to: { x: 100, y: 0 } }).size).toBe(1.6)
    expect(gesture(start, 300, 200, { kind: 'handle', center: { x: 0, y: 0 }, from: { x: 100, y: 0 }, to: { x: 1, y: 0 } }).size).toBe(0.05)
  })
  it('角度正規化並吸附到 0／90／180', () => {
    expect(normAngle(362)).toBe(0)
    expect(normAngle(-92)).toBe(-90)
    expect(normAngle(181)).toBe(180)
    expect(normAngle(45)).toBe(45)
  })
})

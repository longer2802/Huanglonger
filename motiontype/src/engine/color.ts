import { clamp, parseColor } from './math'
import type { CounterSpec } from './types'
import { ease } from './math'

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h *= 60
  return [h, s, l]
}

/**
 * 色相／飽和度／亮度調整。不用 ctx.filter（iPhone Safari 支援度不一），
 * 直接換算顏色，預覽與匯出一定一樣。
 */
export function adjust(color: string, hue = 0, sat = 1, bright = 1): string {
  if (!hue && sat === 1 && bright === 1) return color
  const [r, g, b, a] = parseColor(color)
  const [h, s, l] = rgbToHsl(r, g, b)
  const nh = (((h + hue) % 360) + 360) % 360
  const ns = clamp(s * sat)
  const nl = clamp(l * bright)
  return `hsla(${nh.toFixed(1)} ${(ns * 100).toFixed(1)}% ${(nl * 100).toFixed(1)}% / ${a})`
}

/** 動態數字：依時間算出顯示文字 */
export function counterValue(c: CounterSpec, t: number): number {
  const p = c.duration > 0 ? ease(c.ease, t / c.duration) : 1
  return c.from + (c.to - c.from) * p
}

export function formatNumber(c: CounterSpec, v: number): string {
  const fixed = Math.abs(v).toFixed(Math.max(0, Math.min(6, c.decimals)))
  let [int, dec] = fixed.split('.')
  if (c.thousands) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const sign = v < 0 && Number(fixed) !== 0 ? '-' : ''
  return `${c.prefix}${sign}${int}${dec ? '.' + dec : ''}${c.suffix}`
}

export function counterText(c: CounterSpec, t: number): string {
  return formatNumber(c, counterValue(c, t))
}

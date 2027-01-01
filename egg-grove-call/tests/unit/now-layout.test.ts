import { describe, expect, it } from 'vitest'
import { layoutFromQuery, layoutQuery, NOW_DEFAULT, normalizeLayout } from '../../src/lib/nowLayout'

describe('顧客叫號頁排版連結', () => {
  it('預設值不加參數，連結維持 /now', () => {
    expect(layoutQuery(NOW_DEFAULT)).toBe('')
  })
  it('寫入連結後讀回相同排版', () => {
    const x = normalizeLayout({ store: 180, number: 130, waiting: 80, showWaiting: false })
    const q = layoutQuery(x)
    expect(q).toBe('?s=180&n=130&w=80&hw=1')
    expect(layoutFromQuery(new URLSearchParams(q))).toEqual(x)
  })
  it('超出範圍或亂填的數字會被限制，不會讓號碼超出畫面', () => {
    const x = layoutFromQuery(new URLSearchParams('?n=999&s=abc&l=1'))
    expect(x.number).toBe(170)
    expect(x.store).toBe(100)
    expect(x.label).toBe(60)
  })
})

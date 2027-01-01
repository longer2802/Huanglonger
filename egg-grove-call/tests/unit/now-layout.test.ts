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

describe('顧客叫號頁文字與配色', () => {
  it('自訂標題、訊息、配色寫入連結後可讀回', () => {
    const x = normalizeLayout({ labels: ['請取餐', '好囉！'], messages: ['今日新品 起司蛋餅'], closed: '休息中', waitingLabel: '已完成', theme: 'random' })
    const back = layoutFromQuery(new URLSearchParams(layoutQuery(x)))
    expect(back).toEqual(x)
  })
  it('文字裡的分隔符號會被清掉，不會把一則訊息拆成兩則', () => {
    const x = normalizeLayout({ messages: ['a|b'] })
    expect(layoutFromQuery(new URLSearchParams(layoutQuery(x))).messages).toEqual(['a b'])
  })
})

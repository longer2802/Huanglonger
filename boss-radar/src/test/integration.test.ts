// 整合測試：口述 → 解析 → 批次儲存 → 首頁數據／廠商／分析
import { describe, expect, it } from 'vitest'
import { parseLedger } from '../lib/ledger-parser'
import { commitDrafts, emptyData, markPaid, txnsIn } from '../lib/store'
import { forecast, monthRange, outstanding, summarize, vendorStats } from '../lib/finance'
import { DEFAULT_SETTINGS } from '../lib/store'

const T = new Date(2026, 4, 20)

describe('從口述到首頁數據', () => {
  let d = emptyData()
  const speech = '今天現金營收9850元，LINE Pay 3000元，雞蛋廠商1800元，肉品廠商2200元月結，蔬菜1200元，買清潔用品350元，停車費80元，設備維修250元，另外報廢蛋餅皮150元'
  d = commitDrafts(d, parseLedger(speech, { today: T }).items, 'day1', 'voice')

  it('今日營運', () => {
    const t = summarize(d.txns, '2026-05-20', '2026-05-20')
    expect(t).toMatchObject({ income: 12850, purchase: 5200, expense: 680, loss: 150, cashOut: 5880 - 2200, balance: 12850 - 3680 })
    expect(outstanding(d.txns, '2026-05-20').payable).toBe(2200)
  })

  it('下次記帳自動辨識廠商，付清後應付歸零且進貨不變', () => {
    d = commitDrafts(d, parseLedger('肉品1500', { today: T, vendors: d.vendors }).items, 'day1b')
    const meat = d.vendors.find((v) => v.name === '肉品廠商')!
    expect(d.txns.filter((t) => t.vendorId === meat.id)).toHaveLength(2)
    const before = summarize(d.txns, ...monthRange('2026-05')).purchase
    d = markPaid(d, d.txns.filter((t) => !t.paid).map((t) => t.id), '2026-05-21')
    expect(summarize(d.txns, ...monthRange('2026-05')).purchase).toBe(before)
    expect(outstanding(d.txns, '2026-05-21').payable).toBe(0)
    expect(vendorStats(d, '2026-05').find((v) => v.name === '肉品廠商')).toMatchObject({ monthPurchase: 3700, unpaid: 0 })
  })

  it('月底預測可計算', () => {
    const f = forecast(d, '2026-05', { ...DEFAULT_SETTINGS, rent: 20000, openDays: 25 }, '2026-05-20')
    expect(f.recordedDays).toBe(1)
    expect(f.status).not.toBe('unknown')
    expect(txnsIn(d, '2026-05').length).toBeGreaterThan(9)
  })
})

import { describe, expect, it } from 'vitest'
import { parseLedger } from '../lib/ledger-parser'
import {
  CommitError, KEY_V1, KEY_V2, commitDrafts, emptyData, fromCSV, fromJSON, load, markPaid, mergeImport, migrateV1, sampleData, save,
  settingsFor, toCSV, toJSON, updateTxn,
} from '../lib/store'

const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init))
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}
const T = new Date(2026, 4, 20)

const v1 = {
  version: 1, shopName: '測試小店', onboarded: true,
  months: { '2026-05': { rent: 20000, utilities: 3000, payroll: 0, otherFixed: 0, mode: 'actual', marginPct: 60, avgTicket: 100, openDays: 25 } },
  entries: [
    { id: 'a', date: '2026-05-01', revenue: 15000, purchase: 5000 },
    { id: 'b', date: '2026-05-02', revenue: 12000, purchase: 0, note: '下雨' },
  ],
}

describe('歷史資料相容（V1 → V2）', () => {
  it('轉換每日營收與進貨，保留設定', () => {
    const d = migrateV1(v1)
    expect(d.version).toBe(2)
    expect(d.shopName).toBe('測試小店')
    expect(d.txns.map((t) => [t.date, t.sub, t.amount])).toEqual([
      ['2026-05-01', 'sales', 15000], ['2026-05-01', 'otherSupplier', 5000], ['2026-05-02', 'sales', 12000],
    ])
    expect(d.months['2026-05'].rent).toBe(20000)
  })
  it('讀取時自動轉換，且不刪除 V1 原始資料', () => {
    const s = mem({ [KEY_V1]: JSON.stringify(v1) })
    const d = load(s)
    expect(d.txns).toHaveLength(3)
    save(d, s)
    expect(s.m.get(KEY_V1)).toBe(JSON.stringify(v1))
    expect(JSON.parse(s.m.get(KEY_V2)!).version).toBe(2)
  })
  it('V1 的 JSON 備份也能匯入', () => {
    expect(fromJSON(JSON.stringify(v1)).txns).toHaveLength(3)
  })
  it('損毀資料不會讓程式崩潰', () => {
    expect(load(mem({ [KEY_V2]: '{bad json' })).txns).toEqual([])
  })
})

describe('批次記帳', () => {
  const drafts = parseLedger('現金營收9850，雞蛋廠商1800，肉品2200月結，清潔用品350', { today: T }).items

  it('一次寫入多筆並自動建立廠商', () => {
    const d = commitDrafts(emptyData(), drafts, 'b1', 'voice')
    expect(d.txns).toHaveLength(4)
    expect(d.vendors.map((v) => v.name).sort()).toEqual(['肉品廠商', '雞蛋廠商'].sort())
    expect(d.txns.find((t) => t.sub === 'meat')).toMatchObject({ paid: false, paidDate: undefined })
  })
  it('同一批次重複送出不會重複記帳', () => {
    const d1 = commitDrafts(emptyData(), drafts, 'b1')
    const d2 = commitDrafts(d1, drafts, 'b1')
    expect(d2).toBe(d1)
    expect(d2.txns).toHaveLength(4)
  })
  it('有待確認項目時整批不寫入', () => {
    const bad = parseLedger('營收1000，買了一個東西300', { today: T }).items
    expect(() => commitDrafts(emptyData(), bad, 'b2')).toThrow(CommitError)
  })
  it('記住廠商分類', () => {
    const items = parseLedger('永興300', { today: T }).items.map((x) => ({ ...x, cat: 'purchase' as const, sub: 'meat', vendor: '永興', pending: [], remember: true }))
    const d = commitDrafts(emptyData(), items, 'b3')
    expect(d.vendors[0]).toMatchObject({ name: '永興', sub: 'meat' })
    // 下次解析自動套用
    expect(parseLedger('永興500', { today: T, vendors: d.vendors }).items[0]).toMatchObject({ cat: 'purchase', sub: 'meat', vendor: '永興' })
  })
  it('記住非廠商分類', () => {
    const items = parseLedger('紙巾200', { today: T }).items.map((x) => ({ ...x, cat: 'expense' as const, sub: 'cleaning', pending: [], remember: true }))
    const d = commitDrafts(emptyData(), items, 'b4')
    expect(d.rules).toEqual([{ keyword: '紙巾', sub: 'cleaning' }])
  })
})

describe('付款與編輯', () => {
  it('付清只改付款日', () => {
    let d = commitDrafts(emptyData(), parseLedger('肉品2200月結', { today: T }).items, 'b')
    const id = d.txns[0].id
    d = markPaid(d, [id], '2026-05-25')
    expect(d.txns[0]).toMatchObject({ paid: true, paidDate: '2026-05-25', amount: 2200, date: '2026-05-20' })
  })
  it('編輯時改分類並記住', () => {
    let d = commitDrafts(emptyData(), parseLedger('清潔紙巾200', { today: T }).items, 'b')
    d = updateTxn(d, { ...d.txns[0], sub: 'otherExpense' }, { remember: true })
    expect(d.txns[0].sub).toBe('otherExpense')
    expect(d.rules).toEqual([{ keyword: '清潔紙巾', sub: 'otherExpense' }])
  })
})

describe('備份', () => {
  it('JSON 來回一致', () => {
    const d = sampleData(T)
    const back = fromJSON(toJSON(d))
    expect(back.txns).toEqual(d.txns)
    expect(back.vendors).toEqual(d.vendors)
    expect(back.sample).toBe(false)
  })
  it('CSV 來回（含廠商、未付）', () => {
    const d = commitDrafts(emptyData(), parseLedger('現金營收1000，肉品2200月結', { today: T }).items, 'b')
    const imp = fromCSV(toCSV(d))
    expect(imp.txns.map((t) => [t.sub, t.amount, t.paid])).toEqual([['cash', 1000, true], ['meat', 2200, false]])
    const merged = mergeImport(emptyData(), imp)
    expect(merged.vendors.map((v) => v.name)).toEqual(['肉品廠商'])
  })
  it('V1 格式 CSV', () => {
    expect(fromCSV('date,revenue,purchase,note\n2026-05-01,1000,300,').txns).toHaveLength(2)
  })
  it('壞檔丟錯', () => {
    expect(() => fromJSON('{"foo":1}')).toThrow()
    expect(() => fromCSV('hello')).toThrow()
  })
})

describe('範例資料', () => {
  it('匿名範例、到昨天為止、新月份沿用設定', () => {
    const d = sampleData(T)
    expect(d.sample).toBe(true)
    expect(d.txns.every((t) => t.date < '2026-05-20')).toBe(true)
    expect(d.vendors.every((v) => v.name.startsWith('示範'))).toBe(true)
    expect(settingsFor(d, '2026-06').rent).toBe(28000)
    expect(settingsFor(d, '2026-06').invStart).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { parseLedger } from '../lib/ledger-parser'
import {
  CommitError, KEY_V1, KEY_V2, commitDrafts, emptyData, fromCSV, fromJSON, load, markPaid, mergeImport, migrateV1, sampleData, save,
  overridesFor, profileFor, setProfile, setSettled, settingsFor, toCSV, toJSON, toggleBusinessDay, updateTxn,
} from '../lib/store'
import { DEFAULT_PROFILE } from '../lib/breakeven'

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

describe('V3 損益模型資料（只新增欄位，不刪除舊資料）', () => {
  it('V1 → 預先帶入損益模型，等使用者在設定精靈確認', () => {
    const d = migrateV1(v1)
    expect(d.setupDone).toBe(false)
    const p = profileFor(d, '2026-05')
    expect(p.fixed.rent).toBe(20000)
    expect(p.fixed.utilities).toBe(3000)
    expect(p.price).toBe(100)
    expect(p.mode).toBe('rate')
    expect(p.costRate).toBe(19) // 歷史進貨 5,000 ÷ 營收 27,000
    expect(d.txns).toHaveLength(3)
  })
  it('V2 資料（沒有 profiles）讀取後保留所有交易、廠商與月設定', () => {
    const v2 = { ...sampleData(T), profiles: undefined, setupDone: undefined, calendar: undefined, settled: undefined }
    const s = mem({ [KEY_V2]: JSON.stringify(v2) })
    const d = load(s)
    expect(d.txns).toHaveLength(v2.txns.length)
    expect(d.vendors).toHaveLength(4)
    expect(d.months['2026-05'].rent).toBe(28000)
    expect(Object.keys(d.profiles)).toHaveLength(1)
    expect(d.setupDone).toBe(false)
  })
  it('修改本月模型時，凍結過去月份的模型', () => {
    let d = { ...sampleData(T), profiles: {} }
    d = setProfile(d, '2026-05', { ...DEFAULT_PROFILE, price: 100 })
    expect(profileFor(d, '2026-04').price).toBe(0) // 4 月凍結為修改前（預設）
    expect(profileFor(d, '2026-05').price).toBe(100)
    expect(profileFor(d, '2026-06').price).toBe(100) // 未來月份沿用
  })
  it('臨時公休與加開營業日', () => {
    let d = sampleData(T) // 週日公休
    d = toggleBusinessDay(d, '2026-05-20') // 週三 → 公休
    d = toggleBusinessDay(d, '2026-05-24') // 週日 → 加開
    expect(overridesFor(d, '2026-05')).toEqual({ closed: ['2026-05-20'], extra: ['2026-05-24'] })
    d = toggleBusinessDay(d, '2026-05-20')
    expect(overridesFor(d, '2026-05').closed).toEqual([])
  })
  it('今日結帳可取消', () => {
    let d = setSettled(emptyData(), '2026-05-20', true)
    d = setSettled(d, '2026-05-20', true)
    expect(d.settled).toEqual(['2026-05-20'])
    expect(setSettled(d, '2026-05-20', false).settled).toEqual([])
  })
  it('個別「是否已含在成本模型」會寫入並在備份還原', () => {
    const items = parseLedger('設備維修500', { today: T }).items.map((x) => ({ ...x, inModel: true }))
    const d = commitDrafts(emptyData(), items, 'b1')
    expect(d.txns[0].inModel).toBe(true)
    const back = fromJSON(toJSON({ ...d, profiles: { '2026-05': DEFAULT_PROFILE }, calendar: { '2026-05': { closed: ['2026-05-03'], extra: [] } }, settled: ['2026-05-20'] }))
    expect(back.txns[0].inModel).toBe(true)
    expect(back.calendar['2026-05'].closed).toEqual(['2026-05-03'])
    expect(back.settled).toEqual(['2026-05-20'])
  })
  it('損毀的模型欄位會被修正，不讓計算出錯', () => {
    const d = fromJSON(JSON.stringify({ txns: [], profiles: { '2026-05': { price: 'abc', costRate: -5, weekdays: [1, 2] } } }))
    const p = d.profiles['2026-05']
    expect(p.price).toBe(0)
    expect(p.costRate).toBe(0)
    expect(p.weekdays).toHaveLength(7)
  })
})

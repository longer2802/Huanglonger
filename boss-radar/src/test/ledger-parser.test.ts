import { describe, expect, it } from 'vitest'
import { parseLedger, summarizeDrafts, type Vendor } from '../lib/ledger-parser'

const T = new Date(2026, 4, 20) // 2026-05-20
const p = (s: string, ctx = {}) => parseLedger(s, { today: T, ...ctx })
const brief = (s: string, ctx = {}) => p(s, ctx).items.map((x) => [x.cat, x.sub, x.cat === 'purchase' ? x.vendor : x.name, x.amount])

describe('規格案例：一段口述拆成多筆', () => {
  const text = '今天現金營收9850元，LINE Pay 3000元，雞蛋廠商1800元，肉品廠商2200元，蔬菜1200元，買清潔用品350元，停車費80元，設備維修250元，另外報廢蛋餅皮150元。'

  it('拆成 9 筆並正確分類', () => {
    expect(brief(text)).toEqual([
      ['income', 'cash', '現金', 9850],
      ['income', 'linepay', 'LINE Pay', 3000],
      ['purchase', 'egg', '雞蛋廠商', 1800],
      ['purchase', 'meat', '肉品廠商', 2200],
      ['purchase', 'veg', '蔬菜廠商', 1200],
      ['expense', 'cleaning', '清潔用品', 350],
      ['expense', 'transport', '停車費', 80],
      ['expense', 'repair', '設備維修', 250],
      ['loss', 'scrap', '蛋餅皮報廢', 150],
    ])
    expect(p(text).items.every((x) => x.date === '2026-05-20' && x.pending.length === 0)).toBe(true)
  })

  it('今日營運摘要與規格一致', () => {
    expect(summarizeDrafts(p(text).items)).toMatchObject({
      income: 12850, purchase: 5200, expense: 680, spend: 5880, balance: 6970, loss: 150, pending: 0,
    })
  })

  it('沒有標點、全中文數字的連續口述結果相同', () => {
    const spoken = '今天現金營收九千八百五十LINE Pay三千雞蛋廠商一千八肉品廠商兩千二蔬菜一千二買清潔用品三百五停車費八十設備維修兩百五另外報廢蛋餅皮一百五'
    expect(brief(spoken)).toEqual(brief(text))
  })
})

describe('中文口語與特殊說法', () => {
  it('雞蛋一千八、豬肉兩千二＝兩筆獨立進貨', () => {
    expect(brief('雞蛋一千八、豬肉兩千二')).toEqual([
      ['purchase', 'egg', '雞蛋廠商', 1800],
      ['purchase', 'meat', '肉品廠商', 2200],
    ])
  })
  it('兩筆各五百＝1000，保留兩筆明細', () => {
    const r = p('清潔用品兩筆各五百')
    expect(r.items.map((x) => x.amount)).toEqual([500, 500])
    expect(summarizeDrafts(r.items).expense).toBe(1000)
  })
  it('A 跟 B 各 X', () => {
    expect(brief('雞蛋跟蔬菜各三百')).toEqual([
      ['purchase', 'egg', '雞蛋廠商', 300],
      ['purchase', 'veg', '蔬菜廠商', 300],
    ])
  })
  it('中文數字與阿拉伯數字混合', () => {
    expect(brief('營收2萬3 進貨一千5百')).toEqual([
      ['income', 'sales', '營業收入', 23000],
      ['purchase', 'otherSupplier', '其他供應商', 1500],
    ])
  })
  it('同一家廠商多筆交易', () => {
    const r = p('雞蛋廠商1800，雞蛋廠商600')
    expect(r.items.map((x) => [x.vendor, x.amount])).toEqual([['雞蛋廠商', 1800], ['雞蛋廠商', 600]])
  })
  it('品名中的數字字（五花肉、九層塔、三明治）不被當成金額', () => {
    expect(brief('五花肉兩千二 九層塔一百五')).toEqual([
      ['purchase', 'meat', '肉品廠商', 2200],
      ['purchase', 'veg', '蔬菜廠商', 150],
    ])
    expect(p('三明治賣了一萬二').items[0]).toMatchObject({ cat: 'income', amount: 12000 })
  })
  it('數量不是金額：雞蛋10箱1800', () => {
    expect(p('雞蛋10箱1800').items).toHaveLength(1)
    expect(p('雞蛋10箱1800').items[0].amount).toBe(1800)
  })
  it('付款方式與月結、未付', () => {
    const r = p('肉品2200月結，蔬菜1200付現，包材3500還沒付，瓦斯900刷卡')
    expect(r.items.map((x) => [x.sub, x.paid, x.method ?? null])).toEqual([
      ['meat', false, null],
      ['veg', true, 'cash'],
      ['packaging', false, null],
      ['gas', true, 'card'],
    ])
  })
  it('沒有標點時，付款狀態接在下一筆開頭也歸給前一筆', () => {
    const r = p('肉品2200還沒付蔬菜1200')
    expect(r.items.map((x) => [x.sub, x.paid])).toEqual([['meat', false], ['veg', true]])
  })
  it('收入的付款管道', () => {
    expect(brief('信用卡1200 轉帳3000 UberEats 2600')).toEqual([
      ['income', 'card', '信用卡', 1200],
      ['income', 'transfer', '銀行轉帳', 3000],
      ['income', 'delivery', 'Uber Eats', 2600],
    ])
    expect(p('UberEats 2600').items[0].paid).toBe(false) // 外送平台預設未撥款
  })
  it('非營業金流不混入營收或費用', () => {
    const r = p('老闆投入5000 私人提款2000 跟朋友借款10000 還款3000')
    expect(r.items.map((x) => [x.cat, x.sub])).toEqual([
      ['nonop', 'ownerIn'], ['nonop', 'withdraw'], ['nonop', 'loan'], ['nonop', 'repay'],
    ])
    expect(summarizeDrafts(r.items)).toMatchObject({ income: 0, expense: 0, balance: 0, nonopIn: 15000, nonopOut: 5000 })
  })
  it('各種損耗', () => {
    expect(brief('過期鮮奶180 煎壞蛋餅120 庫存盤損300')).toEqual([
      ['loss', 'expired', '鮮奶過期', 180],
      ['loss', 'failed', '蛋餅煎壞', 120],
      ['loss', 'inventory', '庫存盤損', 300],
    ])
  })
})

describe('口述修正', () => {
  it('不對，是 X', () => {
    const r = p('雞蛋1800，不對，是1600')
    expect(r.items.map((x) => x.amount)).toEqual([1600])
    expect(r.notes[0]).toContain('已更正')
  })
  it('X 不是 A 是 B', () => {
    expect(p('雞蛋不是1800是1600').items.map((x) => [x.vendor, x.amount])).toEqual([['雞蛋廠商', 1600]])
  })
  it('指名修正前面的項目', () => {
    const r = p('雞蛋1800 肉品2200 剛剛雞蛋改成1600')
    expect(r.items.map((x) => x.amount)).toEqual([1600, 2200])
  })
})

describe('日期', () => {
  it('昨天與今天分開', () => {
    expect(p('昨天營收一萬五，今天營收兩萬三').items.map((x) => [x.date, x.amount])).toEqual([
      ['2026-05-19', 15000],
      ['2026-05-20', 23000],
    ])
  })
  it('指定日期 M/D、N號', () => {
    expect(p('5/3 營收15000').items[0].date).toBe('2026-05-03')
    expect(p('12號 叫貨2000').items[0]).toMatchObject({ date: '2026-05-12', amount: 2000 })
    expect(p('前天賣9000').items[0].date).toBe('2026-05-18')
  })
})

describe('總額與細項不重複加總', () => {
  it('總額＝明細：只保留明細', () => {
    const r = p('進貨總共5200，雞蛋1800，肉2200，蔬菜1200')
    expect(r.items.map((x) => x.amount)).toEqual([1800, 2200, 1200])
    expect(summarizeDrafts(r.items).purchase).toBe(5200)
    expect(r.notes.join()).toContain('未重複計入')
  })
  it('「其中」寫法', () => {
    const r = p('營收12850其中現金9850 LINE Pay 3000')
    expect(r.items.map((x) => [x.sub, x.amount])).toEqual([['cash', 9850], ['linepay', 3000]])
  })
  it('總額≠明細：差額列為待確認，不自行猜測', () => {
    const r = p('進貨總共6000，雞蛋1800，肉2200')
    const diff = r.items.find((x) => x.pending.length)
    expect(diff).toMatchObject({ amount: 2000, pending: ['總額與明細合計不符'] })
    expect(summarizeDrafts(r.items).purchase).toBe(4000) // 待確認的不計入
  })
  it('只有總額沒有明細：總額就是一筆', () => {
    expect(brief('進貨總共5200')).toEqual([['purchase', 'otherSupplier', '其他供應商', 5200]])
  })
})

describe('無法確認時標記待確認', () => {
  it('分類不明', () => {
    const r = p('買了一個東西300')
    expect(r.items[0]).toMatchObject({ cat: null, sub: null, amount: 300, pending: ['分類無法判斷'] })
  })
  it('有分類但沒有金額', () => {
    const r = p('營收一萬二，雞蛋')
    expect(r.items.map((x) => [x.sub, x.amount, x.pending])).toEqual([
      ['sales', 12000, []],
      ['egg', null, ['金額無法辨識']],
    ])
  })
  it('單獨數字沒有說明', () => {
    expect(p('一千零五十').items[0]).toMatchObject({ amount: 1050, pending: ['分類無法判斷'] })
  })
})

describe('廠商字典與分類記憶', () => {
  const vendors: Vendor[] = [
    { id: 'v1', name: '阿明蛋行', aliases: ['雞蛋'], sub: 'egg', terms: 'monthly', method: 'transfer', createdAt: 0 },
  ]
  it('別名對應到廠商，月結預設未付', () => {
    const x = p('雞蛋1800', { vendors }).items[0]
    expect(x).toMatchObject({ vendor: '阿明蛋行', sub: 'egg', paid: false, method: 'transfer' })
  })
  it('使用者記住的分類優先', () => {
    const x = p('紙巾200', { rules: [{ keyword: '紙巾', sub: 'cleaning' }] }).items[0]
    expect(x).toMatchObject({ cat: 'expense', sub: 'cleaning', pending: [] })
  })
})

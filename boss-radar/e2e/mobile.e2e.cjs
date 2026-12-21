// 手機版操作測試：先 npm run build && npx vite preview --port 4173，再 node e2e/mobile.e2e.cjs
// 可用環境變數 URL 指定網址、SHOTS 指定截圖資料夾
const { chromium, devices } = require('playwright')
const S = process.env.SHOTS || require('os').tmpdir() + '/'
const URL = process.env.URL || 'http://localhost:4173/'
let pass = 0, fail = 0
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m) } }
const SPEECH = '今天現金營收9850元LINE Pay 3000元雞蛋廠商1800元肉品廠商2200元蔬菜1200元買清潔用品350元停車費80元設備維修250元另外報廢蛋餅皮150元'
const mockSpeech = (text) => {
  class FakeRec {
    start() { setTimeout(() => this.onresult && this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] }), 300) }
    stop() { setTimeout(() => this.onend && this.onend(), 50) }
    abort() {}
  }
  window.webkitSpeechRecognition = FakeRec
  window.SpeechRecognition = FakeRec
}
const txt = async (p, sel) => (await p.locator(sel).first().innerText()).replace(/\s+/g, ' ')

;(async () => {
  const b = await chromium.launch()
  // ---------- iPhone 13（模擬語音） ----------
  const ctx = await b.newContext({ ...devices['iPhone 13'] })
  await ctx.addInitScript(mockSpeech, SPEECH)
  const p = await ctx.newPage()
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
  await p.goto(URL)
  ok(await p.getByText('智慧營運管理助手').first().isVisible(), 'onboarding')
  await p.screenshot({ path: S + '01-onboarding.png' })
  await p.getByRole('button', { name: '載入範例小店資料體驗' }).click()
  await p.waitForTimeout(800)
  ok(await p.getByText('目前是範例資料').isVisible(), 'sample banner')
  ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'no h-scroll home')
  await p.screenshot({ path: S + '02-home.png', fullPage: true })
  ok(await p.getByText('今日營運').isVisible() && await p.getByText('本月營運').isVisible() && await p.getByText('營運分析').isVisible(), 'home layers')
  ok(await p.getByText('各家廠商進貨排行').isVisible(), 'vendor ranking')
  ok(await p.getByText('缺少期初與期末庫存').first().isVisible(), 'profit needs inventory')

  // 語音記帳
  await p.getByRole('button', { name: '一鍵語音記帳' }).click()
  await p.waitForTimeout(600)
  ok(await p.getByText('正在聆聽').isVisible(), 'listening')
  ok((await p.getByLabel('口述內容').inputValue()).includes('雞蛋廠商1800'), 'transcript')
  await p.screenshot({ path: S + '03-voice.png' })
  await p.getByRole('button', { name: '停止錄音' }).click()
  await p.waitForTimeout(200)
  await p.getByRole('button', { name: '整理成帳目' }).click()
  await p.waitForTimeout(300)
  const sumCard = await txt(p, '[aria-label="今日營運摘要"]')
  for (const [k, v] of [['營收', '$12,850'], ['進貨', '$5,200'], ['額外支出', '$680'], ['支出合計', '$5,880'], ['收支結餘', '$9,170'], ['損耗統計', '$150']])
    ok(sumCard.includes(`${k} ${v}`), `summary ${k} ${v}: ${sumCard}`)
  ok((await txt(p, 'section[aria-label="進貨貨款"]')).includes('蔬菜廠商'), 'vendor names')
  ok(sumCard.includes('未付款 $2,200 列入應付廠商貨款'), 'monthly vendor -> payable')
  ok((await txt(p, 'section[aria-label="進貨貨款"]')).includes('示範肉品行'), 'alias matched vendor')
  await p.screenshot({ path: S + '04-review.png' })
  // 修改一筆：停車費 → 100
  await p.getByRole('button', { name: /停車費/ }).click()
  await p.getByRole('dialog').getByLabel('金額').fill('100')
  await p.screenshot({ path: S + '05-edit-sheet.png' })
  await p.getByRole('button', { name: '儲存這筆' }).click()
  ok((await txt(p, '[aria-label="今日營運摘要"]')).includes('額外支出 $700'), 'live recalculation')
  // 儲存失敗 → 保留內容並重試
  await p.evaluate(() => { window.__orig = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('quota') } })
  await p.getByRole('button', { name: /確認全部記帳/ }).click()
  await p.waitForTimeout(300)
  ok(await p.getByRole('alert').getByText('手機儲存空間無法寫入').isVisible(), 'save failure message')
  ok(await p.getByText('確認記帳').first().isVisible(), 'review retained')
  await p.evaluate(() => { Storage.prototype.setItem = window.__orig })
  const before = await p.evaluate(() => JSON.parse(localStorage.getItem('boss-radar:v2')).txns.length)
  await p.getByRole('button', { name: /重試儲存/ }).dblclick()
  await p.waitForTimeout(400)
  const after = await p.evaluate(() => JSON.parse(localStorage.getItem('boss-radar:v2')).txns.length)
  ok(after - before === 9, `batch saved once (+${after - before})`)
  ok(await p.getByText('已記帳 9 筆').isVisible(), 'toast')
  ok(await p.getByText('今日營運').isVisible(), 'back home')
  await p.screenshot({ path: S + '06-home-after.png', fullPage: true })

  // 文字記帳＋待確認＋記住分類
  await p.getByRole('button', { name: '文字快速記帳' }).click()
  await p.getByLabel('口述內容').fill('買了一個東西300，肉品2200月結')
  await p.getByRole('button', { name: '整理成帳目' }).click()
  await p.waitForTimeout(200)
  ok(await p.getByText('待確認 1 筆').isVisible(), 'pending shown')
  ok(await p.getByRole('button', { name: '還有 1 筆待確認' }).isDisabled(), 'confirm blocked')
  await p.screenshot({ path: S + '07-pending.png' })
  await p.getByRole('button', { name: /一個東西/ }).click()
  await p.getByRole('dialog').getByRole('radio', { name: '額外支出' }).click()
  await p.getByRole('dialog').getByRole('radio', { name: '其他雜支' }).click()
  await p.getByRole('dialog').getByRole('checkbox').check()
  await p.getByRole('button', { name: '儲存這筆' }).click()
  await p.getByRole('button', { name: /確認全部記帳（2）/ }).click()
  await p.waitForTimeout(300)
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('boss-radar:v2')))
  ok(st.rules.some((r) => r.keyword === '一個東西' && r.sub === 'otherExpense'), 'rule remembered')

  // 手動記帳
  await p.getByRole('button', { name: '手動記帳' }).click()
  await p.getByRole('dialog').getByLabel('金額').fill('5000')
  await p.getByRole('dialog').getByRole('radio', { name: '非營業金流' }).click()
  await p.getByRole('dialog').getByRole('radio', { name: '老闆投入資金' }).click()
  await p.getByRole('dialog').getByLabel('名稱').fill('老闆週轉')
  await p.getByRole('button', { name: '儲存這筆' }).click()
  await p.getByRole('button', { name: /確認全部記帳（1）/ }).click()
  await p.waitForTimeout(300)
  ok(await p.getByText('非營業金流（淨額）').isVisible(), 'nonop shown separately')

  // 明細
  await p.getByRole('button', { name: '明細' }).click()
  await p.waitForTimeout(200)
  await p.screenshot({ path: S + '08-records.png', fullPage: true })
  await p.getByRole('radio', { name: '商品損耗' }).click()
  ok((await p.locator('section[aria-label] button').count()) > 0, 'filter loss')
  await p.getByRole('radio', { name: '全部' }).click()
  await p.getByRole('button', { name: /老闆週轉/ }).click()
  await p.getByRole('button', { name: '刪除這筆' }).click()
  await p.getByRole('button', { name: '確定刪除' }).click()
  ok(!(await p.getByRole('button', { name: /老闆週轉/ }).count()), 'deleted')
  await p.getByLabel('上個月').click()
  ok(await p.getByText('月結果').isVisible(), 'prev month')
  await p.getByLabel('下個月').click()

  // 廠商
  await p.getByRole('button', { name: '廠商', exact: true }).click()
  await p.waitForTimeout(200)
  await p.screenshot({ path: S + '09-vendors.png', fullPage: true })
  await p.getByRole('button', { name: /示範肉品行/ }).click()
  await p.screenshot({ path: S + '10-vendor-sheet.png' })
  const purchaseBefore = await p.evaluate(() => JSON.parse(localStorage.getItem('boss-radar:v2')).txns.filter((t) => t.cat === 'purchase').reduce((a, t) => a + t.amount, 0))
  await p.getByRole('button', { name: '全部付清' }).click()
  await p.waitForTimeout(200)
  const st2 = await p.evaluate(() => JSON.parse(localStorage.getItem('boss-radar:v2')))
  ok(st2.txns.filter((t) => t.vendorId === 'v-meat' && !t.paid).length === 0, 'paid off')
  ok(st2.txns.filter((t) => t.cat === 'purchase').reduce((a, t) => a + t.amount, 0) === purchaseBefore, 'purchase cost unchanged after pay')
  await p.getByRole('dialog').getByLabel('關閉').click()

  // 設定
  await p.getByRole('button', { name: '設定', exact: true }).click()
  await p.waitForTimeout(200)
  await p.screenshot({ path: S + '11-settings.png', fullPage: true })
  ok(await p.getByText('「一個東西」').isVisible(), 'memory listed')
  await p.getByLabel('期初庫存').fill('20000')
  await p.getByLabel('期末庫存').fill('18000')
  await p.getByRole('button', { name: '首頁' }).click()
  ok(!(await p.getByText('缺少期初與期末庫存').count()), 'profit available')
  ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'no h-scroll')
  // iPhone 平台提示
  await p.getByRole('button', { name: '一鍵語音記帳' }).click()
  ok(await p.getByText('Siri').isVisible(), 'ios note')
  await p.getByRole('button', { name: '返回' }).click()

  // 離線
  await p.evaluate(() => navigator.serviceWorker.ready)
  await p.reload(); await p.waitForTimeout(400)
  await ctx.setOffline(true)
  await p.reload()
  ok(await p.getByText('今日營運').isVisible(), 'offline')
  await ctx.setOffline(false)
  ok(errs.length === 0, 'console errors: ' + errs.join(' | '))

  // ---------- Android（不支援語音 → 備援）＋ V1 資料相容 ----------
  const ctx2 = await b.newContext({ ...devices['Pixel 7'] })
  await ctx2.addInitScript(() => { delete window.webkitSpeechRecognition; delete window.SpeechRecognition })
  await ctx2.addInitScript(() => {
    if (!localStorage.getItem('boss-radar:v1')) localStorage.setItem('boss-radar:v1', JSON.stringify({ version: 1, shopName: '舊版小店', onboarded: true, months: {}, entries: [{ id: 'a', date: new Date().toISOString().slice(0, 8) + '01', revenue: 15000, purchase: 5000 }] }))
  })
  const q = await ctx2.newPage()
  const errs2 = []
  q.on('pageerror', (e) => errs2.push(e.message))
  await q.goto(URL)
  ok(await q.getByRole('heading', { name: '舊版小店' }).isVisible(), 'v1 migrated shop')
  await q.getByRole('button', { name: '明細' }).click()
  ok(await q.getByText('營業收入（未分付款方式）').first().isVisible(), 'v1 entries migrated')
  ok(await q.evaluate(() => !!localStorage.getItem('boss-radar:v1') && !!localStorage.getItem('boss-radar:v2')), 'v1 kept, v2 written')
  await q.getByRole('button', { name: '首頁' }).click()
  await q.getByRole('button', { name: '一鍵語音記帳' }).click()
  ok(await q.getByText('不支援網頁語音辨識').isVisible(), 'fallback message')
  await q.screenshot({ path: S + '12-android-fallback.png' })
  ok(errs2.length === 0, 'android errors ' + errs2.join('|'))
  console.log(`pass ${pass} fail ${fail}`)
  if (fail) process.exitCode = 1
  await b.close()
})().catch((e) => { console.error(e); process.exit(1) })

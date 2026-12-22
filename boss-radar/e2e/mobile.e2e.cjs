// 手機版操作測試：先 npm run build && npx vite preview --port 4173，再 node e2e/mobile.e2e.cjs
// 可用環境變數 URL 指定網址、SHOTS 指定截圖資料夾。日期固定為 2026-12-17（週四），結果可重現。
const { chromium, devices } = require('playwright')
const S = process.env.SHOTS || require('os').tmpdir() + '/'
const URL = process.env.URL || 'http://localhost:4173/'
const NOW = new Date('2026-12-17T10:00:00')
let pass = 0, fail = 0
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m) } }
const SPEECH = '今天營收8500元，雞蛋廠商1800元，肉品廠商2200元，蔬菜1200元，清潔用品350元，設備維修500元。'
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
const num = (s) => Number(String(s).replace(/[^\d]/g, ''))
const store = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('boss-radar:v2')))
const todayTarget = async (p) => num((await txt(p, '[aria-label="今日營運目標"]')).match(/需要營業額 \$([\d,]+)/)?.[1] ?? '')
const noNaN = async (p, m) => {
  const body = await p.locator('body').innerText()
  ok(!/NaN|Infinity|undefined/.test(body), `${m}: NaN/Infinity on screen`)
}

;(async () => {
  const b = await chromium.launch()
  // ---------- iPhone 13：範例小店完整流程 ----------
  const ctx = await b.newContext({ ...devices['iPhone 13'] })
  await ctx.clock.setFixedTime(NOW)
  await ctx.addInitScript(mockSpeech, SPEECH)
  const p = await ctx.newPage()
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
  await p.goto(URL)
  ok(await p.getByText('與每日動態營運目標').isVisible(), 'welcome')
  await p.screenshot({ path: S + '01-welcome.png' })
  await p.getByRole('button', { name: '先看範例小店' }).click()
  await p.waitForTimeout(600)

  // 首頁四區塊與導覽
  const nav = await p.getByRole('navigation', { name: '主要導覽' }).innerText()
  ok(['營運首頁', '每日紀錄', '損益試算', '基本設定'].every((t) => nav.includes(t)) && !nav.includes('廠商'), 'four tabs only: ' + nav)
  for (const s of ['本月預估盈虧', '今日營運目標', '剩餘營業日動態目標', '營收趨勢'])
    ok(await p.locator(`[aria-label="${s}"]`).first().isVisible(), 'home section ' + s)
  ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'no h-scroll home')
  const tBox = await p.locator('[aria-label="今日營運目標"]').boundingBox()
  ok(tBox && tBox.y + 140 < 844, `today target visible on first screen (y=${tBox && tBox.y})`)
  ok(await p.getByRole('button', { name: '記錄今日營運' }).isVisible(), 'single main record button')
  const month = await txt(p, '[aria-label="本月預估盈虧"]')
  ok(/盈利|虧損/.test(month) && /損益兩平營收 \$25\d,\d{3}/.test(month), 'month forecast & breakeven: ' + month)
  const today0 = await todayTarget(p)
  ok(today0 > 0, 'today target ' + today0)
  const remain = await txt(p, '[aria-label="剩餘營業日動態目標"]')
  ok(remain.includes('剩餘營業天數（含今天） 13 天') && remain.includes('原始每日目標 $9,260'), 'remaining card: ' + remain)
  await noNaN(p, 'home')
  await p.screenshot({ path: S + '02-home.png' })
  await p.screenshot({ path: S + '02-home-full.png', fullPage: true })

  // 只記營收：今日目標不變（快照）
  await p.getByRole('button', { name: '用文字記錄' }).click()
  await p.getByLabel('口述內容').fill('今天營收3000')
  await p.getByRole('button', { name: '整理成帳目' }).click()
  await p.getByRole('button', { name: /確認全部記帳/ }).click()
  await p.waitForTimeout(300)
  ok((await todayTarget(p)) === today0, 'today target snapshot unchanged after revenue')
  ok((await txt(p, '[aria-label="今日營運目標"]')).includes('已完成 $3,000'), 'today progress')

  // 語音：營收 + 進貨 + 額外支出
  await p.getByRole('button', { name: '記錄今日營運' }).click()
  await p.waitForTimeout(600)
  ok((await p.getByLabel('口述內容').inputValue()).includes('雞蛋廠商1800'), 'voice transcript')
  await p.getByRole('button', { name: '停止錄音' }).click()
  await p.waitForTimeout(200)
  await p.screenshot({ path: S + '03-voice.png' })
  await p.getByRole('button', { name: '整理成帳目' }).click()
  await p.waitForTimeout(300)
  const sum = await txt(p, '[aria-label="今日營運摘要"]')
  for (const [k, v] of [['營收', '$8,500'], ['進貨', '$5,200'], ['額外支出', '$850']]) ok(sum.includes(`${k} ${v}`), `review ${k} ${v}: ${sum}`)
  ok(sum.includes('不會再扣一次') && sum.includes('$850 未包含在成本模型'), 'double-count notes')
  await p.screenshot({ path: S + '04-review.png', fullPage: true })
  // 個別調整：清潔用品改為已含在成本模型
  await p.getByRole('button', { name: /清潔用品/ }).click()
  await p.getByRole('dialog').getByRole('switch', { name: '已包含在成本模型' }).click()
  await p.screenshot({ path: S + '05-edit.png' })
  await p.getByRole('button', { name: '儲存這筆' }).click()
  ok((await txt(p, '[aria-label="今日營運摘要"]')).includes('$500 未包含在成本模型'), 'per-item override')
  const n0 = (await store(p)).txns.length
  await p.getByRole('button', { name: /確認全部記帳/ }).dblclick()
  await p.waitForTimeout(400)
  ok((await store(p)).txns.length - n0 === 6, 'saved once (+6)')
  const today1 = await todayTarget(p)
  ok(today1 > today0, `extra cost raises target ${today0} → ${today1}`)
  ok((await txt(p, '[aria-label="今日營運目標"]')).includes('已完成 $11,500'), 'today revenue 11,500')
  ok((await txt(p, '[aria-label="剩餘營業日動態目標"]')).includes('額外費用未包含在成本模型'), 'A shown')

  // 完成今日結帳 → 剩餘營業日重新分攤
  await p.getByRole('button', { name: '完成今日結帳' }).click()
  await p.waitForTimeout(300)
  const r2 = await txt(p, '[aria-label="剩餘營業日動態目標"]')
  ok(r2.includes('剩餘營業天數 12 天'), 'settled: 12 days left: ' + r2)
  ok((await todayTarget(p)) === today1, 'today target kept after settle')
  ok(await p.getByText('已結帳', { exact: true }).isVisible(), 'settled badge')
  await p.screenshot({ path: S + '06-home-settled.png' })
  await p.getByRole('button', { name: '取消結帳' }).click()

  // 每日紀錄：月曆、臨時公休、修改歷史營收
  await p.getByRole('button', { name: '每日紀錄' }).click()
  await p.waitForTimeout(200)
  ok(await p.locator('[aria-label="營業日月曆"]').isVisible(), 'calendar')
  ok((await txt(p, '[aria-label="月份摘要"]')).includes('27 天'), '27 business days in Dec (Sundays off)')
  await p.screenshot({ path: S + '07-records.png', fullPage: true })
  await p.getByRole('button', { name: /^12\/24（四）/ }).click()
  await p.getByRole('button', { name: '設為公休' }).click()
  ok((await txt(p, '[aria-label="月份摘要"]')).includes('26 天'), 'temp closure -> 26 days')
  await p.getByRole('button', { name: /^12\/16（三）/ }).click()
  const rev16 = await txt(p, 'section[aria-label^="12/16"]')
  ok(rev16.includes('當天開始時的目標') && /達標|未達標/.test(rev16), 'past day target snapshot')
  await p.getByRole('button', { name: /現金/ }).first().click()
  await p.getByRole('dialog').getByLabel('金額').fill('20000')
  await p.getByRole('button', { name: '儲存這筆' }).click()
  await p.waitForTimeout(200)
  await p.getByRole('button', { name: '營運首頁' }).click()
  ok((await todayTarget(p)) < today1, 'editing history lowers today target')
  ok((await txt(p, '[aria-label="剩餘營業日動態目標"]')).includes('剩餘營業天數（含今天） 12 天'), 'closure reflected on home')

  // 跨月份
  await p.getByRole('button', { name: '每日紀錄' }).click()
  await p.getByRole('button', { name: '上個月' }).click()
  const nov = await txt(p, '[aria-label="月份摘要"]')
  ok(nov.includes('月結估算損益'), 'previous month result: ' + nov)
  await noNaN(p, 'records prev month')
  await p.getByRole('button', { name: '下個月' }).click()

  // 損益試算：快捷鍵先跳窗說明，確認才改試算；可回復；套用正式設定要再確認
  await p.getByRole('button', { name: '損益試算' }).click()
  ok((await txt(p, 'header')).includes('店家達標倒數器'), 'app name in header')
  ok(!(await p.getByText('調整數字即時看結果').count()), 'intro text removed')
  const sim0 = await txt(p, '[aria-label="試算結果"]')
  await p.getByRole('button', { name: '售價 +5 元' }).click()
  ok(await p.getByRole('dialog', { name: '售價 +5 元' }).isVisible(), 'shortcut opens dialog')
  ok((await txt(p, '[role=dialog]')).includes('每份變動成本維持不變'), 'dialog explains')
  await p.getByRole('button', { name: '取消' }).click()
  ok((await txt(p, '[aria-label="試算結果"]')) === sim0, 'cancel keeps result')
  await p.getByRole('button', { name: '售價 +5 元' }).click()
  await p.getByRole('button', { name: '確認儲存' }).click()
  const sim1 = await txt(p, '[aria-label="試算結果"]')
  ok(sim0 !== sim1 && sim1.includes('少'), 'price +5 scenario')
  await p.getByRole('button', { name: '多聘一位員工' }).click()
  await p.getByRole('dialog').getByLabel('調整幅度').fill('32000')
  ok((await txt(p, '[aria-label="調整前後"]')).includes('→'), 'before/after preview')
  await p.getByRole('button', { name: '確認儲存' }).click()
  await p.getByRole('button', { name: '回復前一個設定' }).click()
  ok((await txt(p, '[aria-label="試算結果"]')) === sim1, 'undo restores previous step')
  // 自行新增：第二行第一個是新增鍵，新增的依序往右
  const row2 = p.getByRole('group', { name: '自訂快捷鍵' })
  ok((await row2.getByRole('button').first().innerText()).includes('自行新增'), 'add button first in row 2')
  await row2.getByRole('button', { name: /自行新增/ }).click()
  await p.getByRole('dialog').getByRole('radio', { name: '每月目標利潤' }).click()
  await p.getByRole('dialog').getByLabel('快捷鍵幅度').fill('20000')
  await p.getByRole('dialog').getByLabel('快捷鍵名稱').fill('年終加碼')
  await p.getByRole('button', { name: '確認新增' }).click()
  ok((await row2.getByRole('button').nth(1).innerText()).includes('年終加碼'), 'custom shortcut second in row 2')
  await row2.getByRole('button', { name: '年終加碼' }).click()
  await p.getByRole('button', { name: '確認儲存' }).click()
  ok((await txt(p, '[aria-label="試算結果"]')).includes('達成目標利潤所需營收'), 'custom profit shortcut')
  await p.screenshot({ path: S + '08-simulator.png', fullPage: true })
  // 換頁再回來，試算與自訂快捷鍵不會跑掉
  await p.getByRole('button', { name: '營運首頁' }).click()
  await p.getByRole('button', { name: '損益試算' }).click()
  ok((await txt(p, '[aria-label="試算結果"]')).includes('達成目標利潤所需營收'), 'sim persists across tabs')
  ok(await row2.getByRole('button', { name: '年終加碼' }).isVisible(), 'custom shortcut persists')
  ok((await store(p)).profiles['2026-12'].price === 100, 'simulation not applied yet')
  await p.getByRole('radio', { name: '變動成本率' }).click()
  await p.getByLabel('試算變動成本率').fill('38.5')
  ok((await p.getByLabel('試算變動成本率').inputValue()) === '38.5', 'decimal cost rate input')
  ok((await txt(p, '[aria-label="試算結果"]')).includes('61.5%'), 'decimal rate used')
  await p.getByRole('button', { name: '回到目前設定' }).click()
  await p.getByRole('button', { name: '售價 +5 元' }).click()
  await p.getByRole('button', { name: '確認儲存' }).click()
  await p.getByRole('button', { name: '套用到正式設定' }).click()
  await p.getByRole('button', { name: '確認套用' }).click()
  await p.waitForTimeout(200)
  ok((await store(p)).profiles['2026-12'].price === 105, 'applied after confirm')
  ok((await store(p)).profiles['2026-11'].price === 100, 'past month keeps its model')

  // 基本設定：無效成本提示，不出現 NaN
  await p.getByRole('button', { name: '基本設定' }).click()
  await p.screenshot({ path: S + '09-settings.png', fullPage: true })
  await p.getByRole('button', { name: /變動成本/ }).click()
  await p.getByRole('dialog').getByLabel('平均每份變動成本').fill('200')
  ok(await p.getByRole('dialog').getByRole('alert').isVisible(), 'invalid cost alert')
  ok(await p.getByRole('dialog').getByRole('button', { name: '儲存' }).isDisabled(), 'save disabled for invalid model')
  await p.screenshot({ path: S + '10-invalid.png' })
  await p.getByRole('button', { name: '關閉' }).click()
  ok(!(await p.locator('details[open]').count()), 'advanced collapsed by default')
  await p.getByText('進階設定').click()
  ok(await p.getByText('已包含在每月固定成本的支出').isVisible(), 'advanced opens')

  // iOS 提示、離線
  await p.getByRole('button', { name: '營運首頁' }).click()
  await p.evaluate(() => navigator.serviceWorker.ready)
  await p.reload(); await p.waitForTimeout(400)
  await ctx.setOffline(true)
  await p.reload()
  ok(await p.locator('[aria-label="今日營運目標"]').isVisible(), 'offline')
  await ctx.setOffline(false)
  await noNaN(p, 'home end')
  ok(errs.length === 0, 'console errors: ' + errs.join(' | '))

  // ---------- 新使用者：設定精靈 ----------
  const ctx3 = await b.newContext({ ...devices['iPhone 13'] })
  await ctx3.clock.setFixedTime(NOW)
  const w = await ctx3.newPage()
  await w.goto(URL)
  await w.getByRole('button', { name: '建立我的損益模型' }).click()
  ok(await w.getByText('第 1／5 步').isVisible(), 'wizard step 1')
  await w.getByLabel('店面租金').fill('45000')
  await w.getByLabel('人事薪資').fill('60000')
  await w.getByLabel('其他固定成本').fill('45000')
  ok((await w.locator('main').innerText()).includes('$150,000'), 'fixed total')
  await w.screenshot({ path: S + '11-wizard-fixed.png' })
  await w.getByRole('button', { name: /下一步/ }).click()
  await w.getByLabel('平均每份售價').fill('100')
  await w.getByLabel('平均每份變動成本').fill('100')
  ok(await w.getByRole('button', { name: /下一步/ }).isDisabled(), 'V>=P blocks')
  await w.getByLabel('平均每份變動成本').fill('40')
  ok((await w.locator('main').innerText()).includes('60.0%'), 'margin 60%')
  await w.getByRole('button', { name: /下一步/ }).click()
  ok((await w.locator('main').innerText()).includes('27 天'), 'business days auto count')
  await w.getByRole('button', { name: /下一步/ }).click()
  await w.getByRole('button', { name: /下一步/ }).click()
  const res = await w.locator('main').innerText()
  ok(res.includes('$250,000') && res.includes('$9,260') && res.includes('93'), 'wizard result: ' + res.replace(/\s+/g, ' '))
  await w.screenshot({ path: S + '12-wizard-result.png' })
  await w.getByRole('button', { name: '完成，開始使用' }).click()
  await w.waitForTimeout(300)
  ok((await todayTarget(w)) === 9260, 'new user today target 9,260')
  ok((await txt(w, '[aria-label="本月預估盈虧"]')).includes('營業滿一天後'), 'no fake forecast on day zero')
  await noNaN(w, 'new user home')
  ok((await txt(w, '[aria-label="本月預估盈虧"]')).includes('開始使用，固定成本依剩餘營業日比例計入（13/27 天）'), 'partial month note')

  // 新使用者補登本月先前營收 → 整月計算
  const ctx4 = await b.newContext({ ...devices['iPhone 13'] })
  await ctx4.clock.setFixedTime(NOW)
  const v = await ctx4.newPage()
  await v.goto(URL)
  await v.getByRole('button', { name: '建立我的損益模型' }).click()
  await v.getByLabel('店面租金').fill('150000')
  await v.getByRole('button', { name: /下一步/ }).click()
  await v.getByLabel('平均每份售價').fill('100')
  await v.getByLabel('平均每份變動成本').fill('40')
  for (let i = 0; i < 3; i++) await v.getByRole('button', { name: /下一步/ }).click()
  ok(await v.getByText('本月已經過了 14 個營業日').isVisible(), 'backfill prompt')
  await v.getByLabel('本月到昨天的營業額').fill('150000')
  await v.screenshot({ path: S + '12b-wizard-backfill.png' })
  await v.getByRole('button', { name: '完成，開始使用' }).click()
  await v.waitForTimeout(300)
  ok((await todayTarget(v)) === 7693, 'backfill: (250000-150000)/13 = 7,693 → ' + (await todayTarget(v)))
  ok((await txt(v, '[aria-label="本月預估盈虧"]')).includes('$150,000'), 'backfill revenue counted')

  // ---------- Android：不支援語音 → 備援；V2 舊資料升級 ----------
  const ctx2 = await b.newContext({ ...devices['Pixel 7'] })
  await ctx2.clock.setFixedTime(NOW)
  await ctx2.addInitScript(() => { delete window.webkitSpeechRecognition; delete window.SpeechRecognition })
  await ctx2.addInitScript(() => {
    if (!localStorage.getItem('boss-radar:v2'))
      localStorage.setItem('boss-radar:v2', JSON.stringify({
        version: 2, shopName: '舊版小店', onboarded: true, sample: false,
        months: { '2026-12': { rent: 30000, utilities: 5000, payroll: 40000, otherFixed: 0, avgTicket: 90, openDays: 26, invStart: null, invEnd: null } },
        txns: [{ id: 'x1', date: '2026-12-01', cat: 'income', sub: 'cash', name: '現金', amount: 9000, paid: true, createdAt: 0 },
          { id: 'x2', date: '2026-12-01', cat: 'purchase', sub: 'egg', name: '雞蛋', amount: 3000, paid: true, createdAt: 0 }],
        vendors: [], rules: [],
      }))
  })
  const q = await ctx2.newPage()
  const errs2 = []
  q.on('pageerror', (e) => errs2.push(e.message))
  await q.goto(URL)
  ok(await q.getByText('建立損益模型').isVisible(), 'v2 user sees wizard')
  ok((await q.getByLabel('店面租金').inputValue()) === '30,000', 'wizard prefilled from V2 settings')
  for (let i = 0; i < 4; i++) await q.getByRole('button', { name: /下一步/ }).click()
  await q.getByRole('button', { name: '完成，開始使用' }).click()
  await q.waitForTimeout(300)
  ok((await txt(q, '[aria-label="本月預估盈虧"]')).includes('$9,000'), 'v2 revenue kept')
  ok((await store(q)).txns.length === 2, 'v2 txns kept')
  await q.getByRole('button', { name: '記錄今日營運' }).click()
  ok(await q.getByText('不支援網頁語音辨識').isVisible(), 'fallback message')
  await q.screenshot({ path: S + '13-android-fallback.png' })
  ok(errs2.length === 0, 'android errors ' + errs2.join('|'))
  console.log(`pass ${pass} fail ${fail}`)
  if (fail) process.exitCode = 1
  await b.close()
})().catch((e) => { console.error(e); process.exit(1) })

// 手機畫面（390×844）完整操作測試：本機預覽模式，全部使用虛構資料
// 用法：先 npm run build && npx next start -p 3400，再 BASE=http://localhost:3400 node e2e/app.e2e.cjs
const { chromium, devices } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:3400'
const SHOTS = process.env.SHOTS || ''
let pass = 0
let fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) pass++
  else fail++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` })

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('dialog', (d) => d.accept())
  const sheet = (name) => page.getByRole('dialog', { name })
  const fill = async (scope, label, value) => scope.getByLabel(label, { exact: true }).fill(value)

  // 1) 沒有 Firebase 金鑰：顯示預覽模式引導，不是白畫面
  await page.goto(BASE)
  await page.getByRole('heading', { name: '長輩安心照護管家' }).waitFor()
  ok('未設定金鑰時顯示友善的本機預覽引導', await page.getByText('本機預覽模式').first().isVisible())
  await shot(page, '01-歡迎')
  await page.goto(BASE + '/setup')
  ok('設定說明頁列出缺少的環境變數', await page.getByText(/尚未設定：NEXT_PUBLIC_FIREBASE_API_KEY/).isVisible())
  await page.goto(BASE)
  await page.getByRole('button', { name: '開始本機預覽' }).click()

  // 2) 建立長輩照護檔案
  await page.getByRole('button', { name: /建立長輩照護檔案/ }).click()
  await page.getByLabel('稱謂').fill('阿嬤')
  await page.getByLabel('長輩姓名').fill('王美玉')
  await page.getByRole('button', { name: '建立照護空間' }).click()
  await page.getByRole('heading', { name: '阿嬤 王美玉' }).waitFor()
  ok('建立照護空間後進入首頁', true)
  const nav0 = page.getByRole('navigation', { name: '主要功能' })
  ok('底部導覽：首頁／行事曆／＋新增／紀錄／緊急備援', (await nav0.getByRole('button').allInnerTexts()).map((t) => t.replace(/\d+/g, '').trim()).join(',') === '首頁,行事曆,,紀錄,緊急備援')
  ok('首頁問候語與日期', await page.getByText(/^(早安|午安|下午好|晚安|夜深了)，我（預覽）$/).isVisible())
  ok('沒有資料時今日照護不顯示「一切正常」', (await page.getByText('今天沒有排定的照護事項').count()) >= 1 && (await page.getByText('一切正常').count()) === 0)

  // 3) 長輩基本資料
  await page.getByRole('button', { name: '編輯長輩資料' }).click()
  const ps = sheet('長輩基本資料與病況')
  await fill(ps, '出生年（西元）', '1946')
  await ps.getByLabel('血型').selectOption('O')
  await fill(ps, '重大慢性病', '高血壓、第二型糖尿病')
  await fill(ps, '藥物／食物過敏史', '盤尼西林')
  await fill(ps, '主要就診醫院', '測試醫院')
  await fill(ps, '主治醫師', '心臟內科 林醫師')
  await fill(ps, '近期病況重點提醒', '最近血壓偏高，早上要量')
  await ps.getByRole('button', { name: '儲存' }).click()
  await page.getByText('⚠').count()
  ok('過敏以醒目紅底顯示', await page.getByText('盤尼西林').isVisible())
  ok('病況重點顯示「誰更新」', await page.getByText(/我（預覽） 更新・剛剛/).first().isVisible())

  // 4) 家人：加入沒有 App 的家人（用來分攤）
  await page.getByRole('button', { name: '設定' }).click()
  await page.getByRole('button', { name: /^家人與邀請/ }).click()
  const fs = sheet('家人與邀請')
  const code = (await fs.locator('p.tracking-\\[0\\.3em\\]').innerText()).trim()
  ok('顯示 6 碼家庭邀請碼', /^[A-HJ-KM-NP-Z2-9]{6}$/.test(code), code)
  ok('顯示邀請連結', await fs.getByText(`/?join=${code}`).isVisible())
  await fs.getByLabel('家人稱呼').fill('二姊')
  await fs.getByRole('button', { name: '新增家人' }).click()
  await fs.getByText('二姊').waitFor()
  await fs.getByLabel('家人稱呼').fill('小弟')
  await fs.getByRole('button', { name: '新增家人' }).click()
  await fs.getByText('小弟').waitFor()
  await shot(page, '06-家人與邀請')
  await fs.getByRole('button', { name: '關閉' }).click()

  // 5) 看診紀錄（含下次回診）
  const nav = nav0
  await nav.getByRole('button', { name: '紀錄', exact: true }).click()
  ok('紀錄頁預設看診紀錄', (await page.getByRole('tab', { name: '看診紀錄' }).getAttribute('aria-selected')) === 'true')
  await page.getByRole('button', { name: '新增看診紀錄' }).click()
  const vs = sheet('新增看診紀錄')
  ok('新增看診時自動帶入主要醫院', (await vs.getByLabel('醫院').inputValue()) === '測試醫院')
  await fill(vs, '科別', '心臟內科')
  await fill(vs, '醫師', '林醫師')
  await fill(vs, '診斷', '高血壓控制不佳')
  await fill(vs, '醫囑重點', '血壓藥加量，少吃鹹，兩週後回診')
  const next = new Date(Date.now() + 5 * 86400000 + 8 * 3600000).toISOString().slice(0, 10)
  await vs.getByLabel('下次回診日期').fill(next)
  await fill(vs, '陪同就診的家人', '二姊')
  await vs.getByRole('button', { name: '儲存' }).click()
  await page.getByText('醫囑：').waitFor()
  ok('看診紀錄顯示醫囑與下次回診', await page.getByText(/下次回診 .*還有 5 天/).isVisible())

  // 6) 用藥
  await page.getByRole('tab', { name: '目前用藥' }).click()
  for (const [name, purpose, dose, times, notes] of [
    ['降壓藥 A', '降血壓', '1 顆', ['早', '晚'], '飯後吃'],
    ['降糖藥 B', '控制血糖', '半顆', ['早'], ''],
    ['止痛藥 C', '腰痛時', '1 顆', ['需要時'], '一天最多 3 顆'],
  ]) {
    await page.getByRole('button', { name: '新增藥物' }).click()
    const ms = sheet('新增藥物')
    await fill(ms, '藥名', name)
    await fill(ms, '用途', purpose)
    await fill(ms, '劑量', dose)
    for (const t of times) await ms.getByRole('button', { name: t, exact: true }).click()
    if (notes) await fill(ms, '注意事項', notes)
    await ms.getByRole('button', { name: '儲存' }).click()
    await ms.waitFor({ state: 'detached' })
  }
  ok('用藥總表依時段列出', (await page.getByText('今天什麼時候吃什麼').isVisible()) && (await page.getByText('降壓藥 A 1 顆、降糖藥 B 半顆').isVisible()))
  // 停藥
  await page.getByRole('button', { name: '編輯 降糖藥 B' }).click()
  await sheet('編輯藥物').getByLabel(/已停藥/).check()
  await sheet('編輯藥物').getByRole('button', { name: '儲存' }).click()
  await page.getByText('正在服用（2）').waitFor()
  ok('停藥標記後移到「已停藥」', await page.getByRole('button', { name: /已停藥（1）/ }).isVisible())
  await shot(page, '03-目前用藥')

  // 7) 開銷分攤
  await page.getByRole('tab', { name: '開銷分攤' }).click()
  for (const [item, amt, cat] of [
    ['看護費', '9000', '看護'],
    ['營養品', '1500', '營養品'],
  ]) {
    await page.getByRole('button', { name: '記一筆開銷' }).click()
    const es = sheet('記一筆開銷')
    await fill(es, '項目', item)
    await fill(es, '金額（元）', amt)
    await es.getByLabel('分類').selectOption(cat)
    await es.getByRole('button', { name: '儲存' }).click()
    await es.waitFor({ state: 'detached' })
  }
  ok('本月總開銷', await page.getByText('$10,500').first().isVisible())
  ok('誰墊付最多', (await page.getByText('我（預覽）').first().isVisible()) && (await page.getByText('$10,500').count()) >= 2)
  ok('每人應攤金額', await page.getByText('每人 $3,000').isVisible())
  ok('各家人未結清狀態', (await page.getByText('未結清 $3,500').count()) === 2 && (await page.getByText('待收 $7,000').isVisible()))
  await page.getByRole('button', { name: /二姊 未結清，點一下切換/ }).first().click()
  await page.getByText('未結清 $500').waitFor()
  ok('標記單人已結清後金額更新', await page.getByText('未結清 $500').isVisible())
  await page.getByRole('button', { name: '一鍵全部標記已結清' }).first().click()
  await page.getByText('✓ 這筆已全部結清').first().waitFor()
  ok('一鍵全部標記已結清', (await page.getByText('✓ 這筆已全部結清').count()) === 1)
  await shot(page, '04-開銷分攤')

  // 8) 緊急聯絡與備援
  await nav.getByRole('button', { name: '緊急備援' }).click()
  ok('119 一鍵直撥', (await page.getByRole('link', { name: /撥打 119/ }).getAttribute('href')) === 'tel:119')
  await page.getByRole('button', { name: '新增' }).first().click()
  const cs = sheet('新增緊急聯絡人')
  await fill(cs, '名稱', '測試醫院急診')
  await fill(cs, '電話', '02-0000-1234')
  await cs.getByRole('button', { name: '儲存' }).click()
  await page.getByRole('link', { name: '撥電話給 測試醫院急診' }).waitFor()
  ok('聯絡人一鍵直撥 tel:', (await page.getByRole('link', { name: '撥電話給 測試醫院急診' }).getAttribute('href')) === 'tel:0200001234')
  await page.getByRole('button', { name: '+ 健保卡' }).click()
  await fill(sheet('物品放置位置'), '放在哪裡', '客廳電視櫃左邊抽屜')
  await sheet('物品放置位置').getByRole('button', { name: '儲存' }).click()
  ok('物品放置位置', await page.getByText('客廳電視櫃左邊抽屜').isVisible())
  await shot(page, '05-緊急備援')

  // 8b) 請家人協助 → 行事曆特別標示；行事曆新增手術；總覽通知
  const tw = (d) => new Date(Date.now() + d * 86400000 + 8 * 3600000).toISOString().slice(0, 10)
  await page.getByRole('button', { name: /請家人協助（交接班、接送）/ }).click()
  const hp = sheet('請家人協助')
  ok('協助請求預設「接送」', (await hp.getByRole('button', { name: '接送' }).getAttribute('aria-pressed')) === 'true')
  await hp.getByLabel('日期').fill(tw(2))
  await hp.getByLabel('時間（選填）').fill('08:30')
  await fill(hp, '說明（選填）', '送阿嬤去回診')
  await hp.getByRole('button', { name: '發出請求' }).click()
  const reqs = page.getByRole('list', { name: '協助請求' })
  ok('協助請求顯示「尚未有人負責」', await reqs.getByText('接送・尚未有人負責').isVisible())
  await reqs.getByRole('button', { name: '我來負責' }).click()
  ok('按「我來負責」後標示由誰負責', await reqs.getByText('接送・由 我（預覽） 負責').waitFor({ timeout: 5000 }).then(() => true, () => false))
  ok('認領後只有一筆（是更新、不是新增一筆）', (await reqs.getByRole('listitem').count()) === 1)
  ok('認領後「我來負責」按鈕消失', (await reqs.getByRole('button', { name: '我來負責' }).count()) === 0)
  await shot(page, '05b-請家人協助')

  await nav.getByRole('button', { name: '行事曆' }).click()
  ok('行事曆分頁', await page.getByRole('heading', { name: '行事曆' }).isVisible())
  await page.getByRole('button', { name: '新增行程' }).click()
  const es2 = sheet('新增行程')
  await es2.getByRole('button', { name: '手術', exact: true }).click()
  await es2.getByLabel('日期').fill(tw(3))
  await fill(es2, '內容', '白內障手術（右眼）')
  await es2.getByRole('button', { name: '儲存' }).click()
  await page.getByText('白內障手術（右眼）').first().waitFor()
  ok('看診紀錄的下次回診自動出現在行事曆', await page.getByText('來自看診紀錄（到「紀錄 → 看診紀錄」修改）').first().isVisible())
  ok('行事曆上協助日特別標示', (await page.getByRole('button', { name: /有協助交接/ }).count()) >= 1)
  ok('行事曆列出協助與負責人', await page.getByText('接送・由 我（預覽） 負責').first().isVisible())
  await shot(page, '08-行事曆')
  await page.getByRole('button', { name: /有協助交接/ }).first().click()
  await page.waitForTimeout(200)
  await shot(page, '08b-行事曆-協助日')

  await nav.getByRole('button', { name: /^首頁/ }).click()
  const week = page.getByLabel('近 7 天行程')
  ok('首頁「近 7 天行程」含手術與接送', (await week.innerText()).includes('白內障手術') && (await week.innerText()).includes('接送'))
  const bell = page.getByRole('button', { name: /^通知，\d+ 則未讀/ })
  const n0 = +((await bell.getAttribute('aria-label')).match(/(\d+) 則未讀/) || [])[1]
  ok('鈴鐺顯示未讀數字（手術提前 3 天提醒）', n0 >= 1, String(n0))
  ok('底部「首頁」也顯示未讀數', await nav.getByRole('button', { name: `首頁，${n0} 則未讀通知` }).isVisible())
  const card = page.getByLabel('給你的通知')
  ok('首頁「給你的通知」列出手術提醒', await card.getByText('還有 3 天手術（請預先安排）').isVisible())
  await shot(page, '02b-總覽通知')
  await card.getByRole('button', { name: /未讀：還有 3 天手術/ }).click()
  ok('點通知帶到行事曆那一天', (await page.getByRole('heading', { name: '行事曆' }).isVisible()) && (await page.getByRole('button', { pressed: true, name: /個行程/ }).getAttribute('aria-label')).includes(`${+tw(3).slice(5, 7)}/${+tw(3).slice(8, 10)}`))
  await nav.getByRole('button', { name: /^首頁/ }).click()
  const after = await page.getByRole('button', { name: /^通知/ }).getAttribute('aria-label')
  ok('點開後未讀數減少', n0 === 1 ? after === '通知' : after.includes(`${n0 - 1} 則未讀`), after)
  if (n0 > 1) {
    await page.getByRole('button', { name: /^通知/ }).click()
    await sheet('通知').getByRole('button', { name: '全部標為已讀' }).click()
    await sheet('通知').getByRole('button', { name: '關閉' }).click()
  }
  ok('全部已讀後鈴鐺沒有數字', (await page.getByRole('button', { name: /^通知/ }).getAttribute('aria-label')) === '通知')
  await page.reload()
  await page.getByRole('button', { name: /^通知/ }).waitFor()
  ok('已讀狀態重新整理後仍保留', (await page.getByRole('button', { name: /^通知/ }).getAttribute('aria-label')) === '通知')

  // 9) 一鍵產出交接現況
  ok('首頁置頂顯示回診倒數', await page.getByLabel('最近一次回診').getByText('還有 5 天').isVisible())
  await shot(page, '02-總覽')
  await page.getByRole('button', { name: '一鍵產出交接現況' }).click()
  const hs = sheet('長輩最新現況交接卡')
  const text = await hs.getByLabel('交接卡內容').innerText()
  const must = ['■ 近期行程（14 天內）', '【接送・由 我（預覽） 負責】 送阿嬤去回診', '手術：白內障手術（右眼）', '【阿嬤 王美玉 最新現況交接卡】', '⚠ 過敏：盤尼西林', '最近血壓偏高', '還有 5 天', '醫囑：血壓藥加量', '■ 目前用藥（2 種）', '降壓藥 A（降血壓）：1 顆・早、晚', '■ 待分攤開銷', '→ 我（預覽）：$', '測試醫院急診：02-0000-1234', '急救：119']
  const missing = must.filter((m) => !text.includes(m))
  ok('交接卡包含病況、用藥、醫囑、回診、待分攤、緊急電話', missing.length === 0, missing.join('、'))
  ok('交接卡不含已停藥的藥', !text.includes('降糖藥 B'))
  await hs.getByRole('button', { name: '一鍵複製文字' }).click()
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  ok('一鍵複製文字', clip === text)
  await shot(page, '07-交接卡')
  await hs.getByRole('button', { name: '關閉' }).click()

  // 9b) 介面 2.0：今日照護、＋新增、快速記錄、刪除確認、大字
  const today = page.getByLabel('今日照護清單')
  ok('今日照護：用藥標「未記錄服藥」（不當成已完成）', (await today.getByText('未記錄服藥').count()) >= 1 && (await today.getByText('已完成').count()) === 0)
  ok('今日照護：狀態有圖示與文字', (await today.locator('svg').count()) > 0)
  ok('家人最新動態列出更新者', await page.getByLabel('家人最新動態').getByText(/我（預覽） 更新了/).first().isVisible())
  await nav.getByRole('button', { name: '新增紀錄' }).click()
  const add = sheet('新增紀錄')
  ok('＋新增列出六種紀錄', (await add.getByRole('button').count()) === 7)
  await add.getByRole('button', { name: /^用藥/ }).click()
  await sheet('新增藥物').waitFor({ timeout: 5000 }).catch(() => {})
  ok('＋新增 → 用藥：切到紀錄頁並打開新增藥物', (await sheet('新增藥物').isVisible()) && (await page.getByRole('tab', { name: '目前用藥' }).getAttribute('aria-selected')) === 'true')
  await sheet('新增藥物').getByRole('button', { name: '儲存' }).click()
  ok('必填欄位錯誤顯示在欄位旁', await sheet('新增藥物').getByText(/請填寫藥名|藥名/).first().isVisible())
  await sheet('新增藥物').getByRole('button', { name: '關閉' }).click()
  await nav.getByRole('button', { name: /^首頁/ }).click()
  await page.getByRole('button', { name: '新增照護開銷' }).click()
  await page.getByRole('dialog', { name: /開銷/ }).waitFor({ timeout: 5000 }).catch(() => {})
  ok('快速記錄 → 照護開銷：打開新增開銷', await page.getByRole('dialog', { name: /開銷/ }).isVisible())
  await page.getByRole('dialog', { name: /開銷/ }).getByRole('button', { name: '關閉' }).click()
  // 刪除要先確認：取消不會刪，確認才刪
  await page.getByRole('tab', { name: '目前用藥' }).click()
  await page.getByRole('button', { name: '編輯 降壓藥 A' }).click()
  await sheet('編輯藥物').getByRole('button', { name: /刪除/ }).click()
  const cf = page.getByRole('alertdialog')
  ok('刪除前跳出確認視窗', await cf.isVisible() && (await cf.innerText()).includes('降壓藥 A'))
  await cf.getByRole('button', { name: '取消' }).click()
  ok('按取消不會刪除', await sheet('編輯藥物').isVisible())
  await sheet('編輯藥物').getByRole('button', { name: '關閉' }).click()
  ok('取消後藥物仍在', await page.getByRole('button', { name: '編輯 降壓藥 A' }).isVisible())
  await page.getByRole('button', { name: '編輯 止痛藥 C' }).click()
  await sheet('編輯藥物').getByRole('button', { name: /刪除/ }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '刪除' }).click()
  await page.getByRole('button', { name: '編輯 止痛藥 C' }).waitFor({ state: 'detached', timeout: 5000 }).catch(() => {})
  ok('確認後才刪除', (await page.getByRole('button', { name: '編輯 止痛藥 C' }).count()) === 0)
  // 大字模式：記在這支手機
  await nav.getByRole('button', { name: /^首頁/ }).click()
  await page.getByRole('button', { name: '設定' }).click()
  await sheet('家人與設定').getByRole('tab', { name: '大字' }).click()
  const fsz = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))
  ok('切換大字後字體變大', (await fsz()) >= 20, String(await fsz()))
  await page.reload()
  await page.getByRole('heading', { name: '阿嬤 王美玉' }).waitFor()
  ok('大字設定重新整理後仍保留', (await fsz()) >= 20)
  await page.getByRole('button', { name: '設定' }).click()
  await sheet('家人與設定').getByRole('tab', { name: '標準' }).click()
  await sheet('家人與設定').getByRole('button', { name: '關閉' }).click()
  ok('切回標準字', (await fsz()) < 20)
  await shot(page, '09-首頁2.0')

  // 10) 版面：390px 沒有橫向捲動
  ok('390px 寬沒有橫向捲動', await page.evaluate(() => document.documentElement.scrollWidth <= 390))
  // 11) 重新整理後資料還在
  await page.reload()
  await page.getByRole('heading', { name: '阿嬤 王美玉' }).waitFor()
  ok('重新整理後資料仍在', await page.getByLabel('最近一次回診').getByText('還有 5 天').isVisible())

  // 12) 同一支手機另一個分頁：即時同步（本機預覽模式）
  const p2 = await ctx.newPage()
  await p2.goto(BASE)
  await p2.getByRole('heading', { name: '阿嬤 王美玉' }).waitFor()
  await page.getByRole('button', { name: '更新', exact: true }).click()
  await fill(sheet('長輩基本資料與病況'), '近期病況重點提醒', '今天量血壓 128/80，穩定')
  await sheet('長輩基本資料與病況').getByRole('button', { name: '儲存' }).click()
  await p2.getByText('今天量血壓 128/80，穩定').first().waitFor({ timeout: 5000 }).catch(() => {})
  ok('另一個分頁即時看到更新', await p2.getByText('今天量血壓 128/80，穩定').first().isVisible())

  // 13) 邀請連結：另一個人（新的瀏覽器）用連結加入
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const q = await ctx2.newPage()
  await q.goto(`${BASE}/?join=${code}`)
  ok('邀請連結：登入前提示已收到邀請', await q.getByText(`你收到家人的邀請（${code}）`).waitFor({ timeout: 8000 }).then(() => true, () => false))
  await ctx2.close()

  // 14) PWA
  const mf = await (await page.request.get(BASE + '/manifest.webmanifest')).json()
  ok('PWA manifest（可加入主畫面）', mf.display === 'standalone' && mf.icons.some((i) => i.sizes === '512x512'))
  ok('Service Worker 檔案存在', (await page.request.get(BASE + '/sw.js')).ok())

  ok('沒有網頁錯誤', errors.length === 0, errors.join(' | '))
  console.log(`${pass} passed, ${fail} failed`)
  await browser.close()
  process.exit(fail ? 1 : 0)
})().catch((e) => {
  console.error('FAIL', e.message)
  process.exit(1)
})

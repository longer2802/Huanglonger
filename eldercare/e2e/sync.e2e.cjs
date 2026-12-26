// 多人即時同步測試：兩位家人用不同 Google 帳號登入（Firebase Auth＋Firestore 模擬器，不連真的雲端）
// 用法：npm run e2e:sync
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:3410'
const SHOTS = process.env.SHOTS || ''
let pass = 0
let fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) pass++
  else fail++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const seen = (loc, ms = 10000) => loc.first().waitFor({ timeout: ms }).then(() => true, () => false)

/** 模擬器的測試用 Google 帳號（不連真的 Google） */
async function googleLogin(page, name, email) {
  await page.evaluate((u) => (window.__emuUser = u), { sub: email.split('@')[0], email, name })
  await page.getByRole('button', { name: /使用 Google 帳號登入/ }).click()
}

;(async () => {
  const browser = await chromium.launch()
  const mk = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
    const page = await ctx.newPage()
    page.on('dialog', (d) => d.accept())
    page.errors = []
    page.on('pageerror', (e) => page.errors.push(e.message))
    return page
  }
  const A = await mk() // 大哥
  const B = await mk() // 二姊
  const M = await mk() // 陌生人

  // 大哥：Google 登入 → 建立照護空間
  await A.goto(BASE)
  ok('有金鑰時顯示 Google 登入（不是預覽模式）', await seen(A.getByRole('button', { name: /使用 Google 帳號登入/ })))
  await googleLogin(A, '大哥', 'brother@example.com')
  await A.getByRole('button', { name: /建立長輩照護檔案/ }).click()
  await A.getByLabel('稱謂').fill('阿嬤')
  await A.getByRole('button', { name: '建立照護空間' }).click()
  ok('大哥建立照護空間', await seen(A.getByRole('heading', { name: '阿嬤' })))
  await A.getByRole('button', { name: '設定' }).click()
  await A.getByRole('button', { name: /^家人與邀請/ }).click()
  const code = (await A.locator('p.tracking-\\[0\\.3em\\]').innerText()).trim()
  ok('雲端產生 6 碼邀請碼', /^[A-Z2-9]{6}$/.test(code), code)
  await A.getByRole('button', { name: '關閉' }).click()

  // 陌生人：輸入錯的邀請碼 → 加不進去
  await M.goto(BASE)
  await googleLogin(M, '陌生人', 'stranger@example.com')
  await M.getByRole('button', { name: /輸入家庭邀請碼/ }).click()
  const wrong = code === 'ZZZZZZ' ? 'YYYYYY' : 'ZZZZZZ'
  await M.getByLabel('家庭邀請碼').fill(wrong)
  await M.getByRole('button', { name: '加入照護空間' }).click()
  ok('陌生人用錯誤邀請碼加不進去', await seen(M.getByRole('alert').getByText(/找不到這個邀請碼/)))

  // 二姊：點邀請連結 → Google 登入 → 自動加入
  await B.goto(`${BASE}/?join=${code}`)
  ok('邀請連結：登入前提示收到邀請', await seen(B.getByText(`你收到家人的邀請（${code}）`)))
  await googleLogin(B, '二姊', 'sister@example.com')
  ok('二姊用邀請連結登入後自動加入', await seen(B.getByRole('heading', { name: '阿嬤' }), 15000))

  // 大哥更新病況 → 二姊即時看到（不用重新整理）
  await A.getByRole('button', { name: '更新', exact: true }).click()
  await A.getByRole('dialog', { name: '長輩基本資料與病況' }).getByLabel('近期病況重點提醒').fill('今天血壓 150/95，偏高')
  await A.getByRole('dialog', { name: '長輩基本資料與病況' }).getByRole('button', { name: '儲存' }).click()
  const t0 = Date.now()
  ok('二姊即時看到大哥更新的病況', await seen(B.getByText('今天血壓 150/95，偏高')), `${Date.now() - t0} ms`)
  ok('記錄是大哥更新的', await seen(B.getByText(/大哥 更新・/)))

  // 二姊新增藥物 → 大哥即時看到，並顯示是二姊更新
  await B.getByRole('navigation', { name: '主要功能' }).getByRole('button', { name: '紀錄', exact: true }).click()
  await B.getByRole('tab', { name: '目前用藥' }).click()
  await B.getByRole('button', { name: '新增藥物' }).click()
  const ms = B.getByRole('dialog', { name: '新增藥物' })
  await ms.getByLabel('藥名', { exact: true }).fill('降壓藥 A')
  await ms.getByRole('button', { name: '早', exact: true }).click()
  await ms.getByRole('button', { name: '儲存' }).click()
  await A.getByRole('navigation', { name: '主要功能' }).getByRole('button', { name: '紀錄', exact: true }).click()
  await A.getByRole('tab', { name: '目前用藥' }).click()
  const medSeen = await seen(A.getByText('降壓藥 A').first())
  if (!medSeen && SHOTS) { await A.screenshot({ path: `${SHOTS}/sync-debug-A.png` }); await B.screenshot({ path: `${SHOTS}/sync-debug-B.png` }) }
  ok('大哥即時看到二姊新增的藥', medSeen)
  ok('藥物標示由二姊更新', await seen(A.getByText(/二姊 更新・/)))

  // 開銷分攤：大哥墊付，三人（含二姊）分攤
  await A.getByRole('tab', { name: '開銷分攤' }).click()
  await A.getByRole('button', { name: '記一筆開銷' }).click()
  const es = A.getByRole('dialog', { name: '記一筆開銷' })
  await es.getByLabel('項目').fill('看護費')
  await es.getByLabel('金額（元）').fill('6000')
  await es.getByRole('button', { name: '儲存' }).click()
  await B.getByRole('tab', { name: '開銷分攤' }).click()
  ok('二姊看到自己未結清 $3,000', await seen(B.getByText('未結清 $3,000')))
  await B.getByRole('button', { name: /二姊 未結清，點一下切換/ }).click()
  ok('二姊標記已結清 → 大哥即時看到「已結清」', await seen(A.getByText('已結清').first()))

  // 交接卡：二姊產出，包含大哥寫的病況與自己加的藥
  await B.getByRole('navigation', { name: '主要功能' }).getByRole('button', { name: /^首頁/ }).click()
  await B.getByRole('button', { name: '一鍵產出交接現況' }).click()
  const text = await B.getByLabel('交接卡內容').innerText()
  ok('交接卡抓到雲端最新資料', text.includes('今天血壓 150/95，偏高') && text.includes('降壓藥 A'), text.split('\n').slice(0, 3).join(' / '))
  if (SHOTS) await B.screenshot({ path: `${SHOTS}/sync-二姊交接卡.png` })

  // 行事曆＋通知：大哥請二姊負責接送 → 二姊收到未讀通知
  const tw = (d) => new Date(Date.now() + d * 86400000 + 8 * 3600000).toISOString().slice(0, 10)
  await B.getByRole('dialog', { name: '長輩最新現況交接卡' }).getByRole('button', { name: '關閉' }).click()
  const navA = A.getByRole('navigation', { name: '主要功能' })
  const navB = B.getByRole('navigation', { name: '主要功能' })
  await navA.getByRole('button', { name: '緊急備援' }).click()
  await A.getByRole('button', { name: /請家人協助（交接班、接送）/ }).click()
  const hA = A.getByRole('dialog', { name: '請家人協助' })
  await hA.getByLabel('日期').fill(tw(2))
  await hA.getByLabel('時間（選填）').fill('08:30')
  await hA.getByLabel('說明（選填）').fill('送阿嬤去回診')
  await hA.getByLabel('由誰負責').selectOption({ label: '二姊' })
  await hA.getByRole('button', { name: '發出請求' }).click()
  await navB.getByRole('button', { name: /^首頁/ }).click()
  const cardB = B.getByLabel('給你的通知')
  ok('二姊即時收到「大哥 請你負責接送」通知', await seen(cardB.getByText('大哥 請你負責接送')))
  ok('二姊的鈴鐺有未讀數字', /通知，\d+ 則未讀/.test((await B.getByRole('button', { name: /^通知/ }).getAttribute('aria-label')) || ''))
  if (SHOTS) await B.screenshot({ path: `${SHOTS}/sync-二姊通知.png` })
  await cardB.getByRole('button', { name: /未讀：大哥 請你負責接送/ }).click()
  ok('點通知 → 二姊的行事曆顯示由她負責', await seen(B.getByText('接送・由 二姊 負責').first()))
  await navB.getByRole('button', { name: /^首頁/ }).click()
  ok('已讀後首頁不再列這則', (await B.getByText('大哥 請你負責接送').count()) === 0)
  await navB.getByRole('button', { name: '行事曆' }).click()

  // 二姊發出沒人負責的交接班 → 大哥收到「誰能幫忙」→ 大哥認領 → 二姊看到由大哥負責
  await navB.getByRole('button', { name: '緊急備援' }).click()
  await B.getByRole('button', { name: /請家人協助（交接班、接送）/ }).click()
  const hB = B.getByRole('dialog', { name: '請家人協助' })
  await hB.getByRole('button', { name: '交接班' }).click()
  await hB.getByLabel('日期').fill(tw(4))
  await hB.getByRole('button', { name: '發出請求' }).click()
  await navB.getByRole('button', { name: /^首頁/ }).click()
  ok('二姊自己發的請求不會通知自己', (await B.getByText('需要人交接班，誰能幫忙？').count()) === 0)
  await navA.getByRole('button', { name: /^首頁/ }).click()
  ok('大哥收到「需要人交接班，誰能幫忙？」', await seen(A.getByLabel('給你的通知').getByText('需要人交接班，誰能幫忙？')))
  await A.getByLabel('給你的通知').getByRole('button', { name: /需要人交接班/ }).click()
  await A.getByRole('button', { name: '我來負責' }).first().click()
  await navB.getByRole('button', { name: '行事曆' }).click()
  ok('二姊即時看到「交接班・由 大哥 負責」', await seen(B.getByText('交接班・由 大哥 負責').first()))
  ok('行事曆標示協助日', (await B.getByRole('button', { name: /有協助交接/ }).count()) >= 1)
  if (SHOTS) await B.screenshot({ path: `${SHOTS}/sync-二姊行事曆.png` })

  // 記住登入：關掉 App 再打開（同一支手機）不用重新登入
  const ctxA = A.context()
  await A.close()
  const A2 = await ctxA.newPage()
  A2.errors = []
  A2.on('pageerror', (e) => A2.errors.push(e.message))
  await A2.goto(BASE)
  ok('關掉再打開仍是登入狀態，直接看到阿嬤', await seen(A2.getByRole('heading', { name: '阿嬤' }), 15000))
  ok('沒有出現登入按鈕', (await A2.getByRole('button', { name: /使用 Google 帳號登入|以 .* 繼續/ }).count()) === 0)

  // 登出後：登入頁記得上次帳號，一鍵「以 大哥 繼續」
  await A2.getByRole('button', { name: '切換照護空間' }).click()
  await A2.getByRole('button', { name: '登出' }).click()
  const again = A2.getByRole('button', { name: '以 大哥 繼續' })
  ok('登出後登入頁顯示「以 大哥 繼續」', await seen(again))
  ok('顯示上次的 Email 與「使用其他 Google 帳號」', (await seen(A2.getByText('brother@example.com'))) && (await seen(A2.getByRole('button', { name: '使用其他 Google 帳號' }))))
  if (SHOTS) await A2.screenshot({ path: `${SHOTS}/sync-一鍵登入.png` })
  await A2.evaluate(() => (window.__emuUser = { sub: 'brother', email: 'brother@example.com', name: '大哥' }))
  await again.click()
  ok('一鍵繼續後回到阿嬤的照護空間', await seen(A2.getByRole('heading', { name: '阿嬤' }), 15000))
  // 不要記住：清掉後回到一般登入按鈕
  await A2.getByRole('button', { name: '切換照護空間' }).click()
  await A2.getByRole('button', { name: '登出' }).click()
  await A2.getByRole('button', { name: /不要在這支手機記住/ }).click()
  ok('選「不要記住」後回到一般 Google 登入', await seen(A2.getByRole('button', { name: /使用 Google 帳號登入/ })))

  // 陌生人：還是看不到這個家庭
  await M.reload()
  await M.waitForTimeout(2500)
  ok('陌生人仍看不到這個家庭', (await M.getByRole('heading', { name: '阿嬤' }).count()) === 0)

  const errs = [...A2.errors, ...B.errors, ...M.errors]
  ok('沒有網頁錯誤', errs.length === 0, errs.join(' | '))
  console.log(`${pass} passed, ${fail} failed`)
  await browser.close()
  process.exit(fail ? 1 : 0)
})().catch((e) => {
  console.error('FAIL', e.message)
  process.exit(1)
})

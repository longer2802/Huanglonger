// 錄音流程測試：Chromium 假麥克風（只會發出測試音）→ /api/recognize → AudD。
// 需以 ENABLE_MUSIC_RECOGNITION=true、AUDD_API_TOKEN=test（AudD 官方免帳號測試金鑰）、上限 1 次啟動伺服器。
const { chromium, devices } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:3312'
;(async () => {
  let pass = 0, fail = 0
  const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`) }
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined
  const b = await chromium.launch({ proxy, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
  const ctx = await b.newContext({ ...devices['iPhone 13'], permissions: ['microphone'] })
  const page = await ctx.newPage()
  await page.goto(BASE)
  const mic = page.getByRole('button', { name: '開始聽歌辨識' })
  await mic.waitFor()
  ok('辨識開放時麥克風鍵可按', await mic.isEnabled())
  ok('顯示剩餘次數', await page.getByText('今日剩餘免費辨識 1 次').isVisible())
  await page.getByRole('radio', { name: '5 秒' }).click()
  await mic.click()
  ok('第一次使用先說明音訊去向', await page.getByText(/傳到本 App 的伺服器，再轉交音樂辨識服務 AudD/).isVisible())
  const reqP = page.waitForRequest((r) => r.url().endsWith('/api/recognize'))
  await page.getByRole('button', { name: '我了解，開始' }).click()
  ok('錄音中倒數', await page.getByText(/聆聽中… \d/).first().waitFor({ timeout: 4000 }).then(() => true, () => false))
  const req = await reqP
  const res = await req.response()
  const body = await res.json()
  ok('[真實網路] 錄音上傳並取得 AudD 回應', res.status() === 200, JSON.stringify(body).slice(0, 160))
  await page.waitForTimeout(800)
  const msg = await page.locator('p.text-bad').first().textContent().catch(() => '')
  ok('沒辨識到時顯示提示', body.result ? true : /沒有辨識到|聽不清楚/.test(msg || ''), msg)
  const st = await (await page.request.get(BASE + '/api/status')).json()
  ok('用完上限後狀態正確（辨識失敗會退回額度）', body.result === null && /聽不清楚/.test(body.message || '') ? st.recognition === 'available' : st.recognition === 'total', st.recognition)
  const st2 = await (await page.request.get(BASE + '/api/status')).json()
  ok('狀態 API 不洩漏金鑰', !JSON.stringify(st2).includes('test'))
  const cross = await page.request.post(BASE + '/api/recognize', { headers: { Origin: 'https://other-site.example' }, multipart: { audio: { name: 'a', mimeType: 'audio/webm', buffer: Buffer.alloc(5000) } } })
  ok('其他網站來的請求被拒絕（不會呼叫 AudD）', cross.status() === 403)
  const big = await page.request.post(BASE + '/api/recognize', { multipart: { audio: { name: 'a', mimeType: 'audio/webm', buffer: Buffer.alloc(1_600_000) } } })
  ok('過大的音訊被拒絕', big.status() === 413)
  await b.close()
  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
})()

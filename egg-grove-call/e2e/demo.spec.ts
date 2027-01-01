import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { writeFileSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { encodeWav } from '../src/audio/pcm'

// 本機 Demo 模式：同一個瀏覽器（context）的分頁之間同步
async function setup(context: BrowserContext, opt: { blocked?: boolean } = {}) {
  await context.addInitScript((b) => {
    const w = window as unknown as Record<string, unknown>
    w.__egcFakeSpeech = true
    if (b) w.__egcForceAudioBlocked = true
  }, !!opt.blocked)
}
async function openTv(context: BrowserContext) {
  const tv = await context.newPage()
  await tv.setViewportSize({ width: 1920, height: 1080 })
  await tv.goto('/display')
  await tv.getByRole('button', { name: /開始營業／啟用語音/ }).click()
  await expect(tv.getByTestId('role-chip')).toHaveText('主要播報裝置')
  return tv
}
async function openPhone(context: BrowserContext) {
  const ph = await context.newPage()
  await ph.setViewportSize({ width: 390, height: 844 })
  await ph.goto('/remote')
  await expect(ph.getByTestId('btn-next')).toBeVisible()
  return ph
}
const spoken = (tv: Page) => tv.evaluate(() => ((window as unknown as { __egcSpoken?: string[] }).__egcSpoken ?? []))
async function noHScroll(p: Page) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
}

test('首頁：本機 Demo 明確標示，不冒充跨裝置同步；手機直式不出現水平捲動', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await expect(page.getByText('尚未連接雲端')).toBeVisible()
  for (const t of ['開啟手機遙控器', '開啟取餐顯示看板', '配對顯示裝置', '語音設定', '營業設定', '查看叫號紀錄']) await expect(page.getByText(t)).toBeVisible()
  await noHScroll(page)
})

test('每個頁面都有「首頁」按鈕，點了回到首頁', async ({ page, context }) => {
  await setup(context)
  await page.setViewportSize({ width: 390, height: 844 })
  for (const path of ['/remote', '/voice', '/settings', '/history']) {
    await page.goto(path)
    await page.getByTestId('home-btn').first().click()
    await expect(page.getByText('開啟手機遙控器')).toBeVisible()
  }
})

test('管理者調整顧客叫號頁排版：存檔後連結帶排版參數，/now 依設定放大與隱藏', async ({ page, context }) => {
  await setup(context)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: '調整排版' }).click()
  await page.getByLabel('叫號數字大小').fill('60')
  await page.getByLabel('店名大小').fill('200')
  await page.getByLabel('顯示更新時間').uncheck()
  await page.getByRole('button', { name: '儲存排版' }).click()
  await expect(page.getByText('排版已儲存')).toBeVisible()
  const url = await page.getByTestId('customer-url').innerText()
  expect(url).toContain('/now?s=200&n=60&ht=1')
  await page.reload()
  await expect(page.getByTestId('customer-url')).toHaveText(url)
  await page.goto(url.replace(/^https?:\/\/[^/]+/, ''))
  const size = (sel: string) => page.getByTestId(sel).evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
  expect(await size('now-store')).toBeCloseTo(36, 0)
  expect(await size('now-number')).toBeLessThan(0.3 * 390)
  await expect(page.getByText('畫面會自動更新')).toHaveCount(0)
  await noHScroll(page)
  await page.goto('/now?n=170&s=300')
  await noHScroll(page)
})

test('看板文字自訂：叫號標題、待取餐標題、輪播訊息、配色，存檔後看板立即套用', async ({ context }) => {
  await setup(context)
  const st = await context.newPage()
  await st.setViewportSize({ width: 390, height: 844 })
  await st.goto('/settings')
  await st.getByTestId('dt-labels').fill('您的餐點好了')
  await st.getByTestId('dt-messages').fill('今日新品 起司蛋餅')
  await st.getByLabel('待取餐區標題').fill('已完成')
  await st.getByRole('radio', { name: /夜間深色/ }).click()
  await expect(st.getByTestId('dt-preview')).toContainText('您的餐點好了')
  await st.getByRole('button', { name: '儲存設定' }).click()
  await expect(st.getByText('設定已儲存')).toBeVisible()
  const tv = await openTv(context)
  const ph = await openPhone(context)
  await ph.getByTestId('btn-next').click()
  await expect(tv.getByTestId('current-number')).toHaveText('01')
  await expect(tv.getByTestId('display-label')).toHaveText('您的餐點好了')
  await expect(tv.getByText('已完成')).toBeVisible()
  await expect(tv.getByTestId('display-message')).toHaveText('今日新品 起司蛋餅', { timeout: 15_000 })
  expect(await tv.getByTestId('display').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(19, 36, 28)')
})

test('顧客叫號頁自訂文字與輪播訊息：連結帶文字，/now 顯示自訂標題與訊息', async ({ page, context }) => {
  await setup(context)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: '調整排版' }).click()
  await page.getByTestId('now-labels').fill('好囉！')
  await page.getByTestId('now-messages').fill('外送請稍候\n謝謝光臨')
  await page.getByLabel('未營業時文字').fill('休息中')
  await page.getByRole('button', { name: '儲存排版' }).click()
  await expect(page.getByTestId('customer-url')).toContainText('t=')
  const url = await page.getByTestId('customer-url').innerText()
  expect(decodeURIComponent(url)).toContain('t=好囉！')
  await page.goto(url.replace(/^https?:\/\/[^/]+/, ''))
  await expect(page.getByTestId('now-message')).toHaveText(/外送請稍候|謝謝光臨/)
  await expect(page.getByTestId('now-label')).toHaveText(/好囉！|休息中/)
})

test('初始登錄：店家填店名、標語、上傳 Logo 後，首頁與看板顯示；登錄卡不再出現', async ({ page, context }) => {
  await setup(context)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const card = page.getByTestId('store-setup')
  await expect(card).toBeVisible()
  await expect(page.getByText('移動叫號機').first()).toBeVisible()
  await page.getByLabel('店名').fill('森林早午餐')
  await page.getByLabel('店家標語').fill('每天的第一口幸福')
  const dir = mkdtempSync(join(tmpdir(), 'egc-'))
  const png = join(dir, 'logo.png')
  writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'))
  await page.getByTestId('setup-logo').setInputFiles(png)
  await expect(card.getByRole('img', { name: '店家 Logo' })).toBeVisible()
  await page.getByRole('button', { name: '儲存店家資訊' }).click()
  await expect(card).toHaveCount(0)
  await expect(page.getByText('森林早午餐')).toBeVisible()
  await expect(page.getByText('每天的第一口幸福')).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('store-setup')).toHaveCount(0)
  await expect(page.getByText('森林早午餐')).toBeVisible()
  await noHScroll(page)
})

test('手機叫 001，看板同步顯示並播報；連續快速叫 10 次依序不重疊；重新整理不重播', async ({ context }) => {
  await setup(context)
  const tv = await openTv(context)
  const ph = await openPhone(context)
  await ph.getByTestId('btn-next').click()
  await expect(tv.getByTestId('current-number')).toHaveText('01')
  await expect.poll(() => spoken(tv)).toContain('叮咚！一號，您的餐點已經完成，可以過來取餐囉！')
  await expect(ph.getByTestId('remote-current')).toHaveText('01')
  for (let i = 0; i < 9; i++) { await ph.getByTestId('btn-next').click(); await ph.waitForTimeout(380) }
  await expect(ph.getByTestId('remote-next')).toHaveText('11')
  await expect.poll(async () => (await spoken(tv)).length, { timeout: 60_000 }).toBe(20)
  const s = await spoken(tv)
  const order = s.filter((_, i) => i % 2 === 0).map((x) => x.replace(/^叮咚！(.+?)號.*$/, '$1'))
  expect(order).toEqual(['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'])
  await expect(tv.getByTestId('current-number')).toHaveText('10')
  await expect(ph.getByTestId('queued')).toHaveText('0')
  // 重新整理看板：不重播歷史
  await tv.reload()
  await tv.getByRole('button', { name: /開始營業／啟用語音/ }).click()
  await expect(tv.getByTestId('current-number')).toHaveText('10')
  await tv.waitForTimeout(2500)
  expect(await spoken(tv)).toEqual([])
  await noHScroll(ph)
})

test('指定跳號、重新叫號不新增待取餐、完成取餐後從看板移除', async ({ context }) => {
  await setup(context)
  const tv = await openTv(context)
  const ph = await openPhone(context)
  await ph.getByTestId('btn-next').click()
  for (const k of ['5', '3']) await ph.getByRole('button', { name: k, exact: true }).click()
  await expect(ph.getByTestId('typed')).toHaveText('53')
  await ph.getByTestId('btn-call-now').click()
  await expect(tv.getByTestId('current-number')).toHaveText('53', { timeout: 15_000 })
  await expect(ph.getByTestId('remote-next')).toHaveText('02')
  await ph.getByRole('button', { name: '重新叫號', exact: true }).click()
  await expect(ph.getByTestId('pickup-list').locator('li')).toHaveCount(2)
  await expect(ph.getByTestId('pickup-list')).toContainText('重叫 1 次')
  await expect(tv.getByTestId('waiting')).toContainText('01', { timeout: 15_000 })
  await ph.getByRole('button', { name: '01 已取餐' }).click()
  await expect(ph.getByTestId('pickup-list').locator('li')).toHaveCount(1)
  await expect(tv.getByTestId('waiting')).not.toContainText('01')
  // 取消完成
  await ph.getByRole('button', { name: /01 取消完成/ }).click()
  await expect(ph.getByTestId('pickup-list').locator('li')).toHaveCount(2)
})

test('看板音訊被瀏覽器封鎖：看板提示，遙控器也收到「聲音尚未啟用」', async ({ context }) => {
  await setup(context, { blocked: true })
  const tv = await context.newPage()
  await tv.goto('/display')
  await tv.getByRole('button', { name: /開始營業／啟用語音/ }).click()
  await expect(tv.getByRole('button', { name: /聲音尚未啟用/ })).toBeVisible()
  const ph = await openPhone(context)
  await ph.getByTestId('btn-next').click()
  await expect(tv.getByTestId('current-number')).toHaveText('01')
  await expect(ph.getByRole('alert').filter({ hasText: '聲音尚未啟用' })).toBeVisible({ timeout: 15_000 })
  await expect(ph.getByRole('alert').filter({ hasText: '看板聲音未啟用' })).toBeVisible()
})

test('廣告輪播中有新叫號立即中斷；設定儲存後看板套用', async ({ context }) => {
  await setup(context)
  const st = await context.newPage()
  await st.goto('/settings')
  await st.getByText('沒有新叫號時顯示宣傳圖片').click()
  await st.getByLabel('閒置多久開始（秒）').fill('10')
  await st.locator('input[type=file][multiple]').setInputFiles({ name: '新品.png', mimeType: 'image/png', buffer: readFileSync('public/icons/icon-512.png') })
  await expect(st.getByAltText('新品')).toBeVisible()
  await st.getByRole('button', { name: '儲存設定' }).click()
  await expect(st.getByText('設定已儲存')).toBeVisible()
  const tv = await openTv(context)
  await expect(tv.getByAltText('新品')).toBeVisible({ timeout: 20_000 })
  const ph = await openPhone(context)
  await ph.getByTestId('btn-next').click()
  await expect(tv.getByTestId('current-number')).toHaveText('01', { timeout: 5000 })
  await expect(tv.getByAltText('新品')).toHaveCount(0)
})

test('真人錄音：15 個片段上傳後組合播報；語音包匯出後可在另一台裝置匯入', async ({ browser }) => {
  const a = await browser.newContext()
  await setup(a)
  const v = await a.newPage()
  await v.goto('/voice')
  await v.getByRole('button', { name: '新增' }).click()
  await v.getByRole('button', { name: '建立' }).click()
  await expect(v.getByText('錄音中心：阿榮店長版')).toBeVisible()
  const dir = mkdtempSync(join(tmpdir(), 'egc-'))
  const wav = join(dir, 'clip.wav')
  writeFileSync(wav, Buffer.from(encodeWav(Float32Array.from({ length: 6000 }, (_, i) => Math.sin(i / 6) * 0.5), 22050)))
  for (const k of ['intro', 'd0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9', 'ten', 'hundred', 'hao', 'outro']) {
    await v.getByTestId(`clip-${k}`).locator('input[type=file]').setInputFiles(wav)
    await expect(v.getByTestId(`clip-${k}`)).toContainText('秒')
  }
  await expect(v.getByText(/基本片段 15\/15/)).toBeVisible()
  // 點一下語音包就選用（自動切到真人錄音並儲存）
  await v.getByTestId('pack-阿榮店長版').click()
  await expect(v.getByText('已選用「阿榮店長版」')).toBeVisible()
  await expect(v.getByTestId('pack-阿榮店長版')).toHaveAttribute('aria-pressed', 'true')
  await expect(v.getByTestId('active-pack')).toContainText('阿榮店長版')
  // 看板用錄音播報（不是系統語音）
  const tv = await openTv(a)
  const ph = await openPhone(a)
  await ph.getByTestId('btn-next').click()
  await expect(tv.getByTestId('current-number')).toHaveText('01')
  await expect(ph.getByTestId('recent').locator('li').first()).toContainText('已播報', { timeout: 20_000 })
  expect(await spoken(tv)).toEqual([])
  // 匯出
  const [dl] = await Promise.all([v.waitForEvent('download'), v.getByRole('button', { name: '匯出' }).click()])
  const file = join(dir, 'pack.json')
  await dl.saveAs(file)
  expect(JSON.parse(readFileSync(file, 'utf8')).kind).toBe('voice-pack')
  // 另一台裝置（全新的瀏覽器資料）匯入
  const b = await browser.newContext()
  const w = await b.newPage()
  await w.goto('/voice')
  await w.locator('label:has-text("匯入語音包") input[type=file]').setInputFiles(file)
  await expect(w.getByText('已匯入「阿榮店長版」')).toBeVisible()
  await expect(w.getByText(/基本片段 15\/15/)).toBeVisible()
  await a.close(); await b.close()
})

test('叫號紀錄：區分叫號事件、不同號碼與完成取餐；每日重新開始要二次確認且保留紀錄', async ({ context }) => {
  await setup(context)
  const ph = await openPhone(context)
  for (let i = 0; i < 3; i++) { await ph.getByTestId('btn-next').click(); await ph.waitForTimeout(380) }
  await ph.getByRole('button', { name: '重新叫號', exact: true }).click()
  await ph.waitForTimeout(400)
  await ph.getByRole('button', { name: '01 已取餐' }).click()
  await ph.getByRole('button', { name: '每日重新開始' }).click()
  await ph.getByRole('button', { name: '下一步' }).click()
  await expect(ph.getByRole('alertdialog')).toContainText('再確認一次')
  await ph.getByRole('button', { name: '重新開始', exact: true }).click()
  await expect(ph.getByTestId('remote-next')).toHaveText('01')
  const h = await context.newPage()
  await h.goto('/history')
  const stats = h.getByTestId('stats')
  await expect(stats).toContainText('叫號事件4')
  await expect(stats).toContainText('不同取餐號碼3')
  await expect(stats).toContainText('完成取餐1')
  await expect(stats).toContainText('重複叫號1')
})

test('顧客查詢頁只顯示公開號碼', async ({ context }) => {
  await setup(context)
  const ph = await openPhone(context)
  await ph.getByTestId('btn-next').click()
  const s = await context.newPage()
  await s.goto('/status')
  await expect(s.getByTestId('public-current')).toHaveText('01', { timeout: 10_000 })
  await expect(s.getByRole('button', { name: /下一號/ })).toHaveCount(0)
})

test('iPhone Safari 規則：語音要在點擊當下解鎖，叮咚之後的系統語音仍然會播出', async ({ page }) => {
  // 模擬 WebKit：第一次 speak 必須同步發生在點擊事件裡，否則之後的語音全部被靜默擋掉（不觸發 onstart）
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    let inGesture = false, unlocked = false
    const spoken: string[] = []
    w.__mockSpoken = spoken
    document.addEventListener('click', () => { inGesture = true }, true)
    window.addEventListener('click', () => { inGesture = false })
    const synth = {
      speaking: false, pending: false,
      getVoices: () => [],
      addEventListener() {}, removeEventListener() {},
      cancel() {}, resume() {}, pause() {},
      speak(u: { text: string; onstart?: () => void; onend?: () => void }) {
        if (inGesture) unlocked = true
        if (!unlocked) return
        setTimeout(() => { u.onstart?.(); if (u.text.trim()) spoken.push(u.text); setTimeout(() => u.onend?.(), 50) }, 10)
      },
    }
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true })
    // iPhone 上 AudioContext.resume() 要等一段時間才完成，await 之後已經不在點擊當下
    const orig = AudioContext.prototype.resume
    AudioContext.prototype.resume = function () { return new Promise((r) => setTimeout(() => r(orig.call(this)), 60)) }
    class U { text: string; volume = 1; rate = 1; pitch = 1; lang = ''; voice = null; onstart?: () => void; onend?: () => void; onerror?: () => void; constructor(t: string) { this.text = t } }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: U, configurable: true })
  })
  await page.goto('/voice')
  await page.getByRole('button', { name: /試聽 58/ }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __mockSpoken: string[] }).__mockSpoken), { timeout: 10_000 }).toContain('叮咚！五十八號，您的餐點已經完成，可以過來取餐囉！')
})

test('一次錄 1～20 號：上傳整段錄音自動切成 20 段，存成完整號碼並用於播報', async ({ page }) => {
  await setup(page.context())
  await page.goto('/voice')
  await page.getByRole('button', { name: '新增' }).click()
  await page.getByRole('button', { name: '建立' }).click()
  const box = page.getByTestId('batch-record')
  await box.getByLabel('結束號碼').fill('20')
  // 模擬念「一號…二十號」：每個號碼 2～3 個音節，號碼之間停 0.8 秒
  const R = 22050, parts: number[] = []
  const push = (sec: number, f: (t: number) => number) => { for (let i = 0; i < Math.floor(sec * R); i++) parts.push(f(i / R)) }
  push(0.4, () => 0)
  for (let k = 1; k <= 20; k++) {
    for (let s = 0; s < (k <= 10 ? 2 : 3); s++) { push(0.2, (t) => Math.sin(2 * Math.PI * 200 * t) * 0.5 * Math.sin((Math.PI * t) / 0.2)); push(0.08, () => 0) }
    push(0.8, () => 0)
  }
  await box.getByTestId('batch-upload').setInputFiles({ name: '一到二十.wav', mimeType: 'audio/wav', buffer: Buffer.from(encodeWav(Float32Array.from(parts), R)) })
  await expect(box.getByTestId('batch-summary')).toContainText('切出 20 段／預期 20 段，數量正確')
  await expect(box.getByTestId('batch-list').locator('li')).toHaveCount(20)
  if (process.env.SHOT) { await page.setViewportSize({ width: 390, height: 844 }); await box.screenshot({ path: process.env.SHOT }) }
  // 合併再切開仍可調整
  await box.getByRole('button', { name: '第 1 段和下一段合併' }).click()
  await expect(box.getByTestId('batch-summary')).toContainText('切出 19 段')
  await box.getByRole('button', { name: '切開第 1 段' }).click()
  await expect(box.getByTestId('batch-summary')).toContainText('切出 20 段')
  await box.getByRole('button', { name: /存入 01～20 號/ }).click()
  await expect(page.getByText('完整號碼 20 個')).toBeVisible()
  await expect(page.getByTestId('clip-n007')).toContainText('秒')
  await page.getByLabel('整組試播號碼').fill('7')
  await expect(page.getByRole('button', { name: /試播（.*07/ })).toBeVisible()
})

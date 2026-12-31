import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

// 雲端模式（Firebase Emulator）：手機、電視、顧客是三個互不相通的瀏覽器，只能透過資料庫同步
const DB = 'http://127.0.0.1:9000'
const NS = 'ns=demo-egg-grove'
const S = 'egg-grove'
const admin = { Authorization: 'Bearer owner' }

async function rest(method: string, path: string, body?: unknown) {
  const r = await fetch(`${DB}/${path}.json?${NS}`, { method, headers: { ...admin, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  if (!r.ok) throw new Error(`${method} ${path} ${r.status} ${await r.text()}`)
  return r.json()
}
/** 模擬店主在設定頁核准配對（店主登入需要 Google，這裡用模擬器管理權限代替那一步） */
async function approve(code: string, role: 'display' | 'staff' | 'admin') {
  const req = await rest('GET', `egc/stores/${S}/pairing/${code}`)
  expect(req?.uid).toBeTruthy()
  await rest('PUT', `egc/stores/${S}/members/${req.uid}`, { role, name: req.deviceName, addedAt: Date.now() })
  await rest('DELETE', `egc/stores/${S}/pairing/${code}`)
}
async function device(browser: Browser, path: string, w: number, h: number): Promise<[BrowserContext, Page]> {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } })
  await ctx.addInitScript(() => { (window as unknown as Record<string, unknown>).__egcFakeSpeech = true })
  const p = await ctx.newPage()
  await p.goto(path)
  return [ctx, p]
}
async function pair(p: Page, role: 'display' | 'staff') {
  await p.getByRole('button', { name: /這台裝置申請配對/ }).click()
  await p.getByRole('button', { name: '產生配對碼' }).click()
  const code = (await p.getByTestId('pair-code').innerText()).trim()
  expect(code).toMatch(/^\d{6}$/)
  await approve(code, role)
}

test.beforeEach(async () => {
  await fetch(`${DB}/.json?${NS}`, { method: 'DELETE', headers: admin })
  await rest('PUT', `egc/stores/${S}/meta/owner`, 'owner-uid')
})

test('跨裝置：電視與手機各自配對後，手機叫號、電視即時顯示並播報；未授權裝置不能叫號；顧客查詢頁同步', async ({ browser }) => {
  const [tvc, tv] = await device(browser, '/display', 1920, 1080)
  await pair(tv, 'display')
  await tv.getByRole('button', { name: /開始營業／啟用語音/ }).click({ timeout: 15_000 })
  await expect(tv.getByTestId('role-chip')).toHaveText('主要播報裝置', { timeout: 15_000 })

  const [phc, ph] = await device(browser, '/remote', 390, 844)
  // 配對前：不能叫號
  await expect(ph.getByTestId('btn-next')).toHaveCount(0)
  await pair(ph, 'staff')
  await expect(ph.getByTestId('btn-next')).toBeVisible({ timeout: 15_000 })
  await expect(ph.getByText(/看板在線/)).toBeVisible({ timeout: 15_000 })

  await ph.getByTestId('btn-next').click()
  await expect(tv.getByTestId('current-number')).toHaveText('01', { timeout: 15_000 })
  await expect.poll(() => tv.evaluate(() => (window as unknown as { __egcSpoken?: string[] }).__egcSpoken ?? []), { timeout: 15_000 }).toContain('叮咚！一號，您的餐點已經完成，可以過來取餐囉！')
  await expect(ph.getByTestId('recent').locator('li').first()).toContainText('已播報', { timeout: 20_000 })

  // 第三台：沒有配對的裝置
  const [xc, x] = await device(browser, '/remote', 390, 844)
  await x.getByRole('button', { name: /這台裝置申請配對/ }).click()
  await expect(x.getByRole('button', { name: '產生配對碼' })).toBeVisible()
  await expect(x.getByTestId('btn-next')).toHaveCount(0)

  // 顧客查詢頁（不登入）
  const [gc, g] = await device(browser, '/status', 390, 844)
  await expect(g.getByTestId('public-current')).toHaveText('01', { timeout: 15_000 })
  // 只顯示目前叫號的連結（LINE 官方帳號選單用）
  await g.goto('/now')
  await expect(g.getByTestId('now-number')).toHaveText('01', { timeout: 15_000 })
  await expect(g.getByRole('textbox')).toHaveCount(0)

  // 看板重新整理不重播
  await tv.reload()
  await tv.getByRole('button', { name: /開始營業／啟用語音/ }).click()
  await expect(tv.getByTestId('current-number')).toHaveText('01', { timeout: 15_000 })
  await tv.waitForTimeout(2500)
  expect(await tv.evaluate(() => (window as unknown as { __egcSpoken?: string[] }).__egcSpoken ?? [])).toEqual([])
  for (const c of [tvc, phc, xc, gc]) await c.close()
})

test('兩台看板：只有主要裝置發出聲音，另一台只同步畫面', async ({ browser }) => {
  const [ac, a] = await device(browser, '/display', 1280, 720)
  await pair(a, 'display')
  await a.getByRole('button', { name: /開始營業／啟用語音/ }).click({ timeout: 15_000 })
  await expect(a.getByTestId('role-chip')).toHaveText('主要播報裝置', { timeout: 15_000 })
  const [bc, b] = await device(browser, '/display', 1280, 720)
  await pair(b, 'display')
  await b.getByRole('button', { name: /開始營業／啟用語音/ }).click({ timeout: 15_000 })
  await expect(b.getByTestId('role-chip')).toContainText('同步畫面', { timeout: 15_000 })
  const [pc, p] = await device(browser, '/remote', 390, 844)
  await pair(p, 'staff')
  await p.getByTestId('btn-next').click({ timeout: 15_000 })
  await expect(a.getByTestId('current-number')).toHaveText('01', { timeout: 15_000 })
  await expect(b.getByTestId('current-number')).toHaveText('01', { timeout: 15_000 })
  await p.waitForTimeout(3000)
  const said = (x: Page) => x.evaluate(() => (window as unknown as { __egcSpoken?: string[] }).__egcSpoken ?? [])
  expect((await said(a)).length).toBe(2)
  expect(await said(b)).toEqual([])
  for (const c of [ac, bc, pc]) await c.close()
})

test('短暫斷線：遙控器停用叫號並提示，恢復後正常', async ({ browser }) => {
  const [tvc, tv] = await device(browser, '/display', 1280, 720)
  await pair(tv, 'display')
  await tv.getByRole('button', { name: /開始營業／啟用語音/ }).click({ timeout: 15_000 })
  const [pc, p] = await device(browser, '/remote', 390, 844)
  await pair(p, 'staff')
  await expect(p.getByTestId('btn-next')).toBeEnabled({ timeout: 15_000 })
  await pc.setOffline(true)
  await expect(p.getByText(/網路中斷：叫號按鈕已停用/)).toBeVisible({ timeout: 70_000 })
  await expect(p.getByTestId('btn-next')).toBeDisabled()
  await pc.setOffline(false)
  await expect(p.getByTestId('btn-next')).toBeEnabled({ timeout: 70_000 })
  await p.getByTestId('btn-next').click()
  await expect(tv.getByTestId('current-number')).toHaveText('01', { timeout: 15_000 })
  for (const c of [tvc, pc]) await c.close()
})

test('iPhone 不用 Google 登入：在語音設定頁用配對成為管理者，重新整理後仍保持登入', async ({ browser }) => {
  const [c, p] = await device(browser, '/voice', 390, 844)
  await p.getByRole('button', { name: /用配對方式成為管理者/ }).click()
  await p.getByRole('button', { name: '產生配對碼' }).click()
  const code = (await p.getByTestId('pair-code').innerText()).trim()
  await approve(code, 'admin')
  await expect(p.getByText('語音包（真人錄音）')).toBeVisible({ timeout: 15_000 })
  await p.reload()
  await expect(p.getByText('語音包（真人錄音）')).toBeVisible({ timeout: 15_000 })
  await expect(p.getByRole('button', { name: /管理者用 Google 登入/ })).toHaveCount(0)
  await c.close()
})

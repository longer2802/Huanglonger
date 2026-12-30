import { expect, test, type Page } from '@playwright/test'

const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)

test('首頁：品牌、資料狀態、示範行程；沒有水平捲動', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('國道先知')
  await expect(page.getByText('幾點出發？走哪一條？哪裡換國道？')).toBeVisible()
  // 尚未設定 TDX 金鑰：明確顯示「尚無即時資料」，不假裝有即時路況
  await expect(page.getByText('尚無即時資料')).toBeVisible()
  await expect(page.getByText(/尚未設定 TDX 金鑰/)).toBeVisible()
  await expect(page.getByRole('navigation', { name: '主要功能' }).getByRole('link')).toHaveCount(5)
  await noOverflow(page)
})

test('驗收：屏東九如 → 台北市政府，比較國1、國3與轉換方案，可交接 Google 地圖', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '屏東九如 → 台北市政府' }).click()
  await page.getByRole('button', { name: '立即分析最佳路線' }).click()
  await expect(page).toHaveURL(/\/routes$/, { timeout: 45_000 })
  await expect(page.getByText('最佳建議路線')).toBeVisible()
  await expect(page.getByText(/推薦理由/)).toBeVisible()
  await expect(page.getByText(/預測可信度/)).toBeVisible()
  const list = page.locator('section[aria-labelledby="all"] > ul > li')
  expect(await list.count()).toBeGreaterThanOrEqual(3)
  const text = await page.locator('section[aria-labelledby="all"]').innerText()
  // 候選路線涵蓋：只走國3、以國1為主、跨國道轉換（以實際路線內容判斷，不看策略名稱）
  const labels = await list.evaluateAll((els) => els.map((e) => Array.from(e.querySelectorAll('[data-road]')).map((b) => b.getAttribute('data-road')).join('>')))
  expect(labels.some((l) => l.includes('國道3號') && !l.includes('國道1號'))).toBe(true)
  expect(labels.some((l) => l.includes('國道1號'))).toBe(true)
  expect(labels.some((l) => l.includes('國道1號') && l.includes('國道3號'))).toBe(true)
  expect(text).toMatch(/轉換 [1-9] 次/)
  const g = await page.getByRole('link', { name: /Google 導航/ }).getAttribute('href')
  const u = new URL(g!)
  expect(u.hostname).toBe('www.google.com')
  expect(u.searchParams.get('api')).toBe('1')
  expect(u.searchParams.get('travelmode')).toBe('driving')
  // 每段路況
  await list.first().getByRole('button', { name: '查看每段路況' }).click()
  await expect(list.first().getByText(/進入・/).first()).toBeVisible()
  await expect(list.first().getByText('速限估算').first()).toBeVisible()
  // 排序
  await page.getByRole('button', { name: '最少轉換' }).click()
  await expect(page.getByRole('button', { name: '最少轉換' })).toHaveAttribute('aria-pressed', 'true')
  await noOverflow(page)
  // 儲存 → 我的收藏 → 清除所有個人資料
  await page.getByRole('button', { name: '儲存' }).click()
  await expect(page.getByText('已儲存到我的收藏')).toBeVisible()
  await page.getByRole('navigation', { name: '主要功能' }).getByRole('link', { name: '我的收藏' }).click()
  await expect(page.getByText('屏東九如 → 台北市政府').first()).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: '清除所有個人資料' }).click()
  await expect(page.getByText('還沒有收藏。')).toBeVisible()
})

test('起點與終點相同：清楚說明，不會產生假路線', async ({ page }) => {
  await page.goto('/?o=22.7397,120.4877&d=22.7398,120.4878&on=九如&dn=九如')
  await page.getByRole('button', { name: '立即分析最佳路線' }).click()
  await expect(page.getByRole('alert').filter({ hasText: '起點與終點太近' })).toBeVisible()
})

test('使用者拒絕 GPS：提示改為輸入地點', async ({ page, context }) => {
  await context.clearPermissions()
  await page.goto('/')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (_ok: unknown, fail: (e: unknown) => void) => fail({ code: 1, PERMISSION_DENIED: 1 }) } })
  })
  await page.getByRole('button', { name: '使用目前位置' }).click()
  await expect(page.getByText(/你沒有允許定位/)).toBeVisible()
})

test('網路中斷：分析失敗時顯示原因', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '高雄 → 台中' }).click()
  await page.route('**/api/route', (r) => r.abort())
  await page.getByRole('button', { name: '立即分析最佳路線' }).click()
  await expect(page.getByRole('alert').filter({ hasText: '網路連線中斷' })).toBeVisible()
})

test('即時地圖：圖例、圖層開關、沒有即時資料時以灰色標示', async ({ page }) => {
  await page.goto('/map')
  await expect(page.getByRole('heading', { name: '全台即時路況' })).toBeVisible()
  await expect(page.getByRole('list', { name: '圖例' })).toContainText('資料不足')
  await page.getByRole('button', { name: '展開圖層與說明' }).click()
  await expect(page.getByText(/不會用速限冒充路況/)).toBeVisible()
  await page.getByRole('button', { name: '交流道' }).click()
  await expect(page.getByRole('button', { name: '交流道' })).toHaveAttribute('aria-pressed', 'false')
})

test('連假預測：誠實說明第一版尚未提供', async ({ page }) => {
  await page.goto('/holiday')
  await expect(page.getByText('第一版尚未提供')).toBeVisible()
  await noOverflow(page)
})

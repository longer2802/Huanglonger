import { expect, test, type Page } from '@playwright/test'

// 以分享連結帶入起終點（取代舊的示範行程按鈕）
const KH_TP = '/?o=22.6394,120.3025&d=25.0478,121.517&on=%E9%AB%98%E9%9B%84%E8%BB%8A%E7%AB%99&dn=%E5%8F%B0%E5%8C%97%E8%BB%8A%E7%AB%99'
const KH_TC = '/?o=22.6394,120.3025&d=24.1372,120.6864&on=%E9%AB%98%E9%9B%84%E8%BB%8A%E7%AB%99&dn=%E5%8F%B0%E4%B8%AD%E8%BB%8A%E7%AB%99'
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)

test('首頁：品牌、資料狀態、標語與出發時間各一行、沒有示範行程；沒有水平捲動', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('國道先知')
  await expect(page.locator('header img[src="/icon-192"]')).toBeVisible()
  await expect(page.getByText('示範行程')).toHaveCount(0)
  const slogan = page.getByText('幾點出發？走哪一條？哪裡換國道？')
  await expect(slogan).toBeVisible()
  // 標語一行：高度不超過一行字
  expect((await slogan.boundingBox())!.height).toBeLessThan(26)
  // 出發時間四個選項在同一行
  const ys = await Promise.all(['現在出發', '今天稍晚', '明天早上', '自訂時間'].map(async (n) => (await page.getByRole('button', { name: n }).boundingBox())!.y))
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(2)
  await expect(page.getByLabel(/車上 3 人以上/)).not.toBeChecked()
  // 尚未設定 TDX 金鑰：明確顯示「尚無即時資料」，不假裝有即時路況
  await expect(page.getByText('尚無即時資料')).toBeVisible()
  await expect(page.getByText(/尚未設定 TDX 金鑰/)).toBeVisible()
  await expect(page.getByRole('navigation', { name: '主要功能' }).getByRole('link')).toHaveCount(5)
  await noOverflow(page)
})

test('驗收：高雄 → 台北，比較國1、國3與轉換方案，可交接 Google 地圖', async ({ page }) => {
  await page.goto(KH_TP)
  await expect(page.getByLabel('目的地')).toHaveValue('台北車站')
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
  // 跨道路轉換方案（國10、國1、國3 之間）
  expect(labels.some((l) => l.split('>').length >= 2)).toBe(true)
  expect(text).toMatch(/轉換 [1-9] 次/)
  // 封閉與高乘載：一定有說明（已避開、不受影響，或取不到資料）
  await expect(page.getByText(/封閉與高乘載：/)).toBeVisible()
  // 交接外部地圖前先提醒：無法即時修正路線
  await page.getByRole('button', { name: 'Google 地圖' }).click()
  const dlg = page.getByRole('alertdialog')
  await expect(dlg).toContainText('無法依國道先知的即時路況、封閉與高乘載管制即時修正路線')
  await expect(dlg.getByRole('link', { name: '改用即時導航' })).toHaveAttribute('href', /\/drive\?r=r\d+/)
  const g = await dlg.getByRole('link', { name: /仍要開啟 Google 地圖/ }).getAttribute('href')
  await dlg.getByRole('button', { name: '取消' }).click()
  await expect(dlg).toHaveCount(0)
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
  await expect(page.getByText('高雄車站 → 台北車站').first()).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: '清除所有個人資料' }).click()
  await expect(page.getByText('還沒有收藏。')).toBeVisible()
})

test('起點與終點相同：清楚說明，不會產生假路線', async ({ page }) => {
  await page.goto('/?o=22.6394,120.3025&d=22.6395,120.3026&on=高雄&dn=高雄')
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
  await page.goto(KH_TC)
  await expect(page.getByLabel('目的地')).toHaveValue('台中車站')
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

test('最新消息：依分類篩選高乘載、匝道管制，顯示官方來源連結', async ({ page }) => {
  const now = Date.now()
  await page.route('**/api/news', (r) =>
    r.fulfill({
      json: {
        fetchedAt: now,
        sources: [{ name: '高公局最新消息', ok: true }, { name: '公路局消息（TDX）', ok: false, error: 'x' }],
        items: [
          { id: 'a', source: '高速公路局', title: '測試連假交通疏導新聞稿', summary: '13-18時國5頭城北向入口高乘載管制；匝道儀控', tags: ['hov', 'ramp'], at: now, url: 'https://www.freeway.gov.tw/Publish.aspx?cnid=193&p=1' },
          { id: 'b', source: '高速公路局', title: '測試交流道・匝道封閉', summary: '施工日期：測試', tags: ['ramp'], at: now - 86400000, until: now + 86400000 },
          { id: 'c', source: '高速公路局', title: '測試主線・全線封閉', summary: '施工日期：測試', tags: ['closure'], at: now - 2 * 86400000 },
        ],
      },
    }),
  )
  await page.goto('/news')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('最新消息')
  await expect(page.getByRole('navigation', { name: '主要功能' }).getByRole('link', { name: '最新消息' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: '測試連假交通疏導新聞稿' })).toBeVisible()
  await expect(page.getByText(/部分來源暫時無法取得：公路局消息（TDX）/)).toBeVisible()
  await page.getByRole('button', { name: /^高乘載/ }).click()
  await expect(page.locator('main li.card')).toHaveCount(1)
  await page.getByRole('button', { name: /^匝道管制/ }).click()
  await expect(page.locator('main li.card')).toHaveCount(2)
  await page.getByRole('button', { name: /^封閉施工/ }).click()
  await expect(page.getByRole('heading', { name: '測試主線・全線封閉' })).toBeVisible()
  await page.getByRole('button', { name: /^全部/ }).click()
  await expect(page.getByRole('link', { name: /看官方公告/ }).first()).toHaveAttribute('href', /freeway\.gov\.tw/)
  await noOverflow(page)
})

test('監視器：點地圖上的監視器開啟即時影像，可切換前後一支', async ({ page }) => {
  const url = (n: number) => `https://cctvn.freeway.gov.tw/abs2mjpg/bmjpg?camera=${n}`
  const cams = [
    { id: 'C1', lon: 121.5, lat: 25.0, road: '國道1號', dir: 'S', km: 10, mile: '10K+000', section: '甲交流道→乙交流道', url: url(1) },
    { id: 'C2', lon: 121.49, lat: 24.99, road: '國道1號', dir: 'S', km: 11, mile: '11K+000', section: '甲交流道→乙交流道', url: url(2) },
  ]
  await page.route('**/api/cctv', (r) => r.fulfill({ json: { cameras: cams } }))
  // 測試環境不連高公局：用一張 1x1 圖片代替串流
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  await page.route('https://cctvn.freeway.gov.tw/**', (r) => r.fulfill({ body: png, contentType: 'image/png' }))
  await page.goto('/map')
  await page.getByRole('button', { name: '展開圖層與說明' }).click()
  await expect(page.getByText(/監視器 2 支/)).toBeVisible()
  await expect(page.getByRole('button', { name: '監視器' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '收起圖層與說明' }).click()
  const ok = await page
    .waitForFunction(() => typeof (window as unknown as { __hrMap?: unknown }).__hrMap === 'object', null, { timeout: 30_000 })
    .then(() => true)
    .catch(() => false)
  test.skip(!ok, '此瀏覽器沒有 WebGL，地圖無法互動')
  await page.evaluate(() => {
    const m = (window as unknown as { __hrMap: { jumpTo: (o: unknown) => void } }).__hrMap
    m.jumpTo({ center: [121.5, 25.0], zoom: 14 })
  })
  await page.waitForTimeout(800)
  const pt = await page.evaluate(() => {
    const m = (window as unknown as { __hrMap: { project: (p: number[]) => { x: number; y: number }; getCanvas: () => HTMLCanvasElement } }).__hrMap
    const r = m.getCanvas().getBoundingClientRect()
    const p = m.project([121.5, 25.0])
    return { x: r.left + p.x, y: r.top + p.y }
  })
  await page.mouse.click(pt.x, pt.y)
  const viewer = page.getByRole('region', { name: /國道1號 南向 10K\+000 監視器影像/ })
  await expect(viewer).toBeVisible()
  await expect(viewer.getByRole('img', { name: /即時影像/ })).toHaveAttribute('src', /camera=1/)
  await expect(viewer.getByText('● 即時')).toBeVisible()
  await viewer.getByRole('button', { name: '同方向下一支監視器' }).click()
  await expect(page.getByRole('region', { name: /11K\+000 監視器影像/ })).toBeVisible()
  await page.getByRole('button', { name: '關閉監視器影像' }).click()
  await expect(page.getByRole('img', { name: /即時影像/ })).toHaveCount(0)
})

test('路線分析：每段路況可看沿途監視器（同方向、依行進順序），點開即時影像', async ({ page }) => {
  type Seg = { road: string; isRamp: boolean; line?: [number, number][] }
  let plan: { routes: { arriveAt: number; segments: Seg[] }[] } | null = null
  await page.route('**/api/route', async (r) => {
    const res = await r.fetch()
    plan = await res.json()
    await r.fulfill({ response: res, json: plan })
  })
  // 測試用監視器：放在第一條路線第一段國道的沿線上（一支同方向、一支反方向）
  await page.route('**/api/cctv', (r) => {
    const fastest = [...plan!.routes].sort((x, y) => x.arriveAt - y.arriveAt)[0]
    const seg = [...fastest.segments].filter((s) => s.road.startsWith('國道')).sort((a, b) => (b.line?.length ?? 0) - (a.line?.length ?? 0))[0]
    const L = seg.line!
    const [a, b] = [L[0], L.at(-1)!]
    const dy = b[1] - a[1]
    const dx = (b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180)
    const dir = Math.abs(dy) >= Math.abs(dx) ? (dy > 0 ? 'N' : 'S') : dx > 0 ? 'E' : 'W'
    const opp = { N: 'S', S: 'N', E: 'W', W: 'E' }[dir]!
    const p = L[Math.floor(L.length / 2)]
    const cam = (id: string, d: string, q: [number, number], mile: string) => ({ id, lon: q[0], lat: q[1], road: seg.road, dir: d, km: 1, mile, section: '測試區間', url: `https://cctvn.freeway.gov.tw/abs2mjpg/bmjpg?camera=${id}` })
    return r.fulfill({ json: { cameras: [cam('T2', dir, L[L.length - 2], '200K+000'), cam('T1', dir, L[1], '100K+000'), cam('X', opp, p, '999K+000')] } })
  })
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  await page.route('https://cctvn.freeway.gov.tw/**', (r) => r.fulfill({ body: png, contentType: 'image/png' }))
  await page.goto(KH_TP)
  await expect(page.getByLabel('目的地')).toHaveValue('台北車站')
  await page.getByRole('button', { name: '立即分析最佳路線' }).click()
  await expect(page).toHaveURL(/\/routes$/, { timeout: 45_000 })
  await page.getByRole('button', { name: '最快抵達' }).click()
  const list = page.locator('section[aria-labelledby="all"] > ul > li')
  // 「最快抵達」排第一的路線（測試監視器放在它身上）
  const first = list.first()
  await first.getByRole('button', { name: '查看每段路況' }).click()
  const btn = first.getByRole('button', { name: /沿途監視器 2 支/ })
  await expect(btn.first()).toBeVisible({ timeout: 15_000 })
  await btn.first().click()
  const chips = first.getByRole('button', { name: /即時影像$/ })
  await expect(chips).toHaveCount(2)
  // 依行進順序：靠近起點的 100K 在前；反方向的 999K 不列出
  await expect(chips.nth(0)).toContainText('100K+000')
  await expect(chips.nth(1)).toContainText('200K+000')
  await expect(first.getByText('999K+000')).toHaveCount(0)
  await chips.nth(1).click()
  const viewer = page.getByRole('region', { name: /200K\+000 監視器影像/ })
  await expect(viewer).toBeVisible()
  await expect(viewer.getByRole('img', { name: /即時影像/ })).toHaveAttribute('src', /camera=T2/)
  await viewer.getByRole('button', { name: '關閉監視器影像' }).click()
  await expect(viewer).toHaveCount(0)
  await noOverflow(page)
})

test('即時導航：GPS 跟隨顯示下一個動作；偏離路線時自動從目前位置重新規劃', async ({ page, context }) => {
  type R = { id: string; geometry: [number, number][]; roads: string[] }
  const bodies: { origin: { lat: number; lon: number }; heading?: number }[] = []
  let first: { recommendId: string; routes: R[] } | null = null
  await page.route('**/api/route', async (r) => {
    bodies.push(r.request().postDataJSON())
    const res = await r.fetch()
    const j = await res.json()
    first ??= j
    await r.fulfill({ response: res, json: j })
  })
  await context.grantPermissions(['geolocation'])
  await page.goto(KH_TP)
  await page.getByRole('button', { name: '立即分析最佳路線' }).click()
  await expect(page).toHaveURL(/\/routes$/, { timeout: 45_000 })
  // 站在推薦路線上（約 3 成處）
  const rec = first!.routes.find((x) => x.id === first!.recommendId)!
  const g = rec.geometry
  const at = g[Math.floor(g.length * 0.3)]
  await context.setGeolocation({ latitude: at[1], longitude: at[0], accuracy: 10 })
  await page.getByRole('link', { name: '開始即時導航' }).click()
  await expect(page).toHaveURL(/\/drive\?r=r\d+/)
  await expect(page.getByRole('navigation', { name: '主要功能' })).toHaveCount(0)
  await expect(page.getByText(/每 3 分鐘依最新路況、封閉與高乘載管制重新規劃/)).toBeVisible()
  await page.getByRole('button', { name: '開始導航' }).click()
  const banner = page.getByRole('region', { name: '下一個動作' })
  await expect(banner).toContainText(/(公里|公尺)/)
  await expect(banner).toContainText(/(轉|下國道)/)
  await expect(page.getByRole('button', { name: '結束' })).toBeVisible()
  // 偏離路線：往東開出 5 公里以上，連續 3 次定位
  for (let i = 1; i <= 4; i++) {
    await context.setGeolocation({ latitude: at[1] + i * 0.002, longitude: at[0] + 0.05 + i * 0.002, accuracy: 10 })
    await page.waitForTimeout(400)
  }
  await expect(page.getByRole('status').filter({ hasText: /已偏離路線，重新規劃/ })).toBeVisible({ timeout: 45_000 })
  const last = bodies.at(-1)!
  expect(bodies.length).toBeGreaterThanOrEqual(2)
  // 從目前位置重新規劃，並帶著行進方向
  expect(last.origin.lon).toBeGreaterThan(at[0] + 0.04)
  expect(typeof last.heading).toBe('number')
  await noOverflow(page)
  await page.getByRole('button', { name: '結束' }).click()
  await expect(page.getByRole('button', { name: '開始導航' })).toBeVisible()
})

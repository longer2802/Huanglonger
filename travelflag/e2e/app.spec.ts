import { expect, test, type Page } from '@playwright/test'
import { deflateSync } from 'node:zlib'
import { mockWiki, SPOT } from './fixtures'

/** 測試圖：60×60 綠色背景、中間 20×20 橘色方塊（RGB PNG，不透明） */
function boxPng() {
  const w = 60, h = 60
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inBox = x >= 20 && x < 40 && y >= 20 && y < 40
      raw.set(inBox ? [240, 140, 40] : [60, 160, 90], y * (w * 3 + 1) + 1 + x * 3)
    }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (t: string, d: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

const nav = (p: Page, label: string) => p.getByRole('navigation', { name: '主要導覽' }).getByRole('link', { name: label }).click()

async function noHorizontalOverflow(p: Page) {
  const [sw, cw] = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
  expect(sw).toBeLessThanOrEqual(cw + 1)
}

test.describe('TravelFlag', () => {
  test('3D 地球載入：WebGL 畫布、OpenStreetMap 版權標示、控制按鈕', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 20000 })
    await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('OpenStreetMap')
    await expect(page.getByRole('button', { name: '回到地球全景' })).toBeVisible()
    await page.getByRole('button', { name: '切換成 2D 平面地圖' }).click()
    await expect(page.getByRole('button', { name: '切換成 3D 地球' })).toBeVisible()
    await expect(page.getByText('地球上還沒有你的旗幟')).toBeVisible()
  })

  test('底部導覽五個分頁都能開啟、沒有水平捲動', async ({ page }) => {
    await page.goto('/')
    for (const [label, heading] of [
      ['附近景點', '附近景點'],
      ['插旗', '插旗'],
      ['旅遊成就', '旅遊成就'],
      ['個人設定', '個人設定'],
    ]) {
      await nav(page, label)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      await noHorizontalOverflow(page)
    }
  })

  test('旗幟設計：換形狀、加文字、復原／重做、儲存、匯出透明 PNG', async ({ page }) => {
    await page.goto('/designer')
    await page.getByRole('button', { name: '盾牌' }).click()
    await expect(page.getByRole('button', { name: '盾牌' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: '復原' }).click()
    await expect(page.getByRole('button', { name: '燕尾旗' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: '重做' }).click()
    await expect(page.getByRole('button', { name: '盾牌' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('tab', { name: '文字' }).click()
    await page.getByRole('button', { name: '加入文字' }).click()
    await page.getByLabel('文字內容').fill('<b>台南</b>')
    await page.getByLabel('旗幟名稱').fill('測試旗幟')
    await page.getByRole('button', { name: '儲存', exact: true }).click()
    await expect(page.getByText('旗幟已儲存')).toBeVisible()
    const dl = page.waitForEvent('download')
    await page.getByRole('button', { name: '匯出透明 PNG' }).click()
    const file = await dl
    expect(file.suggestedFilename()).toMatch(/^travelflag-flag-[a-z0-9]{6}\.png$/)
    const buf = await (await file.createReadStream()).toArray()
    const png = Buffer.concat(buf)
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    expect(png[25]).toBe(6) // color type 6 = RGBA（透明背景）
  })

  test('旗幟圖片去背：上傳 → 自動去掉背景色 → 套用；已加入的圖片也能再去背', async ({ page }) => {
    await page.goto('/designer')
    await page.getByRole('tab', { name: '圖片' }).click()
    await page.locator('input[type=file][accept^="image/png"]').setInputFiles({ name: 'box.png', mimeType: 'image/png', buffer: boxPng() })
    const dlg = page.getByRole('dialog', { name: '圖片去背' })
    await expect(dlg.getByText(/已去掉和四邊相連的背景色，約 89%/)).toBeVisible()
    const alphaAt = (x: number, y: number) => page.getByTestId('bg-canvas').evaluate((c: HTMLCanvasElement, [x, y]) => c.getContext('2d')!.getImageData(Math.floor(c.width * x), Math.floor(c.height * y), 1, 1).data[3], [x, y])
    expect(await alphaAt(0.02, 0.02)).toBe(0)
    expect(await alphaAt(0.5, 0.5)).toBe(255)
    await dlg.getByRole('button', { name: '還原' }).click()
    expect(await alphaAt(0.02, 0.02)).toBe(255)
    await dlg.getByRole('button', { name: '點選要去掉的顏色' }).click()
    const box = (await page.getByTestId('bg-canvas').boundingBox())!
    await page.mouse.click(box.x + 4, box.y + 4)
    await expect(dlg.getByText(/已點 1 處/)).toBeVisible()
    expect(await alphaAt(0.02, 0.02)).toBe(0)
    await dlg.getByRole('button', { name: '套用去背' }).click()
    await expect(dlg).toBeHidden()
    await expect(page.getByText(/圖片已加入/)).toBeVisible()
    await page.getByRole('button', { name: '去背', exact: true }).click()
    await expect(page.getByRole('dialog', { name: '圖片去背' })).toBeVisible()
    await page.getByRole('dialog', { name: '圖片去背' }).getByRole('button', { name: '取消' }).first().click()
    await expect(page.getByRole('dialog', { name: '圖片去背' })).toBeHidden()
    await noHorizontalOverflow(page)
  })

  test('手繪：畫一筆 → 加到旗子上成為「手繪」圖層；全部清除 → 復原救回', async ({ page }) => {
    await page.goto('/designer')
    await page.getByRole('tab', { name: '手繪' }).click()
    await page.getByRole('button', { name: '開始手繪' }).click()
    const dlg = page.getByRole('dialog', { name: '手繪' })
    await expect(dlg.getByRole('button', { name: '加到旗子上' })).toBeDisabled()
    await dlg.getByRole('button', { name: '畫筆顏色 #C8102E' }).click()
    const b = (await page.getByTestId('draw-canvas').boundingBox())!
    await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.3)
    await page.mouse.down()
    for (let i = 1; i <= 10; i++) await page.mouse.move(b.x + b.width * (0.3 + i * 0.04), b.y + b.height * (0.3 + i * 0.03))
    await page.mouse.up()
    const painted = await page.getByTestId('draw-canvas').evaluate((c: HTMLCanvasElement) => {
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
      let n = 0
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++
      return n
    })
    expect(painted).toBeGreaterThan(500)
    await dlg.getByRole('button', { name: '上一步' }).click()
    await expect(dlg.getByRole('button', { name: '加到旗子上' })).toBeDisabled()
    await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5)
    await dlg.getByRole('button', { name: '加到旗子上' }).click()
    await expect(dlg).toBeHidden()
    await expect(page.getByRole('option', { name: /手繪/ })).toBeVisible()
    page.once('dialog', (d) => d.accept())
    await page.getByRole('button', { name: '全部清除' }).click()
    await expect(page.getByRole('listbox', { name: '圖層' })).toBeHidden()
    await page.getByRole('button', { name: '復原' }).click()
    await expect(page.getByRole('option', { name: /手繪/ })).toBeVisible()
    await expect(page.getByRole('option')).toHaveCount(3)
    await noHorizontalOverflow(page)
  })

  test('旗子上直接用手指操作：點選範例圖案 → 拖曳移動 → 圓點縮放 → × 刪除 → 復原', async ({ page }) => {
    await page.goto('/designer')
    const ed = page.getByTestId('flag-editor')
    const icon = ed.getByRole('button', { name: '圖層 1' })
    const b0 = (await icon.boundingBox())!
    // 拖曳移動（範例的指南針）
    await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2)
    await page.mouse.down()
    await page.mouse.move(b0.x + b0.width / 2 + 20, b0.y + b0.height / 2 + 10, { steps: 5 })
    await page.mouse.up()
    await expect(icon).toHaveAttribute('aria-pressed', 'true')
    const b1 = (await icon.boundingBox())!
    expect(b1.x - b0.x).toBeGreaterThan(14)
    expect(b1.y - b0.y).toBeGreaterThan(5)
    // 右下角圓點：往外拉 → 放大
    const h = (await ed.getByLabel('拖曳縮放與旋轉').boundingBox())!
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
    await page.mouse.down()
    await page.mouse.move(h.x + h.width / 2 + 15, h.y + h.height / 2 + 15, { steps: 5 })
    await page.mouse.up()
    expect((await icon.boundingBox())!.width).toBeGreaterThan(b1.width * 1.15)
    // 復原兩次回到原位
    await page.getByRole('button', { name: '復原' }).click()
    await page.getByRole('button', { name: '復原' }).click()
    const b2 = (await icon.boundingBox())!
    expect(Math.abs(b2.x - b0.x)).toBeLessThan(1.5)
    // 選取 → × 刪除
    await page.mouse.click(b2.x + b2.width / 2, b2.y + b2.height / 2)
    await ed.getByRole('button', { name: '刪除這個圖層' }).click()
    await expect(page.getByRole('option')).toHaveCount(1)
    // 點空白處取消選取
    const eb = (await ed.boundingBox())!
    await page.getByRole('button', { name: '圖層 1' }).click()
    await expect(page.getByLabel('調整圖層')).toBeVisible()
    await page.mouse.click(eb.x + eb.width - 6, eb.y + eb.height - 6)
    await expect(page.getByLabel('調整圖層')).toBeHidden()
    await noHorizontalOverflow(page)
  })

  test('手動補登插旗：搜尋景點 → 確認 → 護照統計更新', async ({ page }) => {
    await mockWiki(page)
    await page.goto('/plant')
    await page.getByLabel('搜尋景點名稱').fill('搜尋景點')
    await page.getByRole('button', { name: '搜尋' }).click()
    await page.getByRole('button', { name: /搜尋景點（測試）/ }).click()
    await expect(page.getByText('沒有定位資料，將記錄為「手動補登」')).toBeVisible()
    await page.getByRole('button', { name: /感動/ }).click()
    await page.getByLabel('旅行筆記').fill('測試筆記')
    await page.getByRole('button', { name: '確認插旗' }).click()
    await expect(page.getByRole('heading', { name: '插旗成功！' })).toBeVisible()
    await page.getByRole('button', { name: '查看紀錄' }).click()
    await expect(page.getByText('手動補登')).toBeVisible()
    await expect(page.getByText('臺灣・臺南市')).toBeVisible()
    await nav(page, '旅遊成就')
    await page.getByRole('tab', { name: '台灣' }).click()
    await expect(page.getByText('台灣縣市 1 / 22')).toBeVisible()
  })

  test('紀錄可編輯評分、日期與照片；重新開啟後仍保留；匯出備份 → 刪除 → 匯入還原', async ({ page }) => {
    await mockWiki(page)
    await page.goto('/plant')
    await page.getByLabel('搜尋景點名稱').fill('搜尋景點')
    await page.getByRole('button', { name: '搜尋' }).click()
    await page.getByRole('button', { name: /搜尋景點（測試）/ }).click()
    await page.getByRole('button', { name: '確認插旗' }).click()
    await page.getByRole('button', { name: '查看紀錄' }).click()
    await page.getByRole('radio', { name: '4 顆星' }).click()
    await page.getByLabel('旅遊日期').fill('2024-05-20')
    // 1x1 PNG 照片（App 會轉成 JPEG 存在本機）
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
    await page.locator('input[type=file][multiple]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png })
    await expect(page.getByText('照片（1）')).toBeVisible()
    await page.getByRole('button', { name: '儲存' }).click()
    await expect(page.getByText('已儲存')).toBeVisible()
    // 重新載入（模擬關閉 App 再開啟）
    await page.reload()
    await expect(page.getByLabel('旅遊日期')).toHaveValue('2024-05-20')
    await expect(page.getByRole('radio', { name: '4 顆星' })).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByText('照片（1）')).toBeVisible()
    await nav(page, '旅遊成就')
    await page.getByRole('tab', { name: '年度' }).click()
    await expect(page.getByText('2024', { exact: true })).toBeVisible()
    await page.getByRole('tab', { name: '照片' }).click()
    await expect(page.locator('ul img')).toHaveCount(1)
    // 匯出
    await nav(page, '個人設定')
    const dl = page.waitForEvent('download')
    await page.getByRole('button', { name: '匯出備份' }).click()
    const file = await (await dl).path()
    // 刪除本機資料
    page.once('dialog', (d) => d.accept())
    await page.getByRole('button', { name: '刪除本機資料' }).click()
    await nav(page, '旅遊成就')
    await expect(page.locator('dd').first()).toHaveText('0')
    // 匯入還原
    await nav(page, '個人設定')
    await page.getByLabel('選擇備份檔').setInputFiles(file)
    await expect(page.getByRole('dialog', { name: '確認還原' })).toContainText('旅行紀錄 1 筆')
    await expect(page.getByRole('dialog', { name: '確認還原' })).toContainText('照片 1 張')
    await page.getByRole('button', { name: '確認還原' }).click()
    await nav(page, '旅遊成就')
    await expect(page.locator('dd').first()).toHaveText('1')
    // 再匯入一次不會重複
    await nav(page, '個人設定')
    await page.getByLabel('選擇備份檔').setInputFiles(file)
    await expect(page.getByRole('dialog', { name: '確認還原' })).toContainText('旅行紀錄 0 筆')
  })

  test('建立自己的地標（含照片）→ 插旗 → 照片進入旅行紀錄；搜尋找得到自建地標', async ({ page }) => {
    await mockWiki(page)
    await page.goto('/nearby')
    await page.getByRole('button', { name: '建立地標', exact: true }).click()
    await expect(page.getByRole('heading', { name: '建立自己的地標' })).toBeVisible()
    await page.getByPlaceholder('例如：阿嬤家的老榕樹').fill('秘密海灘（測試）')
    await page.getByRole('combobox', { name: '類型' }).selectOption('coast')
    await page.getByLabel('緯度').fill('22.0')
    await page.getByLabel('經度').fill('120.7')
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
    await page.getByLabel('選擇地標照片').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: png })
    await expect(page.getByAltText('地標照片預覽')).toBeVisible()
    await page.getByRole('button', { name: '建立並插旗' }).click()
    await expect(page.getByText('秘密海灘（測試）')).toBeVisible()
    await page.getByRole('button', { name: '確認插旗' }).click()
    await page.getByRole('button', { name: '查看紀錄' }).click()
    await expect(page.getByText('照片（1）')).toBeVisible()
    // 附近景點頁的「我的地標」與搜尋
    await nav(page, '附近景點')
    await expect(page.getByRole('button', { name: /秘密海灘（測試）/ }).first()).toBeVisible()
    await page.locator('#q').fill('秘密海灘')
    await page.getByRole('button', { name: '搜尋', exact: true }).click()
    await expect(page.getByRole('button', { name: /秘密海灘（測試）/ })).toHaveCount(2)
    // 自建地標頁：沒有語音導覽、可刪除
    await page.getByRole('button', { name: /秘密海灘（測試）/ }).first().click()
    await expect(page.getByText('沒有維基百科條目，所以沒有語音導覽')).toBeVisible()
    page.once('dialog', (d) => d.accept())
    await page.getByRole('button', { name: '刪除這個地標' }).click()
    await expect(page.getByText('找不到想去的地方？')).toBeVisible()
  })

  test('設定我的家：開關標示「我的家」→ 插旗 → 清單與景點頁顯示房子標記、解鎖「我的基地」', async ({ page }) => {
    await mockWiki(page)
    await page.goto('/nearby')
    await page.getByRole('button', { name: '設定我的家' }).click()
    await expect(page.getByRole('heading', { name: '設定我的家' })).toBeVisible()
    await expect(page.getByRole('switch', { name: /這是我的家/ })).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByPlaceholder('例如：我的家、臺南老家')).toHaveValue('我的家')
    await expect(page.getByText(/不會出現地址或座標/)).toBeVisible()
    await page.getByLabel('緯度').fill('22.99')
    await page.getByLabel('經度').fill('120.2')
    await page.getByRole('button', { name: '建立並插旗' }).click()
    await expect(page.getByText('已設定我的家')).toBeVisible()
    await page.getByRole('button', { name: '確認插旗' }).click()
    await nav(page, '附近景點')
    const row = page.getByRole('button', { name: /我的家/ }).first()
    await expect(row).toBeVisible()
    await expect(page.getByRole('button', { name: '設定我的家' })).toHaveCount(0)
    await row.click()
    await expect(page.locator('main').getByText('我的家', { exact: true }).nth(1)).toBeVisible()
    await nav(page, '旅遊成就')
    await page.getByRole('button', { name: '我的旗與家', exact: true }).click()
    await expect(page.getByText('我的基地')).toBeVisible()
    await page.getByRole('button', { name: '已解鎖', exact: true }).click()
    // 資料載入完成後才讀數字：已解鎖清單裡要有「我的基地」
    await expect(page.locator('main ul.grid').getByText('我的基地')).toBeVisible()
    const done = Number((await page.getByText(/^已解鎖 \d+ \/ 100$/).textContent())!.match(/\d+/)![0])
    expect(done).toBeGreaterThanOrEqual(2)
    await expect(page.locator('main ul.grid > li')).toHaveCount(done)
    await noHorizontalOverflow(page)
    // 關掉開關就是一般自建地標
    await page.goto('/place/new?home=1')
    await page.getByRole('switch', { name: /這是我的家/ }).click()
    await expect(page.getByRole('heading', { name: '建立自己的地標' })).toBeVisible()
    await expect(page.getByPlaceholder('例如：阿嬤家的老榕樹')).toHaveValue('')
    await noHorizontalOverflow(page)
  })

  test('搜尋不到 → 「自己建立這個地標」會帶入搜尋的名稱', async ({ page }) => {
    await mockWiki(page)
    await page.route(/wikipedia\.org\/w\/api\.php/, (r) => (new URL(r.request().url()).searchParams.get('generator') === 'search' ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: { query: { pages: [] } } }) : r.fallback()))
    await page.goto('/nearby')
    await page.locator('#q').fill('完全不存在的地方')
    await page.getByRole('button', { name: '搜尋', exact: true }).click()
    await page.getByRole('button', { name: '自己建立這個地標' }).click()
    await expect(page.getByPlaceholder('例如：阿嬤家的老榕樹')).toHaveValue('完全不存在的地方')
  })

  test('維基沒有收錄的地點：用 OpenStreetMap 補充搜尋（含地址），可插旗並算入國家', async ({ page }) => {
    await mockWiki(page)
    await page.goto('/plant')
    await page.getByLabel('搜尋景點名稱').fill('小眾瀑布')
    await page.getByRole('button', { name: '搜尋' }).click()
    await page.getByRole('button', { name: /小眾瀑布（測試）/ }).click()
    await page.getByRole('button', { name: '確認插旗' }).click()
    await expect(page.getByRole('heading', { name: '插旗成功！' })).toBeVisible()
    await nav(page, '旅遊成就')
    await expect(page.getByText('臺灣').first()).toBeVisible()
  })

  test('定位權限被拒絕時顯示說明', async ({ page, context }) => {
    await context.clearPermissions()
    await page.goto('/nearby')
    await page.evaluate(() => {
      navigator.geolocation.getCurrentPosition = (_ok, err) => err?.({ code: 1, message: 'denied', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError)
    })
    await page.getByRole('button', { name: '定位並找景點' }).click()
    await expect(page.getByRole('alert').filter({ hasText: '定位權限被拒絕' }).first()).toBeVisible()
  })

  test('允許定位 → 附近景點（測試資料）→ 語音導覽頁顯示文章與來源授權', async ({ page, context }) => {
    await mockWiki(page)
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: SPOT.lat, longitude: SPOT.lon, accuracy: 20 })
    await page.goto('/nearby')
    await page.getByRole('button', { name: '定位並找景點' }).click()
    await expect(page.getByText('定位精準度約 20 公尺')).toBeVisible()
    await page.getByRole('button', { name: /測試塔（測試）/ }).click()
    await expect(page.getByRole('heading', { name: '測試塔（測試）' })).toBeVisible()
    await expect(page.getByText('這裡是測試塔（測試）。')).toBeVisible()
    await expect(page.getByText('測試書目')).toHaveCount(0) // 參考資料不朗讀
    await expect(page.getByText('CC BY-SA 4.0').first()).toBeVisible()
    // 地址（OpenStreetMap）與導航連結
    await expect(page.getByText('110臺北市測試路1號')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Google 地圖' })).toHaveAttribute('href', /destination=25\.033611,121\.565/)
    // 景點照片：來自 Wikimedia Commons，標示作者與授權
    await expect(page.getByRole('img', { name: '測試塔（測試）' })).toBeVisible()
    await expect(page.locator('figcaption')).toContainText('測試攝影師')
    await expect(page.locator('figcaption')).toContainText('CC BY-SA 4.0')
    // 沒有日文條目：明確告知，不用其他語言冒充
    await page.getByRole('button', { name: /日本語/ }).click()
    await expect(page.getByText(/沒有日本語版維基百科條目/)).toBeVisible()
    await page.getByRole('button', { name: /English/ }).click()
    await expect(page.getByText(/This is Test Tower \(fixture\)/)).toBeVisible()
  })

  test('開發者模擬：抵達提示 → 插旗存在獨立測試空間，不會出現在正式紀錄', async ({ page }) => {
    await mockWiki(page)
    await page.goto('/me')
    await page.getByText('開發者 GPS 模擬').click()
    await page.getByRole('button', { name: '台北101' }).click()
    await expect(page.getByRole('status').filter({ hasText: '開發者模擬模式' })).toBeVisible()
    const sheet = page.getByRole('dialog', { name: '你已抵達景點' })
    await expect(sheet).toBeVisible({ timeout: 15000 })
    await sheet.getByRole('button', { name: /插旗/ }).first().click()
    await expect(page.getByText(/GPS 確認抵達/)).toBeVisible()
    await page.getByRole('button', { name: '確認插旗' }).click()
    await expect(page.getByText('（模擬模式測試紀錄）')).toBeVisible()
    await nav(page, '旅遊成就')
    await expect(page.locator('dd').first()).toHaveText('1')
    await nav(page, '個人設定')
    await page.getByText('開發者 GPS 模擬').click()
    await page.getByRole('button', { name: '結束模擬' }).click()
    await nav(page, '旅遊成就')
    await expect(page.locator('dd').first()).toHaveText('0')
  })

  test('正式建置：預設關閉開發者模擬', async ({ page }) => {
    await page.goto('http://localhost:4320/me')
    await expect(page.getByRole('heading', { name: '個人設定', exact: true })).toBeVisible()
    await expect(page.getByTestId('sim-panel')).toHaveCount(0)
  })

  test('維基百科限流（429）時顯示可理解的錯誤', async ({ page, context }) => {
    await mockWiki(page, { fail: 429 })
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: SPOT.lat, longitude: SPOT.lon, accuracy: 20 })
    await page.goto('/nearby')
    await page.getByRole('button', { name: '定位並找景點' }).click()
    await expect(page.getByText('景點查詢失敗')).toBeVisible({ timeout: 30000 })
    await expect(page.getByText(/查詢太頻繁/)).toBeVisible()
  })
})

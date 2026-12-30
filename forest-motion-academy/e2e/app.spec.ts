import { expect, test } from '@playwright/test'
import { seed, setPoses, stopPoses } from './helpers'

test('首頁 → 設定流程 → 遊戲說明頁', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: '開始遊戲' }).or(page.getByRole('link', { name: '開始遊戲' }))).toBeVisible()
  await page.getByText('開始遊戲').first().click()
  await expect(page.getByText('步驟一：幾位玩家？')).toBeVisible()
  await page.getByText('雙人對戰').click()
  await page.getByRole('button', { name: '下一步' }).click()
  await page.getByText('舉手搶答王').click()
  await page.getByRole('button', { name: '下一步' }).click()
  await page.getByRole('button', { name: '3 年級' }).click()
  await page.getByRole('button', { name: '下一步' }).click()
  await page.getByText('數學').first().click()
  await page.getByRole('button', { name: '下一步' }).click()
  await page.getByRole('button', { name: '下一步' }).click()
  await expect(page.getByText('步驟六：難度與題數')).toBeVisible()
  await page.getByRole('button', { name: '開始！' }).click()
  await expect(page.getByText('為什麼要開鏡頭？')).toBeVisible()
  await expect(page.getByText('不會上傳、不會錄影')).toBeVisible()
})

test('手動模式（不開鏡頭）可以完整玩完一局並看到結算', async ({ page }) => {
  await seed(page, { mode: 'choice', count: 3 })
  await page.goto('/play')
  await page.getByRole('button', { name: /手動模式/ }).click()
  await expect(page.getByText('手動模式：未使用鏡頭')).toBeVisible()
  for (let i = 0; i < 3; i++) {
    const opt = page.locator('section button.card').first()
    await opt.waitFor({ state: 'visible', timeout: 30_000 })
    await expect(page.getByText('比出答案的動作')).toBeVisible({ timeout: 30_000 })
    await opt.click()
    await page.getByRole('button', { name: '下一題' }).click({ timeout: 15_000 })
  }
  await expect(page.getByText('恭喜完成挑戰！')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('錯題分析')).toBeVisible()
})

test('假攝影機 + 真實模型載入 + 注入骨架：校正、作答、結算、離開後關閉鏡頭', async ({ page }) => {
  await seed(page, { mode: 'choice', count: 3 })
  await page.goto('/play')
  await page.getByRole('button', { name: /開啟鏡頭/ }).click()
  // 真實載入 MediaPipe WASM 與模型（假攝影機畫面裡沒有人，辨識結果由測試注入取代）
  await expect(page.getByText('攝影機校正')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('測試模式：骨架資料為自動測試人工產生')).toHaveCount(0)
  const steps: [RegExp, Parameters<typeof setPoses>[1]][] = [
    [/請站在指定區域|請確認頭部|請放下雙手/, [{}]],
    [/請舉起左手/, [{ armL: 'up' }]],
    [/請舉起右手/, [{ armR: 'up' }]],
    [/請雙手舉高/, [{ armL: 'up', armR: 'up' }]],
    [/請身體向左傾斜/, [{ leanDeg: -15 }]],
    [/請身體向右傾斜/, [{ leanDeg: 15 }]],
  ]
  await setPoses(page, [{}])
  await expect(page.getByText('測試模式：骨架資料為自動測試人工產生')).toBeVisible()
  for (const [re, pose] of steps.slice(1)) {
    await expect(page.getByText(re).first()).toBeVisible({ timeout: 10_000 })
    await setPoses(page, [{}])
    await page.waitForTimeout(400)
    await setPoses(page, pose)
    await page.waitForTimeout(900)
  }
  await setPoses(page, [{}])
  await expect(page.getByText('體感動作教學')).toBeVisible({ timeout: 10_000 })
  // 教學：依序做出每個動作
  for (const p of [{ armL: 'up' }, { armR: 'up' }, { armL: 'up', armR: 'up' }, { armL: 'out', armR: 'out' }] as const) {
    await setPoses(page, [p])
    await page.waitForTimeout(1400)
    await setPoses(page, [{}])
    await page.waitForTimeout(400)
  }
  await expect(page.locator('.bg-leaf\\/30')).toHaveCount(4)
  await page.getByRole('button', { name: '開始遊戲' }).click()
  // 每題：放下 → 舉左手（A）→ 放下 → 雙手舉高跳過解析
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText(`第 ${i + 1} / 3 題`)).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('比出答案的動作')).toBeVisible({ timeout: 30_000 })
    await setPoses(page, [{}])
    await page.waitForTimeout(500)
    await setPoses(page, [{ armL: 'up' }])
    await expect(page.getByText('正確答案')).toBeVisible({ timeout: 10_000 })
    await setPoses(page, [{}])
    await page.waitForTimeout(500)
    await setPoses(page, [{ armL: 'up', armR: 'up' }])
    await page.waitForTimeout(1500)
    await setPoses(page, [{}])
  }
  await expect(page.getByText('恭喜完成挑戰！')).toBeVisible({ timeout: 20_000 })
  const before = await page.evaluate(() => (window as unknown as { __fmaVision: { session: { camera: { active: boolean } } } }).__fmaVision.session.camera.active)
  expect(before).toBe(true)
  await stopPoses(page)
  await page.getByRole('button', { name: '回首頁' }).click()
  await expect(page).toHaveURL(/\/$/)
  const after = await page.evaluate(() => {
    const v = (window as unknown as { __fmaVision: { session: { camera: { active: boolean }; status: string } } }).__fmaVision.session
    const tracks = (document.querySelector('video')?.srcObject as MediaStream | null)?.getTracks().filter((t) => t.readyState === 'live').length ?? 0
    return { camera: { active: v.camera.active }, status: v.status, tracks }
  })
  expect(after.tracks).toBe(0)
  expect(after.camera.active).toBe(false)
  expect(after.status).toBe('idle')
})

test('雙人搶答：右邊玩家先舉手取得答題權', async ({ page }) => {
  await seed(page, { mode: 'buzzer', players: 2, count: 3 })
  await page.goto('/play')
  await page.getByRole('button', { name: /開啟鏡頭/ }).click()
  await expect(page.getByText('攝影機校正')).toBeVisible({ timeout: 60_000 })
  const two = (a: object, b: object) => setPoses(page, [{ cx: 0.27, U: 0.12, ...a }, { cx: 0.73, U: 0.12, ...b }])
  await two({}, {})
  await page.getByRole('button', { name: /略過校正/ }).click()
  await page.getByRole('button', { name: '略過教學' }).click()
  await expect(page.getByText('舉手搶答！')).toBeVisible({ timeout: 30_000 })
  await two({}, { armR: 'up' })
  await expect(page.getByText('藍隊取得答題權！').first()).toBeVisible({ timeout: 5_000 })
})

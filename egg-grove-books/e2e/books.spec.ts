import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00+08:00'))
})

async function setIncome(page: Page, amount: string) {
  await page.getByLabel('本月收入').fill(amount)
}
/** 在最後一列空白支出填入；沒有空白列就先按「新增支出」 */
async function addExpense(page: Page, cat: string, amount: string, text?: string) {
  const rows = page.getByTestId('expense-row')
  let n = await rows.count()
  if (n === 0 || (await page.getByLabel(`第 ${n} 筆支出金額`).inputValue()) !== '') {
    await page.getByRole('button', { name: '新增支出' }).click()
    n += 1
  }
  await page.getByLabel(`第 ${n} 筆支出類別`).selectOption({ label: cat })
  await page.getByLabel(`第 ${n} 筆支出金額`).fill(amount)
  if (text) await page.getByLabel(`第 ${n} 筆支出說明`).fill(text)
}
const surplus = (page: Page) => page.locator('[data-testid=summary], [data-testid=year-total], [data-testid=cash-summary], section').first().locator('span.num').first()
async function noHScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
}

test('本月：收入一筆總數，支出用下拉選單選類別、按＋新增欄位，算出稅後淨利；重新整理資料還在', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('月份-label')).toHaveText('2026 年 12 月')
  await setIncome(page, '130000')
  await expect(page.getByTestId('summary')).toContainText('$130,000')
  await addExpense(page, '租金', '30000', '房東')
  await addExpense(page, '貸款', '15000')
  await addExpense(page, '薪水', '28000', '小美')
  await addExpense(page, '薪水', '26000', '阿明')
  await addExpense(page, '稅金', '3000')
  await expect(page.getByTestId('expense-row')).toHaveCount(5)
  await expect(surplus(page)).toHaveText('$28,000')
  await expect(page.getByTestId('summary')).toContainText('$102,000')
  // 改類別、改金額都即時重算
  await page.getByLabel('第 5 筆支出金額').fill('5000')
  await expect(surplus(page)).toHaveText('$26,000')
  await page.getByLabel('本月收入').fill('140000')
  await expect(surplus(page)).toHaveText('$36,000')
  // 新增一列但沒填金額，不算進支出
  await page.getByRole('button', { name: '新增支出' }).click()
  await expect(page.getByTestId('expense-row')).toHaveCount(6)
  await expect(surplus(page)).toHaveText('$36,000')
  await page.reload()
  await expect(surplus(page)).toHaveText('$36,000')
  await expect(page.getByTestId('expense-row')).toHaveCount(5)
  await expect(page.getByLabel('第 3 筆支出說明')).toHaveValue('小美')
  await expect(page.getByLabel('第 1 筆支出類別')).toHaveValue('rent')
  // 刪除要確認
  await page.getByRole('button', { name: '刪除第 5 筆支出' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '刪除' }).click()
  await expect(page.getByTestId('expense-row')).toHaveCount(4)
  await expect(surplus(page)).toHaveText('$41,000')
  // 年度加總分類正確
  await page.getByRole('button', { name: '年度加總' }).click()
  await expect(page.getByTestId('year-total')).toContainText('$99,000')
  await noHScroll(page)
})

test('店家資料：設定店名與 Logo，顯示在每頁上方', async ({ page }) => {
  await page.goto('/#/settings')
  await expect(page.getByTestId('store-name')).toHaveText('我的店家內帳')
  await page.getByLabel('店名').fill('艾格森蛋餅')
  await page.getByRole('button', { name: '儲存', exact: true }).click()
  await expect(page.getByTestId('store-name')).toHaveText('艾格森蛋餅・內帳')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP4z8DwHwyBNIyFQfz/DwBu7Av1LhwBcQAAAABJRU5ErkJggg==', 'base64')
  await page.getByLabel('選擇 Logo 圖片').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png })
  await expect(page.locator('header img[alt="店家 Logo"]')).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('store-name')).toHaveText('艾格森蛋餅・內帳')
  await expect(page.locator('header img[alt="店家 Logo"]')).toBeVisible()
  await expect(page).toHaveTitle('艾格森蛋餅・內帳')
})

test('攤提自動每月列入；年度加總 1～12 月；從上月帶入固定支出', async ({ page }) => {
  await page.goto('/#/settings')
  await page.getByRole('button', { name: '新增攤提項目' }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel('項目名稱').fill('冷凍櫃')
  await d.getByLabel('總金額').fill('120000')
  await d.getByLabel('分幾個月').fill('12')
  await d.getByLabel('開始月份').fill('2026-01')
  await expect(d).toContainText('每月攤提 $10,000')
  await d.getByRole('button', { name: '儲存' }).click()

  await page.getByRole('button', { name: '本月收支' }).click()
  await page.getByRole('button', { name: '上一個月份' }).click()
  await expect(page.getByTestId('月份-label')).toHaveText('2026 年 11 月')
  await setIncome(page, '130000')
  await addExpense(page, '租金', '30000')
  await expect(page.getByTestId('auto-amort')).toContainText('第 11/12 期')
  await expect(surplus(page)).toHaveText('$90,000')
  await page.getByRole('button', { name: '下一個月份' }).click()
  await setIncome(page, '100000')
  await page.getByRole('button', { name: '帶入上月' }).click()
  await expect(page.getByLabel('第 1 筆支出金額')).toHaveValue('30,000')
  await expect(surplus(page)).toHaveText('$60,000')

  await page.getByRole('button', { name: '年度加總' }).click()
  await expect(page.getByTestId('年度-label')).toHaveText('2026 年')
  // 1～10 月只有攤提：各 −10,000；11 月 +90,000；12 月 +60,000
  await expect(page.getByTestId('year-total')).toContainText('$230,000')
  await expect(page.getByTestId('year-total')).toContainText('$180,000')
  await expect(surplus(page)).toHaveText('$50,000')
  await page.getByTestId('year-table').getByRole('button').nth(10).click()
  await expect(page.getByTestId('月份-label')).toHaveText('2026 年 11 月')
  // 2027 年攤提已結束
  await page.getByRole('button', { name: '年度加總' }).click()
  await page.getByRole('button', { name: '下一個年度' }).click()
  await expect(surplus(page)).toHaveText('$0')
  await page.getByRole('button', { name: '上一個年度' }).click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /匯出 2026 年 CSV/ }).click()])
  expect(readFileSync(await dl.path(), 'utf8')).toContain('全年合計,230000')
  await noHScroll(page)
})

test('收銀台預備金：設定標準面額、月底盤點算出多退少補、每月重置', async ({ page }) => {
  await page.goto('/#/cash')
  await page.getByRole('button', { name: '修改' }).click()
  const d = page.getByRole('dialog')
  const set = async (n: number, v: string) => d.getByLabel(`標準 ${n} 元數量`).fill(v)
  await set(500, '4'); await set(100, '30'); await set(50, '10'); await set(10, '50'); await set(5, '20'); await set(1, '30')
  await expect(d.getByRole('button', { name: /儲存（共 \$6,130）/ })).toBeVisible()
  await d.getByRole('button', { name: /儲存/ }).click()
  await expect(surplus(page)).toHaveText('$6,130')
  await expect(page.getByTestId('std-table')).toContainText('$500 × 4 張')

  await page.getByLabel('500 元數量').fill('9')
  await page.getByRole('button', { name: '100 元減 1' }).click()
  await page.getByRole('button', { name: '100 元減 1' }).click()
  await page.getByLabel('1 元數量').fill('35')
  await expect(page.getByTestId('diff-500')).toContainText('多 5 張')
  await expect(page.getByTestId('diff-500')).toContainText('取出 $2,500')
  await expect(page.getByTestId('diff-100')).toContainText('少 2 張')
  await expect(page.getByTestId('diff-100')).toContainText('要補 $200')
  await expect(page.getByTestId('cash-summary')).toContainText('$8,435')
  await expect(page.getByTestId('cash-summary')).toContainText('+$2,305')
  await expect(page.getByTestId('cash-summary')).toContainText('2027 年 1 月 1 號收銀台回到 $6,130')
  await page.getByRole('button', { name: '儲存月底盤點' }).click()
  await expect(page.getByRole('button', { name: '已儲存' })).toBeDisabled()
  // 下個月從標準開始（不延續上月的實點數量）
  await page.getByRole('button', { name: '下一個月份' }).click()
  await expect(page.getByLabel('500 元數量')).toHaveValue('4')
  await expect(page.getByTestId('cash-summary')).toContainText('每種面額都等於標準')
  // 預備金不影響盈餘
  await page.getByRole('button', { name: '本月收支' }).click()
  await expect(surplus(page)).toHaveText('$0')
  await expect(page.getByRole('button', { name: /1 號收銀台預備金/ })).toContainText('$6,130')
  await noHScroll(page)
})

test('備份下載後可在另一台裝置還原；清除資料要二次確認', async ({ page, browser }) => {
  await page.goto('/')
  await setIncome(page, '130000')
  await addExpense(page, '薪水', '28000', '小美')
  await page.getByRole('button', { name: '設定' }).click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /下載備份檔/ }).click()])
  const file = await dl.path()

  const other = await browser.newContext({ locale: 'zh-TW', timezoneId: 'Asia/Taipei' })
  const p2 = await other.newPage()
  await p2.clock.setFixedTime(new Date('2026-12-15T10:00:00+08:00'))
  await p2.goto('/#/settings')
  await p2.getByLabel('選擇備份檔').setInputFiles(file)
  await p2.getByRole('alertdialog').getByRole('button', { name: '還原' }).click()
  await p2.getByRole('button', { name: '本月收支' }).click()
  await expect(surplus(p2)).toHaveText('$102,000')
  // 錯誤檔案不會蓋掉資料
  await p2.getByRole('button', { name: '設定' }).click()
  await p2.getByLabel('選擇備份檔').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"other"}') })
  await expect(p2.getByText('這不是內帳的備份檔')).toBeVisible()
  await other.close()

  await page.getByRole('button', { name: '清除全部資料' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '下一步' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('無法復原')
  await page.getByRole('alertdialog').getByRole('button', { name: '確定清除' }).click()
  await page.getByRole('button', { name: '本月收支' }).click()
  await expect(surplus(page)).toHaveText('$0')
})

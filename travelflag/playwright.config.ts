import { defineConfig, devices } from '@playwright/test'

/**
 * E2E：開發伺服器（5190，開發者模擬開啟）＋正式建置預覽（4320，確認模擬關閉）。
 * 維基百科 API 在 e2e 中以「測試假資料」攔截回應（見 e2e/fixtures.ts），地圖圖資使用真實 OpenFreeMap。
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60000,
  retries: 0,
  workers: 2,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5190', trace: 'off', launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
  webServer: [
    { command: 'npx vite --port 5190 --strictPort', port: 5190, reuseExistingServer: true },
    { command: 'npx vite build && npx vite preview --port 4320 --strictPort', port: 4320, reuseExistingServer: true, timeout: 120000 },
  ],
  projects: [
    { name: 'phone-360', use: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true } },
    { name: 'iphone-390', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    { name: 'phone-430', use: { viewport: { width: 430, height: 932 }, hasTouch: true, isMobile: true } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 860 } } },
  ],
})

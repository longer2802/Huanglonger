import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 2,
  use: { baseURL: 'http://localhost:4340', locale: 'zh-TW', timezoneId: 'Asia/Taipei', trace: 'off' },
  webServer: { command: 'npx vite preview --port 4340 --strictPort --bypass-lock', url: 'http://localhost:4340', reuseExistingServer: true },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    { name: 'android', use: { ...devices['Pixel 7'] } },
  ],
})

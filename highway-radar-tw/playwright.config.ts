import { defineConfig, devices } from '@playwright/test'

const launch = { executablePath: '/opt/pw-browsers/chromium' }
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: 0,
  use: { baseURL: 'http://localhost:3999', locale: 'zh-TW', timezoneId: 'Asia/Taipei' },
  webServer: { command: 'npx next start -p 3999', url: 'http://localhost:3999/api/status', reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'chromium', launchOptions: launch } },
    { name: 'android', use: { ...devices['Pixel 7'], launchOptions: launch } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, launchOptions: launch } },
  ],
})

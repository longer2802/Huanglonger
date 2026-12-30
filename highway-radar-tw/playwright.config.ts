import { defineConfig, devices } from '@playwright/test'

const launch2 = { executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: 0,
  use: { baseURL: 'http://localhost:3999', locale: 'zh-TW', timezoneId: 'Asia/Taipei' },
  webServer: { command: 'npx next start -p 3999', url: 'http://localhost:3999/api/status', reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'chromium', launchOptions: launch2 } },
    { name: 'android', use: { ...devices['Pixel 7'], launchOptions: launch2 } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, launchOptions: launch2 } },
  ],
})

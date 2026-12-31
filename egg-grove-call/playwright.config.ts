import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  retries: 0,
  workers: 1,
  use: { locale: 'zh-TW', timezoneId: 'Asia/Taipei', trace: 'off' },
  webServer: [
    { command: 'npx vite preview --port 4330 --strictPort --bypass-lock', url: 'http://localhost:4330', reuseExistingServer: true },
    { command: 'npx vite preview --port 4331 --strictPort --bypass-lock --outDir dist-emu', url: 'http://localhost:4331', reuseExistingServer: true },
  ],
  projects: [
    { name: 'demo', testMatch: /demo\.spec\.ts/, use: { baseURL: 'http://localhost:4330' } },
    { name: 'cloud', testMatch: /cloud\.spec\.ts/, use: { baseURL: 'http://localhost:4331' } },
  ],
})

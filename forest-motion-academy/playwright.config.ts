import { defineConfig, devices } from '@playwright/test'

/**
 * 端對端測試：使用 Chromium 的「假攝影機」與測試掛勾注入人工骨架。
 * 這些測試驗證遊戲流程與畫面，不代表真實攝影機的辨識準確度（請見 docs/CAMERA_TEST.md）。
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4331',
    trace: 'off',
    permissions: ['camera'],
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
  ],
  webServer: {
    command: 'VITE_TEST_HOOKS=1 npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 4331 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4331',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})

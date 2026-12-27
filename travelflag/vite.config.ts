import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'

// 版本號：Vercel 建置時用 commit SHA，本機用 git
const sha = (process.env.VERCEL_GIT_COMMIT_SHA ?? (() => { try { return execSync('git rev-parse HEAD').toString() } catch { return 'dev' } })()).trim().slice(0, 7)

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(sha), __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'TravelFlag 旅旗・我的行動導遊',
        short_name: '旅旗',
        description: '走遍世界，留下屬於自己的旗幟。3D 地球、GPS 插旗、三語景點語音導覽。',
        lang: 'zh-Hant-TW',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#102D46',
        theme_color: '#102D46',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // 繁簡轉換字典（約 1MB）只在讀簡體文章時才下載，不預先快取
        globIgnores: ['**/cn2t-*.js'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // 地圖圖磚不在這裡離線快取（遵守 OpenFreeMap／OSM 條款，不大量預抓）
        runtimeCaching: [],
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 1400 },
  server: { port: 5190 },
  preview: { port: 4320 },
})

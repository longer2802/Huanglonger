import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'

const sha = (process.env.VERCEL_GIT_COMMIT_SHA ?? (() => { try { return execSync('git rev-parse HEAD').toString() } catch { return 'dev' } })()).trim().slice(0, 7)

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(sha) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: '森友體感學堂 Forest Motion Academy',
        short_name: '森友體感學堂',
        description: '動動身體，動動腦，全家一起來搶答！用鏡頭體感搶答的國小學習遊戲。',
        lang: 'zh-Hant-TW',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#FFF8E9',
        theme_color: '#287653',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/index.html',
        skipWaiting: false,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // 人體辨識模型與 WASM 體積大，不放預先快取；第一次使用時下載並放進執行期快取，之後可離線
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/models/') || url.pathname.startsWith('/wasm/'),
            handler: 'CacheFirst',
            options: { cacheName: 'vision-assets-v1', expiration: { maxEntries: 8 }, cacheableResponse: { statuses: [200] }, rangeRequests: true },
          },
        ],
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 1400 },
  server: { port: 5195 },
  preview: { port: 4330 },
})

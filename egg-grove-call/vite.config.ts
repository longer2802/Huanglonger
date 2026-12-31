import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'

// Firebase App Hosting 建置時會自動提供 FIREBASE_WEBAPP_CONFIG（連結的網頁應用程式設定），
// 這裡把它轉成 VITE_FIREBASE_*，就不用另外手動填環境變數；已手動填的值優先。
try {
  const fb = JSON.parse(process.env.FIREBASE_WEBAPP_CONFIG ?? '{}') as Record<string, string>
  const map: Record<string, string> = { VITE_FIREBASE_API_KEY: 'apiKey', VITE_FIREBASE_AUTH_DOMAIN: 'authDomain', VITE_FIREBASE_DATABASE_URL: 'databaseURL', VITE_FIREBASE_PROJECT_ID: 'projectId', VITE_FIREBASE_APP_ID: 'appId' }
  for (const [k, f] of Object.entries(map)) if (!process.env[k] && fb[f]) process.env[k] = fb[f]
} catch { /* 格式不對就略過，改用手動填的環境變數 */ }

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
        name: '艾格熊智慧叫號機 Egg Grove Call',
        short_name: '艾格熊叫號',
        description: '艾格森蛋餅的取餐叫號系統：手機叫號、電視看板即時同步並語音播報。',
        lang: 'zh-Hant-TW',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#FFF9EE',
        theme_color: '#214E3B',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: '手機遙控器', url: '/remote' },
          { name: '取餐看板', url: '/display' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          { urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/, handler: 'StaleWhileRevalidate', options: { cacheName: 'fonts', expiration: { maxEntries: 20 } } },
        ],
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  server: { port: 5194 },
  preview: { port: 4330 },
})

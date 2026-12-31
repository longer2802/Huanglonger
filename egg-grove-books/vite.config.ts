/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: '艾格森內帳｜月收支與收銀台預備金',
        short_name: '艾格森內帳',
        description: '艾格森蛋餅每月收入、支出（租金、貸款、薪水、攤提、稅金）、稅後盈餘、年度加總與收銀台預備金。資料只存在這台裝置。',
        lang: 'zh-Hant-TW',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#f6f4ef',
        theme_color: '#f6f4ef',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png}'], navigateFallback: '/index.html', cleanupOutdatedCaches: true },
    }),
  ],
  test: { include: ['src/**/*.test.ts'] },
  build: { target: 'es2022' },
  server: { port: 5195 },
  preview: { port: 4340 },
})

import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '國道先知 Highway Radar',
    short_name: '國道先知',
    description: '幾點出發？走哪一條？哪裡換國道？',
    start_url: '/',
    display: 'standalone',
    background_color: '#F7F9FC',
    theme_color: '#102A43',
    lang: 'zh-Hant-TW',
    icons: [
      { src: '/icon-192', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}

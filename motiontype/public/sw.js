/* 字動森 Service Worker：離線可開啟、可編輯（作品存在 IndexedDB，不經過這裡） */
const VERSION = 'mt-v1'
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/favicon.svg', '/icons/icon-192.png', '/icons/apple-touch-icon.png']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== 'mt-fonts').map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting()
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  // Google Fonts：快取後離線也能用同一套字型
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.open('mt-fonts').then(async (c) => {
        const hit = await c.match(req)
        const net = fetch(req)
          .then((r) => {
            if (r.ok || r.type === 'opaque') c.put(req, r.clone())
            return r
          })
          .catch(() => hit)
        return hit || net
      }),
    )
    return
  }
  if (url.origin !== self.location.origin) return
  // 頁面：網路優先，離線時用快取
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          const copy = r.clone()
          caches.open(VERSION).then((c) => c.put('/index.html', copy))
          return r
        })
        .catch(() => caches.match('/index.html')),
    )
    return
  }
  // 打包後的檔名含雜湊：快取優先
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((r) => {
            if (r.ok) {
              const copy = r.clone()
              caches.open(VERSION).then((c) => c.put(req, copy))
            }
            return r
          }),
      ),
    )
  }
})

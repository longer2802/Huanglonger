// App Hosting 的正式伺服器：提供 dist/ 靜態檔（含 SPA 路由），並把 /__/auth/*、/__/firebase/* 轉給 Firebase，
// 讓 Google 登入在同一個網域完成（iPhone Safari 會擋跨網站儲存，不同網域會一直要求重新登入）。
import { createServer, request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), process.env.STATIC_DIR || 'dist')
const port = Number(process.env.PORT || 8080)

export function authTarget(env = process.env) {
  if (env.AUTH_PROXY_TARGET) return env.AUTH_PROXY_TARGET.replace(/\/$/, '')
  let host = env.VITE_FIREBASE_AUTH_DOMAIN
  for (const k of ['FIREBASE_WEBAPP_CONFIG', 'FIREBASE_CONFIG']) {
    if (host) break
    try { const c = JSON.parse(env[k] || '{}'); host = c.authDomain || (c.projectId ? `${c.projectId}.firebaseapp.com` : '') } catch { /* 略過 */ }
  }
  if (!host) { try { host = readFileSync(join(root, '.auth-target'), 'utf8').trim() } catch { /* 沒有 */ } }
  return host ? `https://${host}` : ''
}
const target = authTarget()

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' }

function proxy(req, res) {
  if (!target) { res.writeHead(502).end('auth proxy not configured'); return }
  const t = new URL(req.url, target)
  const send = t.protocol === 'http:' ? httpRequest : httpsRequest
  const headers = { ...req.headers, host: t.host }
  delete headers['accept-encoding']
  const up = send(t, { method: req.method, headers }, (r) => { res.writeHead(r.statusCode || 502, r.headers); r.pipe(res) })
  up.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end() })
  req.pipe(up)
}

function file(res, path, status = 200) {
  const ext = extname(path)
  const immutable = path.includes(`${join(root, 'assets')}`)
  res.writeHead(status, {
    'content-type': TYPES[ext] || 'application/octet-stream',
    'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff',
  })
  createReadStream(path).pipe(res)
}

export const server = createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://x')
  if (url.pathname.startsWith('/__/auth/') || url.pathname.startsWith('/__/firebase/')) return proxy(req, res)
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return }
  let p
  try { p = normalize(join(root, decodeURIComponent(url.pathname))) } catch { res.writeHead(400).end(); return }
  if (!p.startsWith(root) || p.slice(root.length).split(/[\\/]/).some((s) => s.startsWith('.'))) { res.writeHead(404).end(); return }
  if (existsSync(p) && statSync(p).isFile()) return file(res, p)
  if (extname(url.pathname)) { res.writeHead(404).end(); return }
  file(res, join(root, 'index.html'))
})

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  server.listen(port, '0.0.0.0', () => console.log(`listening on ${port}, auth proxy → ${target || '(none)'}`))
}

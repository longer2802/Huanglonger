import { cacheGet, cachePut } from '../lib/db'

/**
 * Wikimedia API 用戶端：
 * - 節流：同一主機最多 2 個同時請求、每個請求間隔至少 250ms
 * - 去重：相同網址進行中時共用同一個 Promise
 * - 快取：IndexedDB（公開資料），依呼叫者指定的有效期
 * - 重試：網路錯誤指數退避；HTTP 429／503 依 Retry-After 等待
 * - 逾時：預設 12 秒；支援 AbortController
 * - 識別：Api-User-Agent（瀏覽器不能改 User-Agent，這是 Wikimedia 建議的做法）
 */
export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const APP_AGENT = `TravelFlag/0.1 (${import.meta.env.VITE_CONTACT || 'https://github.com/longer2802/Huanglonger'})`
/**
 * 各主機的使用規範：
 * - Wikimedia：最多 2 個同時請求、間隔 250ms，帶 Api-User-Agent
 * - OSM Nominatim：整個 App 每秒最多 1 次（usage policy），一次只送一個；
 *   不送自訂標頭（避免 CORS 預檢），瀏覽器會自動帶 Referer 作為識別
 */
const HOSTS: Record<string, { max: number; gap: number; agent: boolean }> = {
  'nominatim.openstreetmap.org': { max: 1, gap: 1100, agent: false },
}
const here = () => (typeof location !== 'undefined' ? location : undefined)
/** 本 App 自己的伺服器（照片／資料中繼）：不需節流與識別標頭 */
const rule = (host: string) => HOSTS[host] ?? (host === here()?.host ? { max: 4, gap: 0, agent: false } : { max: 2, gap: 250, agent: true })
const inflight = new Map<string, Promise<unknown>>()
const hostState = new Map<string, { active: number; last: number; queue: (() => void)[]; blockedUntil: number }>()

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      rej(new DOMException('Aborted', 'AbortError'))
    })
  })

async function slot(host: string, signal?: AbortSignal) {
  let s = hostState.get(host)
  if (!s) hostState.set(host, (s = { active: 0, last: 0, queue: [], blockedUntil: 0 }))
  if (s.active >= rule(host).max) await new Promise<void>((r) => s!.queue.push(r))
  s.active++
  const wait = Math.max(s.blockedUntil - Date.now(), s.last + rule(host).gap - Date.now(), 0)
  if (wait) await sleep(wait, signal).catch((e) => (release(host), Promise.reject(e)))
  s.last = Date.now()
}
function release(host: string) {
  const s = hostState.get(host)!
  s.active--
  s.queue.shift()?.()
}

export interface GetOpts {
  signal?: AbortSignal
  cacheMs?: number // 0＝不用快取
  timeoutMs?: number
  retries?: number
}

export async function getJSON<T>(url: string, opts: GetOpts = {}): Promise<T> {
  const { cacheMs = 0 } = opts
  if (cacheMs) {
    const hit = await cacheGet<T>(url, cacheMs)
    if (hit !== undefined) return hit
  }
  const existing = inflight.get(url) as Promise<T> | undefined
  if (existing) return existing
  const p = doFetch<T>(url, opts).then(async (v) => {
    if (cacheMs) await cachePut(url, v)
    return v
  })
  inflight.set(url, p)
  p.finally(() => inflight.delete(url)).catch(() => undefined)
  return p
}

async function doFetch<T>(url: string, { signal, timeoutMs = 12000, retries = 2 }: GetOpts): Promise<T> {
  const host = new URL(url, here()?.href ?? 'http://localhost/').host
  let attempt = 0
  for (;;) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    await slot(host, signal)
    const ctl = new AbortController()
    const onAbort = () => ctl.abort()
    signal?.addEventListener('abort', onAbort)
    const timer = setTimeout(() => ctl.abort(), timeoutMs)
    try {
      const res = await fetch(url, rule(host).agent ? { signal: ctl.signal, headers: { 'Api-User-Agent': APP_AGENT } } : { signal: ctl.signal })
      if (res.status === 429 || res.status === 503) {
        const ra = Number(res.headers.get('Retry-After'))
        const wait = Number.isFinite(ra) && ra > 0 ? Math.min(ra, 60) * 1000 : 2000 * 2 ** attempt
        hostState.get(host)!.blockedUntil = Date.now() + wait
        if (attempt++ >= retries) throw new HttpError(res.status, res.status === 429 ? `查詢太頻繁，${host.includes('openstreetmap') ? 'OpenStreetMap' : '維基百科'}暫時限制了請求，請稍後再試` : `${host.includes('openstreetmap') ? 'OpenStreetMap' : '維基百科'}暫時無法使用`)
        continue
      }
      if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status}`)
      let json: T & { error?: { info?: string } }
      try {
        json = (await res.json()) as T & { error?: { info?: string } }
      } catch {
        throw new HttpError(415, '回應格式不正確') // 例如拿到 HTML 網頁：不是網路問題，不重試
      }
      if (json && typeof json === 'object' && 'error' in json && json.error) throw new HttpError(400, json.error.info || 'API 錯誤')
      return json
    } catch (e) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      if (e instanceof HttpError && e.status !== 429 && e.status !== 503) throw e
      if (e instanceof HttpError) throw e
      // 網路錯誤或逾時：退避重試
      if (attempt++ >= retries) throw new HttpError(0, ctl.signal.aborted ? '連線逾時' : '網路連線失敗')
      await sleep(800 * 2 ** attempt, signal)
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      release(host)
    }
  }
}

export const qs = (params: Record<string, string | number | boolean | undefined>) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== false)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&')

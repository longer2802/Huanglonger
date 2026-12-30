import 'server-only'

export const UA = 'HighwayRadar/0.1 (https://github.com/longer2802/Huanglonger)'

/** 逾時與重試；只用在程式內固定的官方或公開服務網址，不接受使用者輸入的網址 */
export async function fetchJSON<T>(url: string, init: RequestInit & { timeoutMs?: number; retries?: number } = {}): Promise<T> {
  const { timeoutMs = 10000, retries = 1, ...rest } = init
  let last: unknown
  for (let i = 0; i <= retries; i++) {
    try {
      const r = await fetch(url, { ...rest, headers: { 'User-Agent': UA, Accept: 'application/json', ...(rest.headers ?? {}) }, signal: AbortSignal.timeout(timeoutMs), cache: 'no-store' })
      if (r.status === 429 || r.status >= 500) throw new Error(`HTTP ${r.status}`)
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { fatal: true })
      return (await r.json()) as T
    } catch (e) {
      last = e
      if ((e as { fatal?: boolean }).fatal) break
      await new Promise((res) => setTimeout(res, 600 * (i + 1)))
    }
  }
  throw last
}

/** 簡單的記憶體快取（同一個 Function 實例內共用） */
export function memo<T>(ttlMs: number) {
  const store = new Map<string, { at: number; v: Promise<T> }>()
  return (key: string, make: () => Promise<T>): Promise<T> => {
    const hit = store.get(key)
    if (hit && Date.now() - hit.at < ttlMs) return hit.v
    const v = make().catch((e) => {
      store.delete(key)
      throw e
    })
    store.set(key, { at: Date.now(), v })
    if (store.size > 500) store.delete(store.keys().next().value!)
    return v
  }
}

import { afterEach, describe, expect, it, vi } from 'vitest'
import { getJSON, HttpError } from '../../src/services/http'

afterEach(() => vi.unstubAllGlobals())

describe('Wikimedia 用戶端', () => {
  it('相同網址同時請求只會打一次 API（去重）', async () => {
    let calls = 0
    vi.stubGlobal('fetch', async () => {
      calls++
      await new Promise((r) => setTimeout(r, 30))
      return new Response('{"ok":1}')
    })
    const u = 'https://zh.wikipedia.org/w/api.php?dedupe=1'
    const [a, b] = await Promise.all([getJSON(u), getJSON(u)])
    expect(a).toEqual({ ok: 1 })
    expect(b).toEqual({ ok: 1 })
    expect(calls).toBe(1)
  })
  it('快取：第二次直接讀 IndexedDB', async () => {
    let calls = 0
    vi.stubGlobal('fetch', async () => (calls++, new Response('{"v":2}')))
    const u = 'https://zh.wikipedia.org/w/api.php?cache=1'
    await getJSON(u, { cacheMs: 60000 })
    expect(await getJSON(u, { cacheMs: 60000 })).toEqual({ v: 2 })
    expect(calls).toBe(1)
  })
  it('429 依 Retry-After 等待後重試', async () => {
    let calls = 0
    vi.stubGlobal('fetch', async () => (++calls === 1 ? new Response('', { status: 429, headers: { 'Retry-After': '1' } }) : new Response('{"ok":true}')))
    const t0 = Date.now()
    expect(await getJSON('https://en.wikipedia.org/w/api.php?r=1')).toEqual({ ok: true })
    expect(calls).toBe(2)
    expect(Date.now() - t0).toBeGreaterThanOrEqual(950)
  })
  it('429 重試用完後回傳清楚的中文錯誤', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 429, headers: { 'Retry-After': '0' } }))
    await expect(getJSON('https://ja.wikipedia.org/w/api.php?r=2', { retries: 0 })).rejects.toThrow('查詢太頻繁')
  })
  it('HTTP 404 不重試', async () => {
    let calls = 0
    vi.stubGlobal('fetch', async () => (calls++, new Response('', { status: 404 })))
    await expect(getJSON('https://zh.wikipedia.org/w/api.php?r=3')).rejects.toBeInstanceOf(HttpError)
    expect(calls).toBe(1)
  })
  it('AbortController 可取消', async () => {
    vi.stubGlobal('fetch', (_u: string, init: RequestInit) => new Promise((_, rej) => init.signal?.addEventListener('abort', () => rej(new DOMException('x', 'AbortError')))))
    const c = new AbortController()
    const p = getJSON('https://zh.wikipedia.org/w/api.php?r=4', { signal: c.signal })
    setTimeout(() => c.abort(), 20)
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
  })
  it('送出 Api-User-Agent 識別標頭，不含私人 Email', async () => {
    let h: Headers | undefined
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => ((h = new Headers(init.headers)), new Response('{}')))
    await getJSON('https://zh.wikipedia.org/w/api.php?r=5')
    expect(h?.get('Api-User-Agent')).toMatch(/^TravelFlag\/0\.1 \(https:\/\/github\.com\//)
    expect(h?.get('Api-User-Agent')).not.toMatch(/@/)
  })
})

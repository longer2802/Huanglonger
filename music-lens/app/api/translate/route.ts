// 歌詞翻譯 API（同源專用）。歌詞只在記憶體中處理，不保存、不轉給第三方。
import { NextResponse } from 'next/server'
import { translateServer } from '@/lib/serverTranslate'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_LINES = 16
const MAX_CHARS = 300
const LANGS = new Set(['en', 'ja', 'ko'])
// 簡易限流（單一執行個體）：每個 IP 每分鐘最多 40 次
const hits = new Map<string, number[]>()
function limited(ip: string): boolean {
  const now = Date.now()
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < 60_000)
  arr.push(now)
  hits.set(ip, arr)
  if (hits.size > 5000) hits.clear()
  return arr.length > 40
}
const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: Request) {
  const origin = req.headers.get('origin')
  const host = req.headers.get('host')
  if (origin && host && new URL(origin).host !== host) return json({ error: 'forbidden' }, 403)
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'local'
  if (limited(ip)) return json({ error: 'rate_limited', message: '翻譯請求太頻繁，請稍後再試' }, 429)
  let body: { lang?: string; lines?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad_request' }, 400)
  }
  const lang = String(body.lang ?? '')
  const lines = Array.isArray(body.lines) ? body.lines.map((x) => String(x ?? '').slice(0, MAX_CHARS)) : null
  if (!LANGS.has(lang) || !lines || lines.length === 0 || lines.length > MAX_LINES) return json({ error: 'bad_request' }, 400)
  try {
    return json({ lines: await translateServer(lang, lines) })
  } catch {
    return json({ error: 'failed', message: '翻譯服務暫時無法使用' }, 503)
  }
}

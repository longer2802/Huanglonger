// 音樂辨識代理：金鑰只在伺服器端，前端永遠拿不到。不保存音訊，處理完即丟棄。
import { NextResponse } from 'next/server'
import { decide, readConfig, release, reserve } from '@/lib/quota'
import { normalizeAudd } from '@/lib/recognition'
import { getState, setState, todayTW } from '@/lib/serverQuota'

export const dynamic = 'force-dynamic'
export const maxDuration = 20

const MAX_BYTES = 1_500_000 // 約 12 秒壓縮音訊綽綽有餘
const ALLOWED = /^audio\/(webm|ogg|mp4|mpeg|aac|x-m4a|wav)/

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: Request) {
  const cfg = readConfig(process.env)
  const today = todayTW()
  const d = decide(cfg, getState(), today)
  if (!d.ok) return json({ error: d.code, message: d.message }, d.code === 'busy' ? 429 : 403)

  // 只接受同源請求，降低被其他網站盜用額度的機會
  const origin = req.headers.get('origin')
  const host = req.headers.get('host')
  if (origin && host && new URL(origin).host !== host) return json({ error: 'forbidden', message: '不允許的來源' }, 403)

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return json({ error: 'bad_request', message: '格式錯誤' }, 400)
  }
  const file = form.get('audio')
  if (!(file instanceof Blob)) return json({ error: 'bad_request', message: '沒有收到音訊' }, 400)
  if (file.size > MAX_BYTES) return json({ error: 'too_large', message: '音訊太長，請錄 5～12 秒' }, 413)
  if (file.size < 2000) return json({ error: 'too_small', message: '音訊太短或沒有聲音' }, 400)
  const type = (file.type || '').split(';')[0]
  if (type && !ALLOWED.test(type)) return json({ error: 'bad_type', message: '不支援的音訊格式' }, 415)

  setState(reserve(getState(), today))
  let refund = false
  try {
    const out = new FormData()
    out.append('api_token', process.env.AUDD_API_TOKEN as string)
    out.append('return', 'apple_music,spotify')
    out.append('file', file, 'clip')
    const r = await fetch('https://api.audd.io/', { method: 'POST', body: out, signal: AbortSignal.timeout(15000) })
    if (!r.ok) {
      refund = true
      return json({ error: 'upstream', message: '辨識服務暫時無法使用，請改用手動搜尋。' }, 502)
    }
    const data = (await r.json()) as { status?: string; error?: { error_code?: number } }
    if (data.status !== 'success') {
      refund = true
      // 300 = 無法從音訊建立指紋（太安靜、雜音、不是音樂）
      if (data.error?.error_code === 300) return json({ result: null, message: '聽不清楚，請靠近音源、在較安靜的地方再試一次，或改用手動搜尋。' })
      return json({ error: 'upstream', message: '辨識服務暫時無法使用，請改用手動搜尋。' }, 502)
    }
    const result = normalizeAudd(data)
    if (!result) return json({ result: null, message: '沒有辨識到歌曲，可以靠近音源再試一次，或改用手動搜尋。' })
    return json({ result })
  } catch {
    refund = true
    return json({ error: 'upstream', message: '辨識服務暫時無法使用，請改用手動搜尋。' }, 502)
  } finally {
    setState(release(getState(), refund))
  }
}

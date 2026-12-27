/**
 * 景點照片中繼（Vercel Function，免費方案內）：
 * Wikimedia 會把「其他網站直接嵌入」的圖片請求（尤其是手機）當成機器流量，回 HTTP 429，
 * 所以改由伺服器依 Wikimedia User-Agent 政策（標明 App 名稱與聯絡網址）取圖，
 * 再用 Vercel CDN 長時間快取，同一張圖全世界只需要向 Wikimedia 取一次。
 *
 * 只接受 Wikimedia Commons 檔名與 Wikimedia 標準縮圖寬度；只回傳圖片，不轉送其他內容。
 */
export const WIDTHS = [120, 250, 330, 500, 960, 1280] as const
const UA = 'TravelFlag/0.1 (https://travelflag.vercel.app; https://github.com/longer2802/Huanglonger) image-relay'
const MAX_BYTES = 6 * 1024 * 1024

export function validFile(f: string | null): f is string {
  return !!f && f.length <= 240 && !/[/\\#?<>|{}\u0000-\u001f]/.test(f) && /\.(jpe?g|png|webp|gif|tiff?|svg)$/i.test(f)
}

const fail = (status: number, msg: string, cacheS = 60) =>
  new Response(msg, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': `public, max-age=${cacheS}, s-maxage=${cacheS}` } })

export async function GET(request: Request): Promise<Response> {
  const u = new URL(request.url)
  const file = u.searchParams.get('file')?.replace(/^File:/i, '').replace(/ /g, '_') ?? null
  const w = Number(u.searchParams.get('w') ?? 960)
  if (!validFile(file)) return fail(400, 'invalid file', 86400)
  if (!(WIDTHS as readonly number[]).includes(w)) return fail(400, 'invalid width', 86400)

  const src = `https://commons.wikimedia.org/w/index.php?title=Special:Redirect/file/${encodeURIComponent(file)}&width=${w}`
  let res: Response
  try {
    res = await fetch(src, { headers: { 'User-Agent': UA, Accept: 'image/webp,image/jpeg,image/png,image/*;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(15000) })
  } catch {
    return fail(504, 'upstream timeout', 30)
  }
  // 只允許最後落在 Wikimedia 上傳伺服器的圖片
  const finalHost = new URL(res.url || src).host
  if (!finalHost.endsWith('.wikimedia.org')) return fail(502, 'unexpected upstream', 300)
  if (res.status === 404) return fail(404, 'not found', 86400)
  if (!res.ok) return fail(502, `upstream ${res.status}`, res.status === 429 ? 30 : 120)
  const type = res.headers.get('content-type') ?? ''
  if (!/^image\/(jpeg|png|webp|gif)/.test(type)) return fail(502, 'not an image', 300)
  const buf = await res.arrayBuffer()
  if (buf.byteLength > MAX_BYTES) return fail(502, 'too large', 3600)
  return new Response(buf, {
    status: 200,
    headers: {
      'content-type': type,
      // 瀏覽器快取 7 天、Vercel CDN 快取 30 天
      'cache-control': 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400',
      'x-content-type-options': 'nosniff',
      'access-control-allow-origin': '*',
    },
  })
}

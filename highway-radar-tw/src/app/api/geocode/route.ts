import { geocode } from '@/server/geocode'

/** 地址／地標搜尋（台灣，OpenStreetMap Nominatim） */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get('q')?.trim() ?? ''
  if (q.length < 2 || q.length > 60) return Response.json({ error: '請輸入 2 到 60 個字' }, { status: 400 })
  try {
    const places = await geocode(q)
    return Response.json({ places }, { headers: { 'cache-control': 'public, s-maxage=86400, stale-while-revalidate=86400' } })
  } catch {
    return Response.json({ error: '地址搜尋暫時無法使用，可以改用目前位置或最近查詢' }, { status: 502 })
  }
}

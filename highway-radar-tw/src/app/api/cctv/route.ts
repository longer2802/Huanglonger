import { connection } from 'next/server'
import { tdxConfigured, tdxCctv } from '@/server/tdx'

/** 國道監視器清單（位置與影像網址）；影像本身由瀏覽器直接向高公局讀取 */
export async function GET() {
  await connection()
  if (!tdxConfigured()) return Response.json({ error: '尚未設定 TDX 金鑰，無法取得監視器清單', cameras: [] }, { status: 503 })
  try {
    const { cameras, updateTime } = await tdxCctv()
    return Response.json({ updateTime, cameras }, { headers: { 'cache-control': 'public, s-maxage=3600, stale-while-revalidate=86400' } })
  } catch (e) {
    return Response.json({ error: `監視器清單暫時無法取得（${(e as Error).message}）`, cameras: [] }, { status: 502 })
  }
}

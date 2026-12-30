import { connection } from 'next/server'
import { latestNews } from '@/server/news'

/** 最新消息：高乘載、匝道管制、封閉施工（官方來源整理，10 分鐘更新一次） */
export async function GET() {
  await connection()
  try {
    return Response.json(await latestNews(), { headers: { 'cache-control': 'public, s-maxage=600, stale-while-revalidate=1800' } })
  } catch (e) {
    return Response.json({ items: [], error: `最新消息暫時無法取得（${(e as Error).message}）` }, { status: 502 })
  }
}

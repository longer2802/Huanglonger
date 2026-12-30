import { connection } from 'next/server'
import { graph } from '@/server/graph'
import { overpassDiag } from '@/server/geocode'
import { tdxCctvDiag, tdxConfigured, tdxDiag, tdxNewsDiag } from '@/server/tdx'

/** TDX 路段對應診斷：只在預覽環境開放（正式網站回 404），只回統計數字 */
export async function GET(req: Request) {
  await connection()
  if (process.env.VERCEL_ENV === 'production') return new Response('Not found', { status: 404 })
  if (new URL(req.url).searchParams.get('ov')) return Response.json(await overpassDiag(), { headers: { 'cache-control': 'no-store' } })
  if (!tdxConfigured()) return Response.json({ error: 'TDX 未設定' }, { status: 503 })
  if (new URL(req.url).searchParams.get('cctv')) return Response.json(await tdxCctvDiag(), { headers: { 'cache-control': 'no-store' } })
  if (new URL(req.url).searchParams.get('news')) return Response.json(await tdxNewsDiag(), { headers: { 'cache-control': 'no-store' } })
  const road = new URL(req.url).searchParams.get('road')?.slice(0, 20) || undefined
  return Response.json(await tdxDiag(graph(), road), { headers: { 'cache-control': 'no-store' } })
}

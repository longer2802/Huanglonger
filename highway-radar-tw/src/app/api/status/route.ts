import { connection } from 'next/server'
import { graph } from '@/server/graph'
import { speedSource } from '@/server/plan'
import { tdxConfigured } from '@/server/tdx'

/** 資料狀態：即時資料是否可用、更新時間、路網版本 */
export async function GET() {
  await connection()
  const G = graph()
  const { live } = await speedSource(G)
  return Response.json(
    { live, tdxConfigured: tdxConfigured(), graph: { builtAt: G.g.meta.builtAt, nodes: G.n, edges: G.m, source: G.g.meta.source } },
    { headers: { 'cache-control': 'public, s-maxage=30, stale-while-revalidate=60' } },
  )
}

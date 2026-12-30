import { z } from 'zod'
import { plan, PlanError } from '@/server/plan'

const Pt = z.object({ lat: z.number().min(21.5).max(26.6), lon: z.number().min(118).max(122.5) })
const Body = z.object({ origin: Pt, dest: Pt, departAt: z.number().int().optional() })

/** 路線分析：POST { origin, dest, departAt } */
export async function POST(req: Request) {
  let body: z.infer<typeof Body>
  try {
    body = Body.parse(await req.json())
  } catch {
    return Response.json({ error: '起點或終點不在台灣範圍內，或格式不正確' }, { status: 400 })
  }
  const now = Date.now()
  const departAt = body.departAt ?? now
  if (departAt < now - 15 * 60_000 || departAt > now + 14 * 86400_000) return Response.json({ error: '出發時間需在現在到 14 天內' }, { status: 400 })
  try {
    return Response.json(await plan(body.origin, body.dest, departAt), { headers: { 'cache-control': 'no-store' } })
  } catch (e) {
    if (e instanceof PlanError) return Response.json({ error: e.message, code: e.code }, { status: 422 })
    console.error(e)
    return Response.json({ error: '分析失敗，請稍後再試' }, { status: 500 })
  }
}

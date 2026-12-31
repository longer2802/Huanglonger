import { z } from 'zod'
import { plan, PlanError } from '@/server/plan'

const Pt = z.object({ lat: z.number().min(21.5).max(26.6), lon: z.number().min(118).max(122.5) })
const Body = z.object({ origin: Pt, dest: Pt, departAt: z.number().int().optional(), hov: z.boolean().optional(), heading: z.number().min(0).max(360).optional() })

const BAD = () => Response.json({ error: '起點或終點不在台灣範圍內，或格式不正確' }, { status: 400 })

/** 路線分析：POST { origin, dest, departAt } */
export async function POST(req: Request) {
  let body: z.infer<typeof Body>
  try {
    body = Body.parse(await req.json())
  } catch {
    return BAD()
  }
  return run(body)
}

/** 同樣的分析，用網址參數：GET ?o=lat,lon&d=lat,lon[&t=毫秒]（分享連結、檢查用；只讀取，不儲存任何資料） */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  const pt = (v: string | null) => {
    const [lat, lon] = (v ?? '').split(',').map(Number)
    return { lat, lon }
  }
  const r = Body.safeParse({ origin: pt(q.get('o')), dest: pt(q.get('d')), departAt: q.get('t') ? Number(q.get('t')) : undefined, hov: q.get('hov') === '1' || undefined })
  return r.success ? run(r.data) : BAD()
}

async function run(body: z.infer<typeof Body>) {
  const now = Date.now()
  const departAt = body.departAt ?? now
  if (departAt < now - 15 * 60_000 || departAt > now + 14 * 86400_000) return Response.json({ error: '出發時間需在現在到 14 天內' }, { status: 400 })
  try {
    return Response.json(await plan(body.origin, body.dest, departAt, { hov: body.hov, heading: body.heading }), { headers: { 'cache-control': 'no-store' } })
  } catch (e) {
    if (e instanceof PlanError) return Response.json({ error: e.message, code: e.code }, { status: 422 })
    console.error(e)
    return Response.json({ error: '分析失敗，請稍後再試' }, { status: 500 })
  }
}

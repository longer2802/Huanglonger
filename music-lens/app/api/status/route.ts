import { NextResponse } from 'next/server'
import { decide, readConfig, remaining } from '@/lib/quota'
import { getState, todayTW } from '@/lib/serverQuota'

export const dynamic = 'force-dynamic'

export function GET() {
  const cfg = readConfig(process.env)
  const st = getState()
  const today = todayTW()
  const d = decide(cfg, { ...st, inFlight: 0 }, today)
  return NextResponse.json(
    {
      recognition: d.ok ? 'available' : d.code,
      message: d.ok ? null : d.message,
      provider: 'AudD',
      remaining: d.ok ? remaining(cfg, st, today) : null,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

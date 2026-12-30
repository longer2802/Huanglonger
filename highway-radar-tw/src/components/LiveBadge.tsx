'use client'
import { useEffect, useState } from 'react'
import { CircleAlert, CircleCheck, CircleDashed, WifiOff } from 'lucide-react'
import type { LiveStatus } from '@/lib/types'
import { hm } from '@/lib/time'

const STYLE: Record<LiveStatus['state'], { label: string; cls: string; Icon: typeof CircleCheck }> = {
  live: { label: '即時資料', cls: 'bg-ok/15 text-ok', Icon: CircleCheck },
  recent: { label: '最近有效資料', cls: 'bg-warn/20 text-[#8a6a00] dark:text-warn', Icon: CircleDashed },
  stale: { label: '資料過期', cls: 'bg-jam/15 text-jam', Icon: CircleAlert },
  error: { label: '連線中斷', cls: 'bg-bad/15 text-bad', Icon: WifiOff },
  'not-configured': { label: '尚無即時資料', cls: 'bg-black/10 dark:bg-white/10', Icon: CircleDashed },
}

export function LivePill({ live }: { live: LiveStatus }) {
  const s = STYLE[live.state]
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-bold ${s.cls}`} title={live.message}>
      <s.Icon size={15} aria-hidden />
      {s.label}
      {live.updatedAt ? ` ${hm(live.updatedAt)}` : ''}
    </span>
  )
}

/** 讀取資料狀態（每分鐘更新） */
export function useLiveStatus() {
  const [live, setLive] = useState<LiveStatus | null>(null)
  useEffect(() => {
    let stop = false
    const load = () =>
      fetch('/api/status')
        .then((r) => r.json())
        .then((j) => !stop && setLive(j.live))
        .catch(() => !stop && setLive({ state: 'error', message: '無法連線到國道先知伺服器' }))
    load()
    const t = setInterval(load, 60_000)
    return () => {
      stop = true
      clearInterval(t)
    }
  }, [])
  return live
}

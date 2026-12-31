import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp, useValue } from './store'
import { listPacks, type VoicePack } from '../audio/packs'
import { parseCloud } from '../audio/cloudPacks'
import { boardView, leaseAlive, sortEvents } from '../lib/queue'
import { businessDate } from '../lib/time'
import type { CallEvent, DisplayDevice, PendingPickup, PrimaryLease } from '../lib/types'

/** 今天的事件、待取餐、主要播報裝置、看板畫面 */
export function useToday() {
  const { svc, be, counter } = useApp()
  const [date, setDate] = useState(() => businessDate(be.db.now()))
  useEffect(() => { const i = setInterval(() => setDate(businessDate(be.db.now())), 5000); return () => clearInterval(i) }, [be])
  const evMap = useValue<Record<string, CallEvent>>(svc.paths.events(date), { limitToLast: 300 })
  const pickups = useValue<Record<string, PendingPickup>>(svc.paths.pickups(date))
  const primary = useValue<PrimaryLease>(svc.paths.primary)
  const devices = useValue<Record<string, DisplayDevice>>(svc.paths.devices)
  const events = useMemo(() => sortEvents(evMap), [evMap])
  const [tick, setTick] = useState(0)
  useEffect(() => { const i = setInterval(() => setTick((x) => x + 1), 2000); return () => clearInterval(i) }, [])
  const now = be.db.now()
  void tick
  const primaryAlive = leaseAlive(primary, now)
  const primaryDev = primary ? devices?.[primary.deviceId] ?? null : null
  const cycle = counter?.businessDate === date ? counter.cycle : 1
  const board = useMemo(() => boardView(events, pickups, cycle, primaryAlive), [events, pickups, cycle, primaryAlive])
  return { date, events, pickups, primary, primaryAlive, primaryDev, devices, cycle, board, loaded: evMap !== undefined }
}

/** 本機與雲端的語音包 */
export function usePacks() {
  const { svc } = useApp()
  const [local, setLocal] = useState<VoicePack[]>([])
  const [ver, setVer] = useState(0)
  useEffect(() => { void listPacks().then(setLocal) }, [ver])
  const cloudRaw = useValue<Record<string, unknown>>(svc.paths.packs)
  const cloud = useMemo(() => parseCloud(cloudRaw), [cloudRaw])
  const all = useMemo(() => {
    const m = new Map<string, VoicePack>()
    for (const p of cloud) m.set(p.id, p)
    for (const p of local) m.set(p.id, p)
    return [...m.values()]
  }, [local, cloud])
  return { local, cloud, all, reload: () => setVer((v) => v + 1) }
}

/** 公開看板（顧客查詢頁）：有變動才寫 */
export function usePublishBoard(enabled: boolean, current: number | null, waiting: number[]) {
  const { be, svc, settings, counter } = useApp()
  const last = useRef('')
  useEffect(() => {
    if (!enabled) return
    const v = { storeName: settings.storeName, current: current ?? null, waiting: waiting.slice(0, 30), open: counter?.open ?? true }
    const s = JSON.stringify(v)
    if (s === last.current) return
    const t = setTimeout(() => {
      last.current = s
      void be.db.set(svc.paths.publicBoard, { ...v, updatedAt: be.db.now() }).catch(() => { last.current = '' })
    }, 400)
    return () => clearTimeout(t)
  }, [enabled, current, waiting, settings.storeName, counter?.open, be, svc])
}

export function useWakeLock(on: boolean) {
  const [state, setState] = useState<'on' | 'off' | 'unsupported'>('off')
  useEffect(() => {
    if (!on) return
    const wl = (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock
    if (!wl) { setState('unsupported'); return }
    let lock: { release(): Promise<void> } | null = null
    const req = () => { wl.request('screen').then((l) => { lock = l; setState('on') }, () => setState('off')) }
    req()
    const vis = () => { if (document.visibilityState === 'visible') req() }
    document.addEventListener('visibilitychange', vis)
    return () => { document.removeEventListener('visibilitychange', vis); void lock?.release() }
  }, [on])
  return state
}

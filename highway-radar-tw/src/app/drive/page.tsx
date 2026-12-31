'use client'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { ArrowLeft, CircleStop, Construction, Crosshair, Flag, Loader2, LogOut, MapPin, Navigation, RefreshCw, Repeat2, Volume2, VolumeX } from 'lucide-react'
import RoadBadge from '@/components/RoadBadge'
import { loadPlan, savePlan } from '@/lib/store'
import type { PlanResult, RouteOut } from '@/lib/types'
import { arriveLabel, hm } from '@/lib/time'
import { decide, distLabel, distM, headingOf, maneuvers, next, OffRoute, progress, remainingRoads, roadAt, REPLAN_MS, type LL, type Phase } from '@/lib/drive'

const DriveMap = dynamic(() => import('@/components/DriveMap'), { ssr: false, loading: () => <div className="h-full w-full animate-pulse bg-black/5" /> })

type Plan = PlanResult & { originName: string; destName: string }

function speak(text: string, muted: boolean) {
  if (muted || typeof speechSynthesis === 'undefined') return
  try {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'zh-TW'
    speechSynthesis.cancel()
    speechSynthesis.speak(u)
  } catch {}
}

export default function DrivePage() {
  return (
    <Suspense fallback={<main className="page" />}>
      <Drive />
    </Suspense>
  )
}

function Drive() {
  const q = useSearchParams()
  const [plan, setPlan] = useState<Plan | null | undefined>(undefined)
  const [route, setRoute] = useState<RouteOut | null>(null)
  const [started, setStarted] = useState(false)
  const [pos, setPos] = useState<LL | null>(null)
  const [accuracy, setAccuracy] = useState<number | null>(null)
  const [phase, setPhase] = useState<Phase>('access')
  const [alongM, setAlongM] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'warn' | 'bad' } | null>(null)
  const [gpsErr, setGpsErr] = useState<string | null>(null)
  const [muted, setMuted] = useState(false)
  const [follow, setFollow] = useState(true)
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)

  // watchPosition 的回呼裡要讀到最新狀態
  const st = useRef({ plan: null as Plan | null, route: null as RouteOut | null, muted: false, busy: false, lastReplan: 0, lastFix: null as LL | null, heading: undefined as number | undefined, phase: 'access' as Phase })
  const off = useRef(new OffRoute())
  const spoken = useRef(new Set<string>())
  const watch = useRef<number | null>(null)
  const lock = useRef<{ release: () => Promise<void> } | null>(null)

  useEffect(() => {
    loadPlan().then((p) => {
      setPlan(p ?? null)
      if (!p) return
      const r = p.routes.find((x) => x.id === q.get('r')) ?? p.routes.find((x) => x.id === p.recommendId) ?? p.routes[0]
      setRoute(r)
      setUpdatedAt(p.generatedAt)
      Object.assign(st.current, { plan: p, route: r, lastReplan: Date.now() })
    })
  }, [q])
  useEffect(() => {
    st.current.muted = muted
  }, [muted])

  const mans = useMemo(() => (route ? maneuvers(route) : []), [route])
  const totalM = useMemo(() => (route ? progress(route.geometry, route.geometry[0]).totalM : 0), [route])

  const replan = useCallback(async (reason: 'timer' | 'off' | 'manual') => {
    const s = st.current
    if (!s.plan || !s.route || !s.lastFix || s.busy) return
    s.busy = true
    s.lastReplan = Date.now()
    setBusy(true)
    try {
      const onFreeway = s.phase === 'freeway'
      const r = await fetch('/api/route', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ origin: { lat: s.lastFix[1], lon: s.lastFix[0] }, dest: s.plan.dest, departAt: Date.now(), hov: s.plan.hov, heading: onFreeway ? s.heading : undefined }),
      })
      const j = await r.json()
      if (!r.ok) {
        if (j.code === 'same-place') {
          setNotice({ text: '已接近目的地，請依路標前往', tone: 'info' })
          return
        }
        throw new Error(j.error ?? '重新規劃失敗')
      }
      const np = j as PlanResult
      const prog = progress(s.route.geometry, s.lastFix)
      const keep = remainingRoads(s.route, roadAt(s.route, prog.alongM, prog.totalM))
      const d = decide(np.routes, np.recommendId, keep, reason === 'off')
      const full: Plan = { ...np, originName: '目前位置', destName: s.plan.destName }
      s.plan = full
      s.route = d.route
      off.current.reset()
      spoken.current.clear()
      setPlan(full)
      setRoute(d.route)
      setUpdatedAt(np.generatedAt)
      void savePlan(full)
      if (reason === 'off') {
        setNotice({ text: `已偏離路線，重新規劃：${d.route.label}`, tone: 'warn' })
        speak(`已重新規劃路線，改走${d.route.label.replace(/→/g, '轉')}`, s.muted)
      } else if (d.switched) {
        const t = d.savingMin >= 1 ? `路況改變：建議改走 ${d.route.label}，預估省 ${Math.round(d.savingMin)} 分鐘` : `路線已更新：${d.route.label}`
        setNotice({ text: t, tone: 'warn' })
        speak(t.replace(/→/g, '轉'), s.muted)
      } else setNotice({ text: `已依 ${hm(np.generatedAt)} 路況${np.controls?.ok ? '與交通管制' : ''}更新，維持原路線`, tone: 'info' })
    } catch (e) {
      setNotice({ text: `${(e as Error).message === 'Failed to fetch' ? '網路中斷' : (e as Error).message}，暫時沿用原路線`, tone: 'bad' })
    } finally {
      s.busy = false
      setBusy(false)
    }
  }, [])

  const onFix = useCallback(
    (g: GeolocationPosition) => {
      const s = st.current
      const p: LL = [g.coords.longitude, g.coords.latitude]
      setPos(p)
      setAccuracy(g.coords.accuracy)
      setGpsErr(null)
      // 行進方向：GPS 有給且在移動就用 GPS，否則用兩次定位的連線
      if (g.coords.heading !== null && Number.isFinite(g.coords.heading) && (g.coords.speed ?? 0) > 1.5) s.heading = g.coords.heading!
      else if (s.lastFix && distM(s.lastFix, p) > 25) s.heading = headingOf(s.lastFix, p)
      if (!s.lastFix || distM(s.lastFix, p) > 25) s.lastFix = p
      const r = s.route
      if (!r || !s.plan) return
      const prog = progress(r.geometry, p)
      const isOff = off.current.update(prog.offM, g.coords.accuracy)
      const nearDest = distM(p, [s.plan.dest.lon, s.plan.dest.lat]) < 300
      const ph: Phase = nearDest ? 'arrived' : off.current.onRoute && prog.alongM >= prog.totalM - 150 ? 'egress' : off.current.onRoute ? 'freeway' : 'access'
      s.phase = ph
      setPhase(ph)
      setAlongM(prog.alongM)
      if (ph === 'arrived' || ph === 'egress') {
        const k = `phase-${ph}`
        if (!spoken.current.has(k)) {
          spoken.current.add(k)
          speak(ph === 'arrived' ? '已抵達目的地附近' : '已下國道，請依路標前往目的地', s.muted)
        }
        return
      }
      if (ph === 'access') {
        if (!spoken.current.has('entry')) {
          spoken.current.add('entry')
          speak(`請前往${r.entry.name ?? '國道入口'}上國道`, s.muted)
        }
      } else {
        const m = next(maneuvers(r), prog.alongM)
        if (m) {
          const left = m.atM - prog.alongM
          for (const th of [2000, 500]) {
            const k = `${m.id}@${th}`
            if (left <= th && left > (th === 2000 ? 500 : 0) && !spoken.current.has(k)) {
              spoken.current.add(k)
              speak(`${distLabel(left)}後，${m.title}`, s.muted)
            }
          }
        }
      }
      if (isOff) void replan('off')
      else if (Date.now() - s.lastReplan > REPLAN_MS) void replan('timer')
    },
    [replan],
  )

  const start = async () => {
    if (!('geolocation' in navigator)) return setGpsErr('這個瀏覽器不支援定位，無法即時導航')
    setStarted(true)
    speak('開始即時導航', muted)
    watch.current = navigator.geolocation.watchPosition(onFix, (e) => setGpsErr(e.code === 1 ? '你沒有允許定位：請在瀏覽器設定允許「位置」後再開始導航' : '暫時抓不到 GPS 訊號，請移到開闊處'), { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 })
    try {
      lock.current = (await (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen')) ?? null
    } catch {}
  }
  const stop = () => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
    watch.current = null
    void lock.current?.release().catch(() => {})
    lock.current = null
    setStarted(false)
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
  }
  useEffect(() => () => stop(), []) // eslint-disable-line react-hooks/exhaustive-deps
  // 回到畫面時：重新取得螢幕常亮，超過 1 分鐘沒更新就立刻重新規劃
  useEffect(() => {
    const v = async () => {
      if (document.visibilityState !== 'visible' || watch.current === null) return
      try {
        lock.current = (await (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen')) ?? null
      } catch {}
      if (Date.now() - st.current.lastReplan > 60_000) void replan('timer')
    }
    document.addEventListener('visibilitychange', v)
    return () => document.removeEventListener('visibilitychange', v)
  }, [replan])

  if (plan === undefined) return <main className="page" />
  if (!plan || !route)
    return (
      <main className="page">
        <h1 className="text-2xl font-black">即時導航</h1>
        <p className="card mt-4 p-4">
          還沒有路線。請先到
          <Link href="/" className="font-bold text-hwgreen underline">
            首頁
          </Link>
          分析路線，再按「開始即時導航」。
        </p>
      </main>
    )

  const m = phase === 'freeway' ? next(mans, alongM) : undefined
  const tone = { info: 'bg-navy text-white', warn: 'bg-warn text-[#3d2f00]', bad: 'bg-bad text-white' }

  return (
    <main className="fixed inset-0 z-30 flex flex-col bg-[var(--bg)]" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {/* 下一個動作 */}
      <section className="bg-navy px-4 pb-3 text-white" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }} aria-live="polite" aria-label="下一個動作">
        <div className="flex items-center justify-between gap-2">
          <Link href="/routes" className="flex items-center gap-1 text-sm font-bold text-white/80" onClick={stop}>
            <ArrowLeft size={18} aria-hidden /> 路線
          </Link>
          <span className="text-sm text-white/80">{updatedAt ? `路況 ${hm(updatedAt)}` : ''}{busy ? '・更新中…' : ''}</span>
        </div>
        {!started ? (
          <p className="mt-2 text-xl font-black">準備出發：{plan.originName} → {plan.destName}</p>
        ) : phase === 'access' ? (
          <div className="mt-2 flex items-center gap-3">
            <MapPin size={36} className="shrink-0" aria-hidden />
            <div>
              <p className="text-sm text-white/80">前往國道入口（一般道路請依路標）</p>
              <p className="text-2xl font-black">從 {route.entry.name ?? '附近入口'} 上國道</p>
            </div>
          </div>
        ) : phase === 'freeway' && m ? (
          <div className="mt-2 flex items-center gap-3">
            {m.kind === 'transfer' ? <Repeat2 size={40} className="shrink-0" aria-hidden /> : <LogOut size={40} className="shrink-0" aria-hidden />}
            <div className="min-w-0">
              <p className="text-3xl font-black">{distLabel(m.atM - alongM)}</p>
              <p className="text-xl font-bold">{m.title}</p>
            </div>
          </div>
        ) : (
          <div className="mt-2 flex items-center gap-3">
            <Flag size={36} className="shrink-0" aria-hidden />
            <p className="text-2xl font-black">{phase === 'arrived' ? '已抵達目的地附近' : '已下國道，請依路標前往目的地'}</p>
          </div>
        )}
      </section>

      {notice && (
        <p className={`px-4 py-2 text-[15px] font-bold ${tone[notice.tone]}`} role="status">
          {notice.text}
        </p>
      )}
      {gpsErr && (
        <p className="bg-bad px-4 py-2 font-bold text-white" role="alert">
          {gpsErr}
        </p>
      )}

      <div className="relative min-h-0 flex-1">
        <DriveMap route={route} pos={pos} follow={follow} />
        <button type="button" className={`chip absolute left-3 top-3 shadow ${follow ? '' : 'opacity-80'}`} aria-pressed={follow} onClick={() => setFollow(!follow)}>
          <Crosshair size={18} aria-hidden /> {follow ? '跟隨中' : '跟隨位置'}
        </button>
      </div>

      {/* 行程資訊與控制 */}
      <section className="border-t border-[var(--line)] bg-[var(--card)] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            {route.roads.map((r, i) => (
              <RoadBadge key={i} road={r} size="sm" />
            ))}
          </div>
          <div className="text-right">
            <p className="text-xl font-black">{arriveLabel(plan.departAt, route.arriveAt)} 到</p>
            <p className="text-sm sub">國道剩 {distLabel(Math.max(0, (phase === 'access' ? totalM : totalM - alongM)))}</p>
          </div>
        </div>
        {(plan.controls?.avoided.length ?? 0) > 0 && (
          <p className="mt-1 flex items-start gap-1 text-sm">
            <Construction size={15} className="mt-0.5 shrink-0" aria-hidden /> 已避開：{plan.controls!.avoided.join('；')}
          </p>
        )}
        {route.alerts?.map((a) => (
          <p key={a} className="mt-1 flex items-start gap-1 text-sm sub">
            <Construction size={15} className="mt-0.5 shrink-0" aria-hidden /> {a}
          </p>
        ))}
        {!started ? (
          <>
            <button type="button" className="btn btn-primary mt-3 w-full text-lg" onClick={start}>
              <Navigation aria-hidden /> 開始導航
            </button>
            <p className="mt-2 text-[13px] sub">
              開始後會用 GPS 追蹤位置：每 3 分鐘依最新路況、封閉與高乘載管制重新規劃，偏離路線時立即改道並語音提醒。只導航國道與快速公路（何時轉換、在哪下交流道），一般道路轉彎請依路標。導航時請保持畫面開啟；請勿在行駛中操作手機。
            </p>
          </>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-2">
            <button type="button" className="btn btn-ghost !px-2 text-[15px]" onClick={() => void replan('manual')} disabled={busy}>
              {busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <RefreshCw size={18} aria-hidden />} 重新規劃
            </button>
            <button type="button" className="btn btn-ghost !px-2 text-[15px]" aria-pressed={muted} onClick={() => setMuted(!muted)}>
              {muted ? <VolumeX size={18} aria-hidden /> : <Volume2 size={18} aria-hidden />} {muted ? '已靜音' : '語音'}
            </button>
            <button type="button" className="btn btn-ghost !px-2 text-[15px] text-bad" onClick={stop}>
              <CircleStop size={18} aria-hidden /> 結束
            </button>
          </div>
        )}
        {started && accuracy !== null && accuracy > 100 && <p className="mt-1 text-[13px] sub">GPS 精度約 {Math.round(accuracy)} 公尺，位置可能不準</p>}
      </section>
    </main>
  )
}

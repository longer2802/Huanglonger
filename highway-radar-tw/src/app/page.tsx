'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpDown, History, Loader2, Map as MapIcon, Navigation, Star } from 'lucide-react'
import PlaceInput from '@/components/PlaceInput'
import { LivePill, useLiveStatus } from '@/components/LiveBadge'
import { DEMOS } from '@/lib/demos'
import { addHistory, getKV, listHistory, savePlan, setKV, type HistoryItem, type NamedPlace } from '@/lib/store'
import { fromTaipeiInput, taipeiLocalInput } from '@/lib/time'

type When = 'now' | 'later' | 'tomorrow' | 'custom'

function departAt(when: When, custom: string) {
  const now = Date.now()
  if (when === 'now') return now
  if (when === 'later') return Math.ceil((now + 2 * 3600_000) / 1800_000) * 1800_000
  if (when === 'tomorrow') return fromTaipeiInput(taipeiLocalInput(now + 86400_000).slice(0, 10) + 'T08:00')
  return fromTaipeiInput(custom)
}

export default function Home() {
  const router = useRouter()
  const live = useLiveStatus()
  const [origin, setOrigin] = useState<NamedPlace | null>(null)
  const [dest, setDest] = useState<NamedPlace | null>(null)
  const [when, setWhen] = useState<When>('now')
  const [custom, setCustom] = useState(() => taipeiLocalInput(Date.now() + 3600_000))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [firstVisit, setFirstVisit] = useState(false)

  useEffect(() => {
    listHistory().then(setHistory).catch(() => {})
    getKV<boolean>('visited').then((v) => {
      setFirstVisit(!v)
      void setKV('visited', true)
      // 從收藏或分享連結帶入起終點
      const q = new URLSearchParams(location.search)
      const o = q.get('o')?.split(',').map(Number)
      const d = q.get('d')?.split(',').map(Number)
      if (o?.length === 2 && d?.length === 2 && o.every(Number.isFinite) && d.every(Number.isFinite)) {
        setOrigin({ name: q.get('on') ?? '起點', lat: o[0], lon: o[1] })
        setDest({ name: q.get('dn') ?? '終點', lat: d[0], lon: d[1] })
      }
    })
  }, [])

  const analyze = async (o = origin, d = dest) => {
    setErr(null)
    if (!o || !d) return setErr('請先選擇出發地與目的地（輸入後從清單點選）')
    const t = departAt(when, custom)
    if (!Number.isFinite(t)) return setErr('出發時間格式不正確')
    setBusy(true)
    try {
      const r = await fetch('/api/route', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin: { lat: o.lat, lon: o.lon }, dest: { lat: d.lat, lon: d.lon }, departAt: t }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error ?? '分析失敗')
      await savePlan({ ...j, originName: o.name, destName: d.name })
      await addHistory(o, d)
      router.push('/routes')
    } catch (e) {
      setErr((e as Error).message === 'Failed to fetch' ? '網路連線中斷，請確認網路後再試' : (e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page">
      <header className="flex items-start justify-between gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192" alt="" width={48} height={48} className="mt-0.5 h-12 w-12 shrink-0 rounded-xl shadow-sm" />
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-black leading-tight text-navy dark:text-white">
            國道先知 <span className="text-base font-bold sub">Highway Radar</span>
          </h1>
          <p className="text-[15px] sub">幾點出發？走哪一條？哪裡換國道？</p>
        </div>
        {live && <LivePill live={live} />}
      </header>
      {live && live.state !== 'live' && (
        <p className="mt-2 rounded-xl bg-black/5 px-3 py-2 text-sm dark:bg-white/5" role="status">
          {live.message}
        </p>
      )}

      <form
        className="card mt-4 space-y-3 p-4"
        onSubmit={(e) => {
          e.preventDefault()
          void analyze()
        }}
      >
        <PlaceInput label="出發地" value={origin} onChange={setOrigin} allowGps />
        <div className="flex justify-center">
          <button
            type="button"
            className="chip"
            onClick={() => {
              setOrigin(dest)
              setDest(origin)
            }}
          >
            <ArrowUpDown size={18} aria-hidden /> 交換起終點
          </button>
        </div>
        <PlaceInput label="目的地" value={dest} onChange={setDest} />

        <fieldset>
          <legend className="mb-1 text-sm font-bold sub">出發時間</legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['now', '現在出發'],
                ['later', '今天稍晚'],
                ['tomorrow', '明天早上'],
                ['custom', '自訂時間'],
              ] as [When, string][]
            ).map(([k, l]) => (
              <button key={k} type="button" className="chip" aria-pressed={when === k} onClick={() => setWhen(k)}>
                {l}
              </button>
            ))}
          </div>
          {when === 'custom' && <input type="datetime-local" className="field mt-2" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="自訂出發時間（台北時間）" />}
          {when !== 'now' && <p className="mt-1 text-sm sub">第一版沒有歷史同期車流，出發時間越晚，預估越接近速限估算。</p>}
        </fieldset>

        {err && (
          <p className="rounded-xl bg-bad/10 px-3 py-2 font-semibold text-bad" role="alert">
            {err}
          </p>
        )}
        <button className="btn btn-primary w-full text-lg" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Navigation aria-hidden />}
          {busy ? '分析中…' : '立即分析最佳路線'}
        </button>
      </form>

      <section className="mt-5" aria-labelledby="quick">
        <h2 id="quick" className="mb-2 text-lg font-black">
          快速功能
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <Link href="/map" className="card flex items-center gap-2 p-4 font-bold">
            <MapIcon className="text-hwgreen" aria-hidden /> 全台即時路況
          </Link>
          <Link href="/saved" className="card flex items-center gap-2 p-4 font-bold">
            <Star className="text-hwgreen" aria-hidden /> 我的常用路線
          </Link>
        </div>
      </section>

      <section className="mt-5" aria-labelledby="demo">
        <h2 id="demo" className="mb-1 text-lg font-black">
          {firstVisit ? '先試試示範行程' : '示範行程'}
        </h2>
        <p className="mb-2 text-sm sub">只預填起終點，路況會重新分析。</p>
        <div className="flex flex-wrap gap-2">
          {DEMOS.map((d) => (
            <button
              key={d.title}
              type="button"
              className="chip"
              onClick={() => {
                setOrigin(d.origin)
                setDest(d.dest)
              }}
            >
              {d.title}
            </button>
          ))}
        </div>
      </section>

      {history.length > 0 && (
        <section className="mt-5" aria-labelledby="recent">
          <h2 id="recent" className="mb-2 flex items-center gap-1 text-lg font-black">
            <History size={20} aria-hidden /> 最近查詢
          </h2>
          <ul className="space-y-2">
            {history.slice(0, 4).map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  className="card flex w-full items-center justify-between p-3 text-left"
                  onClick={() => {
                    setOrigin(h.origin)
                    setDest(h.dest)
                  }}
                >
                  <span className="font-bold">
                    {h.origin.name} → {h.dest.name}
                  </span>
                  <span className="text-sm sub">帶入</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}

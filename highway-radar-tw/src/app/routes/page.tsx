'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { Cctv, ChevronDown, Copy, ExternalLink, Gauge, Info, Navigation, Repeat2, Share2, ShieldAlert, Star, TriangleAlert } from 'lucide-react'
import RoadBadge from '@/components/RoadBadge'
import { LivePill } from '@/components/LiveBadge'
import { loadPlan, saveTrip } from '@/lib/store'
import type { PlanResult, RouteOut } from '@/lib/types'
import { arriveLabel, dur, hm, mdhm } from '@/lib/time'
import CameraViewer from '@/components/CameraViewer'
import { camerasAlong, DIR_LABEL, type Camera } from '@/lib/cctv'

const RouteMap = dynamic(() => import('@/components/RouteMap'), { ssr: false, loading: () => <div className="h-64 animate-pulse rounded-2xl bg-black/5" /> })

type Plan = PlanResult & { originName: string; destName: string }
type Sort = 'fast' | 'jam' | 'transfer' | 'short'
const SORTS: [Sort, string][] = [
  ['fast', '最快抵達'],
  ['jam', '最少塞車'],
  ['transfer', '最少轉換'],
  ['short', '最短距離'],
]
const CONF = { high: { t: '高', c: 'text-ok' }, medium: { t: '中', c: 'text-[#8a6a00] dark:text-warn' }, low: { t: '低', c: 'text-jam' } }
const SRC: Record<string, string> = { live: '即時', recent: '近期推估', limit: '速限估算', closed: '封閉' }

export default function RoutesPage() {
  const [plan, setPlan] = useState<Plan | null | undefined>(undefined)
  const [sort, setSort] = useState<Sort>('fast')
  const [sel, setSel] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [openedAt] = useState(() => Date.now())
  // 沿途監視器：第一次展開路段時才下載清單
  const [cams, setCams] = useState<Camera[] | null>(null)
  const [camErr, setCamErr] = useState<string | null>(null)
  const [cam, setCam] = useState<Camera | null>(null)
  useEffect(() => {
    if (!open || cams) return
    let alive = true
    fetch('/api/cctv')
      .then((r) => r.json())
      .then((j: { cameras?: Camera[]; error?: string }) => {
        if (!alive) return
        setCams(j.cameras ?? [])
        if (j.error) setCamErr(j.error)
      })
      .catch(() => alive && (setCams([]), setCamErr('監視器清單暫時無法取得')))
    return () => {
      alive = false
    }
  }, [open, cams])

  useEffect(() => {
    loadPlan().then((p) => {
      setPlan(p ?? null)
      if (p) setSel(p.recommendId)
    })
  }, [])

  const sorted = useMemo(() => {
    if (!plan) return []
    const r = [...plan.routes]
    const by: Record<Sort, (a: RouteOut, b: RouteOut) => number> = {
      fast: (a, b) => a.arriveAt - b.arriveAt,
      jam: (a, b) => a.congestedKm - b.congestedKm || a.arriveAt - b.arriveAt,
      transfer: (a, b) => a.transfers.length - b.transfers.length || a.arriveAt - b.arriveAt,
      short: (a, b) => a.lengthKm - b.lengthKm,
    }
    return r.sort(by[sort])
  }, [plan, sort])

  if (plan === undefined) return <main className="page" />
  if (!plan)
    return (
      <main className="page">
        <h1 className="text-2xl font-black">路線分析</h1>
        <p className="card mt-4 p-4">
          還沒有分析紀錄。請到
          <Link href="/" className="font-bold text-hwgreen underline">
            首頁
          </Link>
          輸入出發地與目的地。
        </p>
      </main>
    )

  const rec = plan.routes.find((r) => r.id === plan.recommendId)!
  const ageMin = (openedAt - plan.generatedAt) / 60000
  const say = (t: string) => {
    setToast(t)
    setTimeout(() => setToast(null), 2500)
  }
  const text = (r: RouteOut) =>
    `國道先知建議：${plan.originName} → ${plan.destName}\n${r.label}（${r.lengthKm.toFixed(0)} 公里，約 ${dur(r.totalMin)}）\n${r.transfers.length ? '轉換：' + r.transfers.map((t) => t.at).join('、') + '\n' : ''}Google 地圖：${r.nav.google}`

  return (
    <main className="page">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black">
            {plan.originName} → {plan.destName}
          </h1>
          <p className="text-sm sub">
            {mdhm(plan.departAt)} 出發・分析於 {hm(plan.generatedAt)}
          </p>
        </div>
        <LivePill live={plan.live} />
      </header>
      {ageMin > 10 && (
        <p className="mt-2 flex items-center gap-2 rounded-xl bg-warn/20 px-3 py-2 text-sm font-semibold" role="status">
          <TriangleAlert size={18} aria-hidden /> 這是 {Math.round(ageMin)} 分鐘前的分析，路況可能已改變。
          <Link href={`/?o=${plan.origin.lat},${plan.origin.lon}&d=${plan.dest.lat},${plan.dest.lon}&on=${encodeURIComponent(plan.originName)}&dn=${encodeURIComponent(plan.destName)}`} className="underline">
            重新分析
          </Link>
        </p>
      )}

      {/* 推薦卡片 */}
      <section className="card mt-3 overflow-hidden" aria-labelledby="rec">
        <div className="bg-navy px-4 py-3 text-white">
          <p id="rec" className="text-sm font-bold text-white/80">
            最佳建議路線
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {rec.roads.map((r, i) => (
              <span key={i} className="flex items-center gap-1.5">
                {i > 0 && <span aria-hidden>→</span>}
                <RoadBadge road={r} />
              </span>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 p-4 text-center">
          <div>
            <p className="text-sm sub">預估總車程</p>
            <p className="text-2xl font-black">{dur(rec.totalMin)}</p>
          </div>
          <div>
            <p className="text-sm sub">預計抵達</p>
            <p className="text-2xl font-black">{arriveLabel(plan.departAt, rec.arriveAt)}</p>
          </div>
          <div>
            <p className="text-sm sub">行駛距離</p>
            <p className="text-2xl font-black">{rec.lengthKm.toFixed(0)} 公里</p>
          </div>
        </div>
        <div className="space-y-1.5 border-t border-[var(--line)] px-4 py-3 text-[15px]">
          <p>
            <b>推薦理由：</b>
            {plan.reason}
          </p>
          {rec.transfers.length > 0 && (
            <p>
              <b>建議轉換：</b>
              {rec.transfers.map((t) => `${t.at}（${t.from.replace('國道', '國')}→${t.to.replace('國道', '國')}）`).join('、')}
            </p>
          )}
          <p>
            <b>上國道：</b>
            {rec.entry.name ?? '附近入口'}・<b>下國道：</b>
            {rec.exit.name ?? '附近出口'}
          </p>
          <div>
            <p className="flex items-center gap-1">
              <ShieldAlert size={17} aria-hidden />
              <b>預測可信度：</b>
              <span className={`font-black ${CONF[rec.confidence.level].c}`}>{CONF[rec.confidence.level].t}</span>
            </p>
            <p className="mt-0.5 text-sm sub">{rec.confidence.reasons.join('；')}</p>
          </div>
        </div>
        <NavButtons r={rec} onCopy={() => navigator.clipboard?.writeText(text(rec)).then(() => say('已複製路線'))} onShare={() => (navigator.share ? navigator.share({ title: '國道先知路線', text: text(rec) }).catch(() => {}) : navigator.clipboard?.writeText(text(rec)).then(() => say('已複製路線')))} onSave={() => saveTrip({ id: `${plan.originName}→${plan.destName}`, title: `${plan.originName} → ${plan.destName}`, origin: { name: plan.originName, ...plan.origin }, dest: { name: plan.destName, ...plan.dest }, createdAt: Date.now() }).then(() => say('已儲存到我的收藏'))} />
      </section>

      <div className="mt-3">
        <RouteMap routes={plan.routes} selected={sel ?? rec.id} origin={plan.origin} dest={plan.dest} />
      </div>

      <section className="mt-4" aria-labelledby="all">
        <h2 id="all" className="text-lg font-black">
          所有候選路線（{plan.routes.length}）
        </h2>
        <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="排序方式">
          {SORTS.map(([k, l]) => (
            <button key={k} type="button" className="chip" aria-pressed={sort === k} onClick={() => setSort(k)}>
              {l}
            </button>
          ))}
        </div>
        <ul className="mt-2 space-y-2">
          {sorted.map((r) => (
            <li key={r.id} className={`card ${sel === r.id ? 'ring-2 ring-hwgreen' : ''}`}>
              <button type="button" className="flex w-full items-start gap-3 p-3 text-left" onClick={() => setSel(r.id)} aria-pressed={sel === r.id}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    {r.roads.map((x, i) => (
                      <RoadBadge key={i} road={x} size="sm" />
                    ))}
                    {r.id === plan.recommendId && <span className="ml-1 rounded bg-hwgreen/15 px-1.5 text-sm font-bold text-hwgreen">推薦</span>}
                  </div>
                  <p className="mt-1 text-sm sub">
                    {r.strategy}・{r.lengthKm.toFixed(0)} 公里{r.extraKm > 1 ? `（多 ${r.extraKm.toFixed(0)} 公里）` : ''}・轉換 {r.transfers.length} 次・壅塞 {r.congestedKm.toFixed(1)} 公里
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-black">{dur(r.totalMin)}</p>
                  <p className="text-sm sub">{arriveLabel(plan.departAt, r.arriveAt)} 到</p>
                </div>
              </button>
              <button type="button" className="flex w-full items-center justify-center gap-1 border-t border-[var(--line)] py-2 text-sm font-bold sub" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                {open === r.id ? '收起路段' : '查看每段路況'}
                <ChevronDown size={18} className={open === r.id ? 'rotate-180' : ''} aria-hidden />
              </button>
              {open === r.id && <Segments r={r} cams={cams} camErr={camErr} onCam={setCam} />}
            </li>
          ))}
        </ul>
      </section>

      <section className="card mt-4 p-4 text-sm" aria-labelledby="notes">
        <h2 id="notes" className="flex items-center gap-1 font-black">
          <Info size={17} aria-hidden /> 資料與限制
        </h2>
        <ul className="mt-1 list-disc space-y-1 pl-5 sub">
          <li>{plan.live.message}</li>
          {plan.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
          <li>外部導航（Google 地圖、Apple 地圖）會自行重新規劃，路線可能與本 App 推薦不同。Apple 地圖不支援途經點，只能帶入起終點。</li>
        </ul>
      </section>
      {cam && cams && (
        <div className="fixed inset-0 z-50 bg-black/40" onClick={(e) => e.target === e.currentTarget && setCam(null)}>
          <div className="absolute inset-x-0 bottom-0 mx-auto h-full max-w-xl">
            <CameraViewer cam={cam} all={cams} onPick={setCam} onClose={() => setCam(null)} />
          </div>
        </div>
      )}
      {toast && (
        <p className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-sm rounded-xl bg-navy px-4 py-3 text-center font-bold text-white shadow-lg" role="status">
          {toast}
        </p>
      )}
    </main>
  )
}

function NavButtons({ r, onCopy, onShare, onSave }: { r: RouteOut; onCopy: () => void; onShare: () => void; onSave: () => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 border-t border-[var(--line)] p-3">
      <a href={r.nav.google} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
        <Navigation size={20} aria-hidden /> Google 導航
      </a>
      <a href={r.nav.apple} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
        <ExternalLink size={20} aria-hidden /> Apple 地圖
      </a>
      <div className="col-span-2 grid grid-cols-3 gap-2">
        <button type="button" className="btn btn-ghost !px-2 text-[15px]" onClick={onCopy}>
          <Copy size={18} aria-hidden /> 複製
        </button>
        <button type="button" className="btn btn-ghost !px-2 text-[15px]" onClick={onShare}>
          <Share2 size={18} aria-hidden /> 分享
        </button>
        <button type="button" className="btn btn-ghost !px-2 text-[15px]" onClick={onSave}>
          <Star size={18} aria-hidden /> 儲存
        </button>
      </div>
      <p className="col-span-2 text-center text-[13px] sub">Google 地圖會帶入 {r.nav.waypoints} 個途經點，引導走這條路線</p>
    </div>
  )
}

function Segments({ r, cams, camErr, onCam }: { r: RouteOut; cams: Camera[] | null; camErr: string | null; onCam: (c: Camera) => void }) {
  return (
    <ol className="space-y-0 border-t border-[var(--line)] px-3 py-2 text-[15px]">
      <li className="flex items-center gap-2 py-1.5 sub">
        <Repeat2 size={17} aria-hidden /> 一般道路到 {r.entry.name ?? '國道入口'}：約 {dur(r.accessMin)}
        {r.accessSource !== 'osrm' && '（粗估）'}
      </li>
      {r.segments
        .filter((s) => !s.isRamp)
        .map((s, i) => {
          // 只有在有即時資料、且比順暢時多花 30% 以上時才標示壅塞
          const slow = s.source !== 'limit' && s.min > s.freeMin * 1.3
          return (
            <li key={i} className="flex items-start gap-2 border-t border-[var(--line)] py-2">
              <RoadBadge road={s.road} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {s.from ?? '—'} → {s.to ?? '—'}
                </p>
                <p className="text-sm sub">
                  {hm(s.enterAt)} 進入・{s.km.toFixed(1)} 公里・約 {dur(s.min)}
                  {s.min - s.freeMin >= 1 ? `（比順暢多 ${Math.round(s.min - s.freeMin)} 分）` : ''}
                </p>
                <p className="flex items-center gap-1 text-sm">
                  <Gauge size={15} aria-hidden />
                  平均 {Math.round(s.avgKmh)} km/h・<span className={s.source === 'live' ? 'font-bold text-ok' : 'sub'}>{SRC[s.source]}</span>
                  {slow && <span className="font-bold text-jam">・有壅塞</span>}
                </p>
                <SegmentCams s={s} cams={cams} camErr={camErr} onCam={onCam} />
              </div>
            </li>
          )
        })}
      <li className="flex items-center gap-2 border-t border-[var(--line)] py-1.5 sub">
        <Repeat2 size={17} aria-hidden /> {r.exit.name ?? '國道出口'} 到目的地：約 {dur(r.egressMin)}
        {r.accessSource !== 'osrm' && '（粗估）'}
      </li>
    </ol>
  )
}

/** 這一段沿途的監視器（依行進順序），點一下看即時影像 */
function SegmentCams({ s, cams, camErr, onCam }: { s: RouteOut['segments'][number]; cams: Camera[] | null; camErr: string | null; onCam: (c: Camera) => void }) {
  const [show, setShow] = useState(false)
  const list = useMemo(() => (cams ? camerasAlong(cams, s.line, s.road) : []), [cams, s.line, s.road])
  if (!s.line) return <p className="mt-1 text-[13px] sub">重新分析路線後，可以查看這段的沿途監視器。</p>
  if (!cams) return <p className="mt-1 text-[13px] sub">載入沿途監視器…</p>
  if (!list.length) {
    if (s.road.startsWith('國道')) return <p className="mt-1 text-[13px] sub">{camErr ?? '這段沒有監視器'}</p>
    // 快速公路（台61、台86 等）的監視器不在國道資料內，誠實說明；一般道路不顯示
    return /^台\d/.test(s.road) ? <p className="mt-1 text-[13px] sub">快速公路的監視器尚未提供，目前只有國道監視器影像</p> : null
  }
  return (
    <div className="mt-1.5">
      <button type="button" className="flex items-center gap-1 rounded-full bg-[#7C3AED]/10 px-3 py-1.5 text-sm font-bold text-[#6D28D9] dark:text-[#C4B5FD]" aria-expanded={show} onClick={() => setShow(!show)}>
        <Cctv size={16} aria-hidden /> 沿途監視器 {list.length} 支
        <ChevronDown size={16} className={show ? 'rotate-180' : ''} aria-hidden />
      </button>
      {show && (
        <ul className="-mx-1 mt-1.5 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {list.map(({ c }) => (
            <li key={c.id} className="shrink-0">
              <button type="button" className="card flex flex-col items-start px-3 py-2 text-left" onClick={() => onCam(c)} aria-label={`${c.road} ${DIR_LABEL[c.dir] ?? c.dir} ${c.mile} 即時影像`}>
                <span className="flex items-center gap-1 text-sm font-black">
                  <Cctv size={15} className="text-[#7C3AED]" aria-hidden />
                  {c.mile}
                </span>
                <span className="text-xs sub">
                  {DIR_LABEL[c.dir] ?? c.dir}
                  {c.road !== s.road ? `・${c.road.replace(s.road, '')}` : ''}
                </span>
                {c.section && <span className="max-w-[11rem] truncate text-xs sub">{c.section}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

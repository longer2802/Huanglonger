import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Crosshair, Flag as FlagIcon, Home, Layers, X } from 'lucide-react'
import Globe, { type GlobeHandle } from '../components/Globe'
import FlagImage from '../components/FlagImage'
import { useData } from '../hooks/useData'
import { useApp } from '../store/app'
import { locateOnce } from '../services/location'
import { computeStats } from '../stats/passport'
import { geoErrorText } from '../components/geoText'

export default function MapPage() {
  const { visits, flagMap, assets, loaded } = useData()
  const me = useApp((s) => s.position)
  const locating = useApp((s) => s.locating)
  const [proj, setProj] = useState<'globe' | 'mercator'>(() => (localStorage.getItem('tf:proj') as 'globe' | 'mercator') || 'globe')
  const [picked, setPicked] = useState<string[]>([])
  const [failed, setFailed] = useState(false)
  const h = useRef<GlobeHandle | null>(null)
  const nav = useNavigate()
  const stats = useMemo(() => computeStats(visits), [visits])

  const locate = async () => {
    const ok = await locateOnce()
    const p = useApp.getState().position
    if (ok && p) h.current?.flyTo(p.lat, p.lon, 13)
    else {
      const e = useApp.getState().geoError
      useApp.getState().notify(geoErrorText(e), 'error')
    }
  }
  const toggle = () => {
    const p = proj === 'globe' ? 'mercator' : 'globe'
    setProj(p)
    localStorage.setItem('tf:proj', p)
  }
  const pickedVisits = visits.filter((v) => picked.includes(v.id))

  return (
    <div className="fixed inset-0 overflow-hidden bg-ocean">
      {!failed ? (
        <Globe visits={visits} flags={flagMap} assets={assets} me={me} projection={proj} onSelect={setPicked} onReady={(x) => (h.current = x)} onFail={() => setFailed(true)} />
      ) : (
        <FallbackList />
      )}

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-ocean/85 to-transparent px-4 pb-10 text-white" style={{ paddingTop: 'calc(var(--safe-t) + 14px)' }}>
        <div className="mx-auto flex max-w-xl items-start justify-between">
          <div>
            <h1 className="text-[22px] font-black tracking-tight">
              TravelFlag <span className="text-gold">旅旗</span>
            </h1>
            <p className="text-[12px] text-white/75">走遍世界，留下屬於自己的旗幟。</p>
          </div>
          <dl className="pointer-events-auto flex gap-3 rounded-2xl bg-white/10 px-3 py-2 text-center backdrop-blur" aria-label="旅行統計">
            {[
              ['插旗', stats.total],
              ['國家', stats.countries.length],
              ['城市', stats.cities.length],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[10px] text-white/70">{k}</dt>
                <dd className="text-[17px] leading-tight font-extrabold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      {!failed && (
        <div className="absolute right-3 z-10 flex flex-col gap-2" style={{ bottom: 'calc(var(--nav-h) + 40px)' }}>
          <RoundBtn label="回到地球全景" onClick={() => h.current?.flyHome()}>
            <Home size={20} />
          </RoundBtn>
          <RoundBtn label={proj === 'globe' ? '切換成 2D 平面地圖' : '切換成 3D 地球'} onClick={toggle}>
            <span className="text-[11px] font-extrabold">{proj === 'globe' ? '2D' : '3D'}</span>
          </RoundBtn>
          <RoundBtn label="定位到我的位置" onClick={locate} busy={locating}>
            <Crosshair size={20} />
          </RoundBtn>
        </div>
      )}

      {loaded && visits.length === 0 && !failed && (
        <div className="card absolute inset-x-4 z-10 mx-auto max-w-sm p-4 text-center" style={{ bottom: 'calc(var(--nav-h) + 40px)', right: 64 }}>
          <p className="font-bold text-ocean">地球上還沒有你的旗幟</p>
          <p className="mt-1 text-sm text-muted">到附近景點走走，或手動補登去過的地方。</p>
          <button className="btn btn-primary mt-3 w-full" onClick={() => nav('/plant')}>
            <FlagIcon size={18} /> 插上第一面旗
          </button>
        </div>
      )}

      {pickedVisits.length > 0 && (
        <section className="card absolute inset-x-3 z-20 mx-auto max-w-md p-3" style={{ bottom: 'calc(var(--nav-h) + 12px)' }} role="dialog" aria-label="插旗紀錄">
          <button className="absolute top-2 right-2 grid h-10 w-10 place-items-center rounded-full text-muted" onClick={() => setPicked([])} aria-label="關閉">
            <X size={20} />
          </button>
          <ul className="max-h-72 divide-y divide-black/5 overflow-auto pr-8">
            {pickedVisits.map((v) => (
              <li key={v.id}>
                <button className="flex w-full items-center gap-3 py-2 text-left" onClick={() => nav(`/visit/${v.id}`)}>
                  {flagMap[v.flagId] && <FlagImage design={flagMap[v.flagId].design} assets={assets} className="h-12 w-14 object-contain" />}
                  <span className="min-w-0">
                    <span className="block truncate font-bold text-ocean">{v.attractionName}</span>
                    <span className="block text-xs text-muted">
                      {[v.countryName, v.adminRegion].filter(Boolean).join('・')}・{v.localDate}・{v.visitType === 'gps' ? 'GPS 抵達' : '手動補登'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function RoundBtn({ label, onClick, children, busy }: { label: string; onClick: () => void; children: React.ReactNode; busy?: boolean }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} disabled={busy} className="grid h-12 w-12 place-items-center rounded-full bg-white text-ocean shadow-lg active:scale-95 disabled:opacity-60">
      {busy ? <Layers className="animate-spin" size={18} /> : children}
    </button>
  )
}

/** 不支援 WebGL：改用清單呈現 */
function FallbackList() {
  const { visits } = useData()
  const nav = useNavigate()
  return (
    <div className="absolute inset-0 overflow-auto bg-warm px-4 pt-28" style={{ paddingBottom: 'calc(var(--nav-h) + 24px)' }}>
      <div className="card mx-auto max-w-xl p-4">
        <p className="font-bold text-ocean">這台裝置無法顯示 3D 地球</p>
        <p className="mt-1 text-sm text-muted">瀏覽器沒有啟用 WebGL。你的插旗紀錄仍然完整保存，下面以清單顯示。</p>
        <ul className="mt-3 divide-y divide-black/5">
          {visits.map((v) => (
            <li key={v.id}>
              <button className="w-full py-2 text-left" onClick={() => nav(`/visit/${v.id}`)}>
                <span className="font-bold text-ocean">{v.attractionName}</span>
                <span className="block text-xs text-muted">
                  {v.countryName}・{v.localDate}
                </span>
              </button>
            </li>
          ))}
          {!visits.length && <li className="py-2 text-sm text-muted">還沒有插旗紀錄。</li>}
        </ul>
      </div>
    </div>
  )
}

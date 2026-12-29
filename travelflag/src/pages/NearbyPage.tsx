import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { AlertTriangle, Crosshair, House, Loader2, MapPinPlus, Navigation, RefreshCw, Search } from 'lucide-react'
import { useApp } from '../store/app'
import { locateOnce, refreshNearby, startGuide, stopGuide } from '../services/location'
import { distance, formatDistance } from '../lib/geo'
import { listPlaces, placeToAttraction } from '../lib/repo'
import { KIND_LABEL, commonsThumb, searchByName } from '../services/attractions'
import { wikiOf } from '../services/guide'
import { RADII } from '../services/arrival'
import { geoErrorText } from '../components/geoText'
import SimPanel from '../components/SimPanel'
import { openAttraction } from '../components/ArrivalSheet'
import type { Attraction } from '../lib/types'

export default function NearbyPage() {
  const s = useApp()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Attraction[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchErr, setSearchErr] = useState<string | null>(null)
  const wiki = wikiOf(s.settings.guideLang)
  const [mine, setMine] = useState<Attraction[]>([])
  useEffect(() => {
    void listPlaces().then((ps) => setMine(ps.map(placeToAttraction)))
  }, [])
  const withDist = (a: Attraction): Attraction => (s.position ? { ...a, distance: distance(s.position.lat, s.position.lon, a.lat, a.lon) } : a)

  const open = (a: Attraction) => {
    openAttraction(a)
    nav('/attraction')
  }
  const search = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!q.trim()) return
    setSearching(true)
    setSearchErr(null)
    try {
      const k = q.trim().toLowerCase()
      const own = mine.filter((a) => a.title.toLowerCase().includes(k))
      let found: Attraction[] = []
      try {
        found = await searchByName(q.trim(), wiki)
      } catch (err) {
        if (!own.length) throw err
      }
      setResults([...own, ...found])
    } catch (err) {
      setSearchErr((err as Error).message)
    } finally {
      setSearching(false)
    }
  }

  return (
    <main className="page" style={s.simSpot ? { paddingTop: 'calc(var(--safe-t) + 40px)' } : undefined}>
      <h1 className="text-2xl font-black text-ocean">附近景點</h1>
      <p className="mt-1 text-sm text-muted">景點資料來自維基百科與 Wikidata，距離依你的位置即時計算。</p>

      <section className="card mt-4 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-bold text-ocean">行動導遊模式</p>
            <p className="text-xs text-muted">{s.guideMode ? '持續定位中，靠近景點會跳出提示' : '開啟後，App 在前景時才會持續定位'}</p>
          </div>
          <button
            role="switch"
            aria-checked={s.guideMode}
            aria-label="行動導遊模式"
            onClick={() => (s.guideMode ? stopGuide() : startGuide())}
            className={`relative h-8 w-14 shrink-0 rounded-full transition ${s.guideMode ? 'bg-forest' : 'bg-black/15'}`}
          >
            <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${s.guideMode ? 'left-7' : 'left-1'}`} />
          </button>
        </div>
        <div className="mt-3">
          <p className="mb-1 text-xs font-bold text-muted">偵測範圍</p>
          <div className="seg" role="group" aria-label="偵測範圍">
            {RADII.map((r) => (
              <button key={r} aria-pressed={s.settings.radius === r} onClick={() => s.setSettings({ radius: r })}>
                {r >= 1000 ? `${r / 1000}km` : `${r}m`}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">iPhone 的網頁 App 在鎖定螢幕或切到背景時會停止定位，請保持 App 在前景。GPS 在室內、高樓間可能有數十公尺誤差。</p>
      </section>

      <div className="mt-4 flex gap-2">
        <button className="btn btn-ocean flex-1" onClick={async () => !(await locateOnce()) && s.notify(geoErrorText(useApp.getState().geoError), 'error')} disabled={s.locating}>
          {s.locating ? <Loader2 className="animate-spin" size={18} /> : <Crosshair size={18} />} 定位並找景點
        </button>
        <button className="btn btn-ghost" onClick={() => refreshNearby(true, wiki)} disabled={!s.position || s.nearbyStatus === 'loading'} aria-label="重新整理附近景點">
          <RefreshCw size={18} />
        </button>
      </div>

      {s.position && (
        <p className="mt-2 text-xs text-muted">
          {s.position.simulated ? `模擬位置：${s.simSpot}` : `定位精準度約 ${Math.round(s.position.accuracy)} 公尺`}
          {s.lowAccuracy && <span className="ml-1 font-bold text-sunset">（精準度不足，暫不判定抵達）</span>}
        </p>
      )}
      {s.geoError && !s.position && (
        <p className="mt-3 flex gap-2 rounded-xl bg-sunset/10 p-3 text-sm text-ocean" role="alert">
          <AlertTriangle size={18} className="shrink-0 text-sunset" /> {geoErrorText(s.geoError)}
        </p>
      )}

      <section className="mt-4" aria-live="polite">
        {s.nearbyStatus === 'loading' && (
          <ul className="space-y-2" aria-label="載入中">
            {[0, 1, 2].map((i) => (
              <li key={i} className="card h-20 animate-pulse bg-white/70" />
            ))}
          </ul>
        )}
        {s.nearbyStatus === 'error' && (
          <div className="card p-4 text-sm" role="alert">
            <p className="font-bold text-ocean">景點查詢失敗</p>
            <p className="mt-1 text-muted">{s.nearbyError}</p>
            <button className="btn btn-ghost mt-3" onClick={() => refreshNearby(true, wiki)}>
              再試一次
            </button>
          </div>
        )}
        {s.nearbyStatus === 'ok' && s.nearby.length === 0 && (
          <div className="card p-4 text-sm text-muted">附近沒有找到維基百科收錄的景點。可以擴大偵測範圍，或用下面的搜尋手動找景點。</div>
        )}
        {s.nearbyStatus === 'ok' && s.nearby.length > 0 && (
          <ul className="space-y-2">
            {[...s.nearby]
              .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))
              .slice(0, 30)
              .map((a) => (
                <AttractionRow key={a.id} a={a} onOpen={() => open(a)} />
              ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-ocean">我的地標</h2>
          <div className="flex gap-1">
            {!mine.some((a) => a.kinds.includes('home')) && (
              <button className="btn btn-ghost h-9 min-h-0 px-3 text-sm" onClick={() => nav('/place/new?home=1')}>
                <House size={16} /> 設定我的家
              </button>
            )}
            <button className="btn btn-ghost h-9 min-h-0 px-3 text-sm" onClick={() => nav('/place/new')}>
              <MapPinPlus size={16} /> 建立地標
            </button>
          </div>
        </div>
        {mine.length === 0 ? (
          <p className="mt-1 text-xs text-muted">找不到想去的地方？可以自己建立地標、放上照片，再插上旗子。</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {mine.map((a) => (
              <AttractionRow key={a.id} a={withDist(a)} onOpen={() => open(a)} />
            ))}
          </ul>
        )}
      </section>

      <form onSubmit={search} className="mt-6" role="search">
        <label htmlFor="q" className="text-sm font-bold text-ocean">
          用名稱搜尋景點
        </label>
        <div className="mt-1 flex gap-2">
          <input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="例如：赤崁樓、清水寺" className="h-11 min-w-0 flex-1 rounded-xl border border-black/10 bg-white px-3" />
          <button className="btn btn-ocean" disabled={searching} aria-label="搜尋">
            {searching ? <Loader2 className="animate-spin" size={18} /> : <Search size={18} />}
          </button>
        </div>
      </form>
      {searchErr && <p className="mt-2 text-sm text-red-700" role="alert">{searchErr}</p>}
      {searching && <p className="mt-2 text-xs text-muted" aria-live="polite">搜尋中…（第一次搜尋某個地點比較久，之後會快取）</p>}
      {results && (
        <ul className={`mt-3 space-y-2 transition-opacity ${searching ? 'opacity-40' : ''}`} aria-busy={searching}>
          {results.length === 0 && (
            <li className="text-sm text-muted">
              沒有找到有座標的條目。
              <button className="ml-1 font-semibold text-forest underline" onClick={() => nav(`/place/new?name=${encodeURIComponent(q.trim())}`)}>
                自己建立這個地標
              </button>
            </li>
          )}
          {results.map((a) => (
            <AttractionRow key={a.id} a={a} onOpen={() => open(a)} />
          ))}
        </ul>
      )}
      <SimPanel />
    </main>
  )
}

function AttractionRow({ a, onOpen }: { a: Attraction; onOpen: () => void }) {
  return (
    <li>
      <button className="card flex w-full items-center gap-3 p-3 text-left" onClick={onOpen}>
        <Thumb src={a.thumbnail} home={a.kinds.includes('home')} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold text-ocean">{a.title}</span>
          <span className="mt-0.5 flex flex-wrap gap-1">
            {a.kinds.includes('home') ? (
              <span className="chip !bg-sunset !text-white">
                <House size={12} /> 我的家
              </span>
            ) : (
              a.custom && <span className="chip bg-sunset/15 text-ocean">自建</span>
            )}
            {a.kinds.filter((k) => k !== 'home').slice(0, 2).map((k) => (
              <span key={k} className="chip">
                {KIND_LABEL[k]}
              </span>
            ))}
          </span>
          {a.description && <span className="mt-0.5 block truncate text-xs text-muted">{a.description}</span>}
        </span>
        {a.distance !== undefined && <span className="shrink-0 text-sm font-bold text-forest">{formatDistance(a.distance)}</span>}
      </button>
    </li>
  )
}

/** 縮圖；沒有或載入失敗時顯示圖示（不留空白框） */
function Thumb({ src: raw, home }: { src?: string; home?: boolean }) {
  // 舊快取裡可能還是 Wikimedia 直連網址：改走照片中繼；自建地標的照片（data:）原樣使用
  const src = raw?.startsWith('data:') ? raw : commonsThumb(raw)
  const [bad, setBad] = useState(false)
  useEffect(() => setBad(false), [src])
  if (!src || bad)
    return (
      <span className={`grid h-16 w-16 shrink-0 place-items-center rounded-xl ${home ? 'bg-sunset/15 text-sunset' : 'bg-forest/10 text-forest'}`}>
        {home ? <House size={24} /> : <Navigation size={22} />}
      </span>
    )
  return <img src={src} alt="" loading="lazy" decoding="async" className="h-16 w-16 shrink-0 rounded-xl bg-forest/10 object-cover" onError={() => setBad(true)} />
}

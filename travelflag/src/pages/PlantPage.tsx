import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { motion } from 'motion/react'
import { Check, ChevronRight, Flag as FlagIcon, Loader2, MapPin, MapPinPlus, Palette, PenLine, Search } from 'lucide-react'
import { useApp } from '../store/app'
import { useData, refreshData } from '../hooks/useData'
import FlagImage from '../components/FlagImage'
import { addPhoto, addVisit, defaultFlag, getPlace, listPlaces, placeToAttraction, visitedToday } from '../lib/repo'
import { deviceTZ, distance, formatDistance, localDate, validLatLon } from '../lib/geo'
import { KIND_LABEL, resolvePlace, searchByName } from '../services/attractions'
import { effectiveRadius } from '../services/arrival'
import { wikiOf } from '../services/guide'
import { continentOf } from '../stats/regions'
import { matchJP, matchTW } from '../stats/regions'
import { openAttraction } from '../components/ArrivalSheet'
import type { Attraction, Mood, VisitType } from '../lib/types'
import { space } from '../lib/db'

const MOODS: { key: Mood; label: string; emoji: string }[] = [
  { key: 'happy', label: '開心', emoji: '😊' },
  { key: 'amazed', label: '驚艷', emoji: '🤩' },
  { key: 'relaxed', label: '放鬆', emoji: '😌' },
  { key: 'moved', label: '感動', emoji: '🥹' },
  { key: 'excited', label: '興奮', emoji: '🥳' },
  { key: 'tired', label: '累但值得', emoji: '😮‍💨' },
]

export default function PlantPage() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const s = useApp()
  const { flags, assets } = useData()
  const [target, setTarget] = useState<Attraction | null>(() => (params.get('from') ? s.selected : null))
  const [flagId, setFlagId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [mood, setMood] = useState<Mood | undefined>()
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Attraction[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchErr, setSearchErr] = useState<string | null>(null)
  const [manualDate, setManualDate] = useState(() => localDate(Date.now(), deviceTZ()))
  const [mine, setMine] = useState<Attraction[]>([])
  useEffect(() => {
    void listPlaces().then((ps) => setMine(ps.map(placeToAttraction)))
  }, [])

  useEffect(() => {
    void defaultFlag().then((f) => {
      setFlagId((cur) => cur ?? f.id)
      refreshData()
    })
  }, [])

  // GPS 抵達：目前位置在景點有效範圍內，且定位精準度足夠
  const gps = useMemo(() => {
    if (!target || !s.position) return null
    const d = distance(s.position.lat, s.position.lon, target.lat, target.lon)
    const r = effectiveRadius(target, s.settings.radius)
    const ok = d <= r && s.position.accuracy <= Math.max(80, s.settings.radius) && Date.now() - s.position.at < 10 * 60000
    return { d, ok }
  }, [target, s.position, s.settings.radius])
  const visitType: VisitType = gps?.ok ? 'gps' : 'manual'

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
        found = await searchByName(q.trim(), wikiOf(s.settings.guideLang))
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

  const confirm = async () => {
    if (!target || !flagId || saving) return
    if (!validLatLon(target.lat, target.lon)) return s.notify('景點座標不正確', 'error')
    setSaving(true)
    try {
      const tz = visitType === 'gps' ? deviceTZ() : deviceTZ()
      const now = Date.now()
      const date = visitType === 'gps' ? localDate(now, tz) : manualDate
      if (await visitedToday(target.id, date)) {
        if (!confirm2('這一天已經在這個景點插過旗，還要再插一次嗎？')) return
      }
      const place = target.custom
        ? { countryCode: target.custom.countryCode, countryName: target.custom.countryName, city: target.custom.city, adminRegion: target.custom.city, adminChain: target.custom.city ? [target.custom.city] : [] }
        : target.osm && !target.countryQid
          ? { countryCode: target.osm.countryCode, countryName: target.osm.country, city: target.osm.city, adminRegion: target.osm.city, adminChain: target.osm.city ? [target.osm.city] : [] }
          : await resolvePlace(target)
      const region = place.countryCode === 'TW' ? matchTW(place.adminChain) : place.countryCode === 'JP' ? matchJP(place.adminChain) : undefined
      const visitedAt = visitType === 'gps' ? now : new Date(`${manualDate}T12:00:00`).getTime()
      const v = await addVisit({
        attractionId: target.id,
        wikidataQid: target.qid,
        attractionName: target.title.slice(0, 200),
        localName: target.titles.ja && place.countryCode === 'JP' ? target.titles.ja : undefined,
        countryCode: place.countryCode,
        countryName: place.countryName,
        adminRegion: region ?? place.adminRegion,
        city: place.city,
        continent: continentOf(place.countryCode),
        latitude: target.lat,
        longitude: target.lon,
        flagId,
        visitedAt,
        localDate: date,
        timeZone: tz,
        note: note.trim().slice(0, 4000) || undefined,
        mood,
        visitType,
        sourceUrl: target.source.url,
        kinds: target.kinds,
        accuracy: visitType === 'gps' ? Math.round(s.position!.accuracy) : undefined,
      })
      // 自建地標的照片一併放進這次旅行的照片
      const own = target.custom ? await getPlace(target.custom.placeId) : undefined
      if (own?.photo) await addPhoto(v.id, { dataUrl: own.photo, width: own.photoWidth ?? 0, height: own.photoHeight ?? 0, bytes: Math.round((own.photo.length * 3) / 4) })
      refreshData()
      setDone(v.id)
    } catch (e) {
      s.notify('插旗失敗：' + (e as Error).message, 'error')
    } finally {
      setSaving(false)
    }
  }

  if (done) return <Planted flag={flags.find((f) => f.id === flagId)} assets={assets} name={target!.title} onMap={() => nav('/')} onView={() => nav(`/visit/${done}`)} sim={space() === 'sim'} />

  const ownNear = s.position ? mine.map((a) => ({ ...a, distance: distance(s.position!.lat, s.position!.lon, a.lat, a.lon) })).filter((a) => a.distance <= 3000) : []
  const candidates = [...ownNear, ...s.nearby.filter((a) => a.distance !== undefined)].sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0)).slice(0, 8)

  return (
    <main className="page" style={s.simSpot ? { paddingTop: 'calc(var(--safe-t) + 40px)' } : undefined}>
      <h1 className="text-2xl font-black text-ocean">插旗</h1>
      <p className="mt-1 text-sm text-muted">選一個景點、挑一面旗。按下確認後才會留下紀錄。</p>

      {/* 1. 景點 */}
      <section className="card mt-4 p-4">
        <h2 className="flex items-center gap-2 font-bold text-ocean">
          <MapPin size={18} /> 1. 景點
        </h2>
        {target ? (
          <div className="mt-2">
            <p className="text-lg font-extrabold text-ocean">{target.title}</p>
            <p className="text-xs text-muted">{target.kinds.map((k) => KIND_LABEL[k]).join('・')}</p>
            {gps && (
              <p className={`mt-2 rounded-lg px-2 py-1 text-xs font-bold ${gps.ok ? 'bg-forest/10 text-forest' : 'bg-black/5 text-muted'}`}>
                {gps.ok ? `GPS 確認抵達（距離 ${formatDistance(gps.d)}）` : `距離 ${formatDistance(gps.d)}，將記錄為「手動補登」`}
              </p>
            )}
            {!gps && <p className="mt-2 rounded-lg bg-black/5 px-2 py-1 text-xs font-bold text-muted">沒有定位資料，將記錄為「手動補登」</p>}
            <button className="mt-2 text-sm font-semibold text-forest underline" onClick={() => setTarget(null)}>
              換一個景點
            </button>
          </div>
        ) : (
          <>
            {candidates.length > 0 && (
              <>
                <p className="mt-2 text-xs font-bold text-muted">附近景點</p>
                <ul className="mt-1 divide-y divide-black/5">
                  {candidates.map((a) => (
                    <li key={a.id}>
                      <button className="flex w-full items-center justify-between py-2 text-left" onClick={() => setTarget(a)}>
                        <span className="min-w-0 truncate font-semibold text-ocean">{a.title}</span>
                        <span className="ml-2 shrink-0 text-xs text-muted">
                          {formatDistance(a.distance!)} <ChevronRight size={14} className="inline" />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {!candidates.length && (
              <p className="mt-2 text-sm text-muted">
                還沒有附近景點。可以到
                <button className="mx-1 font-semibold text-forest underline" onClick={() => nav('/nearby')}>
                  附近探索
                </button>
                定位，或直接搜尋景點名稱手動補登。
              </p>
            )}
            <form onSubmit={search} className="mt-3 flex gap-2" role="search">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋景點名稱（手動補登）" aria-label="搜尋景點名稱" className="h-11 min-w-0 flex-1 rounded-xl border border-black/10 bg-white px-3" />
              <button className="btn btn-ocean" disabled={searching} aria-label="搜尋">
                {searching ? <Loader2 className="animate-spin" size={18} /> : <Search size={18} />}
              </button>
            </form>
            {searchErr && <p className="mt-2 text-sm text-red-700" role="alert">{searchErr}</p>}
            <button className="mt-3 flex items-center gap-1 text-sm font-semibold text-forest" onClick={() => nav('/place/new')}>
              <MapPinPlus size={16} /> 找不到？建立自己的地標
            </button>
            {results && (
              <ul className="mt-2 divide-y divide-black/5">
                {results.length === 0 && <li className="py-2 text-sm text-muted">沒有找到有座標的條目。</li>}
                {results.map((a) => (
                  <li key={a.id}>
                    <button className="w-full py-2 text-left" onClick={() => (openAttraction(a), setTarget(a))}>
                      <span className="block font-semibold text-ocean">
                        {a.title}
                        {a.custom && <span className="ml-1 text-xs text-sunset">{a.kinds.includes('home') ? '（我的家）' : '（自建）'}</span>}
                      </span>
                      {a.description && <span className="block truncate text-xs text-muted">{a.description}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {target && visitType === 'manual' && (
          <label className="mt-3 block text-xs font-bold text-muted">
            造訪日期
            <input type="date" value={manualDate} max={localDate(Date.now(), deviceTZ())} onChange={(e) => setManualDate(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-base text-ink" />
          </label>
        )}
      </section>

      {/* 2. 旗幟 */}
      <section className="card mt-3 p-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-bold text-ocean">
            <FlagIcon size={18} /> 2. 旗幟
          </h2>
          <button className="flex items-center gap-1 text-sm font-semibold text-forest" onClick={() => nav('/designer')}>
            <Palette size={16} /> 設計新旗幟
          </button>
        </div>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label="選擇旗幟">
          {flags.map((f) => (
            <button key={f.id} role="radio" aria-checked={flagId === f.id} onClick={() => setFlagId(f.id)} className={`relative shrink-0 rounded-2xl border-2 p-1.5 ${flagId === f.id ? 'border-sunset bg-sunset/5' : 'border-transparent bg-black/[.03]'}`}>
              <FlagImage design={f.design} assets={assets} className="h-16 w-20 object-contain" alt={f.name} />
              <span className="block max-w-20 truncate text-[11px] font-semibold text-ocean">{f.name}</span>
              {flagId === f.id && (
                <span className="absolute top-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-sunset text-white">
                  <Check size={12} />
                </span>
              )}
            </button>
          ))}
        </div>
      </section>

      {/* 3. 心情與筆記 */}
      <section className="card mt-3 p-4">
        <h2 className="flex items-center gap-2 font-bold text-ocean">
          <PenLine size={18} /> 3. 心情與筆記（可略過）
        </h2>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {MOODS.map((m) => (
            <button key={m.key} aria-pressed={mood === m.key} onClick={() => setMood(mood === m.key ? undefined : m.key)} className={`rounded-full border px-3 py-1.5 text-sm ${mood === m.key ? 'border-sunset bg-sunset/10 font-bold text-ocean' : 'border-black/10 text-muted'}`}>
              <span aria-hidden>{m.emoji}</span> {m.label}
            </button>
          ))}
        </div>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={4000} rows={3} placeholder="寫下這一刻…" aria-label="旅行筆記" className="mt-3 w-full rounded-xl border border-black/10 bg-white p-3 text-base" />
      </section>

      <button className="btn btn-primary mt-4 h-14 w-full text-lg" disabled={!target || !flagId || saving} onClick={confirm}>
        {saving ? <Loader2 className="animate-spin" size={20} /> : <FlagIcon size={20} />} 確認插旗
      </button>
      {s.simSpot && <p className="mt-2 text-center text-xs font-bold text-sunset">模擬模式：這筆紀錄存在測試空間</p>}
    </main>
  )
}

const confirm2 = (msg: string) => window.confirm(msg)

function Planted({ flag, assets, name, onMap, onView, sim }: { flag?: { design: import('../flags/model').FlagDesign }; assets: Record<string, string>; name: string; onMap: () => void; onView: () => void; sim: boolean }) {
  return (
    <main className="page grid place-items-center text-center">
      <div>
        {flag && (
          <motion.div initial={{ y: -80, opacity: 0, rotate: -8 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 160, damping: 12 }}>
            <FlagImage design={flag.design} assets={assets} className="mx-auto h-48 w-56 object-contain" />
          </motion.div>
        )}
        <h1 className="mt-4 text-2xl font-black text-ocean">插旗成功！</h1>
        <p className="mt-1 text-muted">你在「{name}」留下了自己的旗幟。</p>
        {sim && <p className="mt-1 text-xs font-bold text-sunset">（模擬模式測試紀錄）</p>}
        <div className="mt-6 flex justify-center gap-2">
          <button className="btn btn-ghost" onClick={onView}>
            查看紀錄
          </button>
          <button className="btn btn-primary" onClick={onMap}>
            到地球上看看
          </button>
        </div>
      </div>
    </main>
  )
}

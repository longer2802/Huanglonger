'use client'
import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import { type Map as MLMap, type GeoJSONSource } from 'maplibre-gl'
import { ChevronUp, Cctv, Layers, Loader2, X } from 'lucide-react'
import CameraViewer from '@/components/CameraViewer'
import { DIR_LABEL, nearbyCameras, type Camera } from '@/lib/cctv'
import BaseMap from '@/components/BaseMap'
import { LivePill } from '@/components/LiveBadge'
import { LEVELS } from '@/lib/congestion'
import type { LiveStatus } from '@/lib/types'

type Layer = 'traffic' | 'junction' | 'cctv'
type Picked = { r: string; k: number; v: number | null; lim: number; len: number; at: [number, number] }

export default function MapView() {
  const map = useRef<MLMap | null>(null)
  const [live, setLive] = useState<LiveStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [layers, setLayers] = useState<Record<Layer, boolean>>({ traffic: true, junction: true, cctv: true })
  const [sheet, setSheet] = useState(false)
  const data = useRef<GeoJSON.FeatureCollection | null>(null)
  const [cams, setCams] = useState<Camera[]>([])
  const [camErr, setCamErr] = useState<string | null>(null)
  const [cam, setCam] = useState<Camera | null>(null)
  const [picked, setPicked] = useState<Picked | null>(null)
  const camsRef = useRef<Camera[]>([])
  const camFC = (list: Camera[]): GeoJSON.FeatureCollection => ({
    type: 'FeatureCollection',
    features: list.map((c, i) => ({ type: 'Feature', id: i, geometry: { type: 'Point', coordinates: [c.lon, c.lat] }, properties: { i } })),
  })

  const load = async () => {
    setLoading(true)
    try {
      const r = await fetch('/api/network')
      if (!r.ok) throw new Error()
      const j = await r.json()
      setLive(j.live)
      data.current = j
      ;(map.current?.getSource('net') as GeoJSONSource | undefined)?.setData(j)
      setErr(null)
    } catch {
      setErr('路網資料載入失敗，請檢查網路')
    } finally {
      setLoading(false)
    }
  }

  // 路網資料不等地圖載入就先抓（地圖或 WebGL 失敗時，資料狀態仍然要顯示）
  // 監視器清單（每天更新，伺服器快取）
  useEffect(() => {
    let off = false
    fetch('/api/cctv')
      .then((r) => r.json())
      .then((j: { cameras?: Camera[]; error?: string }) => {
        if (off) return
        camsRef.current = j.cameras ?? []
        setCams(camsRef.current)
        setCamErr(j.error ?? null)
        ;(map.current?.getSource('cctv') as GeoJSONSource | undefined)?.setData(camFC(camsRef.current))
      })
      .catch(() => !off && setCamErr('監視器清單載入失敗'))
    return () => {
      off = true
    }
  }, [])

  useEffect(() => {
    const first = setTimeout(load, 0)
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 60_000)
    return () => {
      clearTimeout(first)
      clearInterval(t)
    }
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m) return
    for (const id of ['net-line', 'net-casing']) m.setLayoutProperty(id, 'visibility', layers.traffic ? 'visible' : 'none')
    for (const id of ['jct', 'jct-label']) m.setLayoutProperty(id, 'visibility', layers.junction ? 'visible' : 'none')
    m.setLayoutProperty('cctv', 'visibility', layers.cctv ? 'visible' : 'none')
  }, [layers])

  const ready = (m: MLMap) => {
    map.current = m
    // 端對端測試用：讓測試能把地圖移到指定監視器位置
    ;(window as unknown as { __hrMap?: MLMap }).__hrMap = m
    m.addSource('net', { type: 'geojson', data: data.current ?? { type: 'FeatureCollection', features: [] } })
    const color = ['match', ['get', 'k'], ...LEVELS.flatMap((l) => [l.k, l.color]), '#9CA3AF'] as unknown as maplibregl.ExpressionSpecification
    const width: maplibregl.ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 7, ['match', ['get', 'c'], 0, 2, 1], 12, ['match', ['get', 'c'], 0, 6, 3.5]]
    const casing: maplibregl.ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 7, ['match', ['get', 'c'], 0, 4, 3], 12, ['match', ['get', 'c'], 0, 8, 5.5]]
    // 北上／南下（東向／西向）各自一條線，往行車方向右側位移，兩個方向都看得到
    const offset: maplibregl.ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 8, 0.5, 13, 4]
    m.addLayer({ id: 'net-casing', type: 'line', source: 'net', filter: ['has', 'r'], paint: { 'line-color': '#ffffff', 'line-width': casing, 'line-offset': offset }, layout: { 'line-join': 'round' } })
    m.addLayer({ id: 'net-line', type: 'line', source: 'net', filter: ['has', 'r'], paint: { 'line-color': color, 'line-width': width, 'line-offset': offset }, layout: { 'line-join': 'round', 'line-cap': 'round' } })
    m.addLayer({ id: 'jct', type: 'circle', source: 'net', filter: ['has', 'j'], minzoom: 9, paint: { 'circle-radius': ['case', ['==', ['get', 'sys'], 1], 5, 3.5], 'circle-color': ['case', ['==', ['get', 'sys'], 1], '#102A43', '#ffffff'], 'circle-stroke-color': '#102A43', 'circle-stroke-width': 1.5 } })
    m.addLayer({ id: 'jct-label', type: 'symbol', source: 'net', filter: ['has', 'j'], minzoom: 10.5, layout: { 'text-field': ['get', 'j'], 'text-size': 12, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': '#102A43', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } })
    m.addSource('cctv', { type: 'geojson', data: camFC(camsRef.current) })
    m.addLayer({ id: 'cctv', type: 'circle', source: 'cctv', minzoom: 10, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 4, 14, 8], 'circle-color': '#7C3AED', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } })
    m.on('click', 'cctv', (e) => {
      const i = e.features?.[0]?.properties?.i as number | undefined
      const c = i === undefined ? undefined : camsRef.current[i]
      if (c) {
        setPicked(null)
        setCam(c)
      }
    })
    m.on('click', 'net-line', (e) => {
      // 監視器點在路線上方時，優先開監視器
      if (m.queryRenderedFeatures(e.point, { layers: ['cctv'] }).length) return
      const p = e.features?.[0]?.properties as Omit<Picked, 'at'> | undefined
      if (!p) return
      setCam(null)
      setPicked({ ...p, at: [e.lngLat.lng, e.lngLat.lat] })
    })
    for (const id of ['cctv', 'net-line']) {
      m.on('mouseenter', id, () => (m.getCanvas().style.cursor = 'pointer'))
      m.on('mouseleave', id, () => (m.getCanvas().style.cursor = ''))
    }
  }

  return (
    <div className="fixed inset-0 bottom-[calc(60px+env(safe-area-inset-bottom))]">
      <div className="absolute inset-0">
        <BaseMap onReady={ready} className="h-full w-full" />
      </div>
      <div className="absolute left-3 top-[calc(env(safe-area-inset-top)+12px)] flex flex-col items-start gap-2">
        <h1 className="rounded-xl bg-[var(--card)] px-3 py-1.5 text-lg font-black shadow">全台即時路況</h1>
        {live && <LivePill live={live} />}
        {loading && (
          <span className="flex items-center gap-1 rounded-full bg-[var(--card)] px-2.5 py-1 text-sm shadow">
            <Loader2 size={15} className="animate-spin" aria-hidden /> 載入中
          </span>
        )}
      </div>
      <section className={`absolute inset-x-0 bottom-0 rounded-t-3xl bg-[var(--card)] shadow-[0_-4px_20px_rgba(0,0,0,.15)] transition-[max-height] ${sheet ? 'max-h-[70%]' : 'max-h-[132px]'} overflow-auto`} aria-label="圖例與圖層">
        <button type="button" className="flex w-full flex-col items-center pt-2" onClick={() => setSheet(!sheet)} aria-expanded={sheet} aria-label={sheet ? '收起圖層與說明' : '展開圖層與說明'}>
          <span className="h-1.5 w-10 rounded-full bg-black/20 dark:bg-white/30" />
          <ChevronUp size={18} className={`mt-1 sub ${sheet ? 'rotate-180' : ''}`} aria-hidden />
        </button>
        <div className="px-4 pb-4">
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-semibold" aria-label="圖例">
            {LEVELS.map((l) => (
              <li key={l.k} className="flex items-center gap-1">
                <span className="inline-block h-2 w-6 rounded" style={{ background: l.color }} aria-hidden />
                {l.label}
              </li>
            ))}
          </ul>
          {err && <p className="mt-2 font-semibold text-bad">{err}</p>}
          {live && live.state !== 'live' && <p className="mt-2 text-sm sub">{live.message}。沒有即時資料的路段以灰色顯示，不會用速限冒充路況。</p>}
          <h2 className="mt-3 flex items-center gap-1 font-black">
            <Layers size={18} aria-hidden /> 圖層
          </h2>
          <div className="mt-1 flex flex-wrap gap-2">
            {(
              [
                ['traffic', '即時路況'],
                ['junction', '交流道'],
                ['cctv', '監視器'],
              ] as [Layer, string][]
            ).map(([k, l]) => (
              <button key={k} type="button" className="chip" aria-pressed={layers[k]} onClick={() => setLayers({ ...layers, [k]: !layers[k] })}>
                {l}
              </button>
            ))}
          </div>
          <p className="mt-2 flex items-center gap-1 text-sm sub">
            <span className="inline-block h-3 w-3 rounded-full border-2 border-white bg-[#7C3AED]" aria-hidden />
            {camErr ?? (cams.length ? `監視器 ${cams.length.toLocaleString()} 支：放大地圖後顯示紫色圓點，點一下看即時影像` : '監視器清單載入中…')}
          </p>
          <p className="mt-2 text-sm sub">事故、施工與封閉圖層尚未開放。</p>
          <p className="mt-2 text-xs sub">點路段可看車速與附近監視器。路網：OpenStreetMap 貢獻者（ODbL）；底圖：OpenFreeMap。</p>
        </div>
      </section>
      {picked && <SegmentSheet p={picked} cams={cams} onCam={(c) => { setPicked(null); setCam(c) }} onClose={() => setPicked(null)} />}
      {cam && <CameraViewer cam={cam} all={cams} onPick={(c) => { setCam(c); map.current?.easeTo({ center: [c.lon, c.lat], duration: 400 }) }} onClose={() => setCam(null)} />}
    </div>
  )
}

/** 點選路段：車速資訊＋這段附近的監視器 */
function SegmentSheet({ p, cams, onCam, onClose }: { p: Picked; cams: Camera[]; onCam: (c: Camera) => void; onClose: () => void }) {
  const lv = LEVELS[p.k] ?? LEVELS[0]
  const near = nearbyCameras(cams, p.at, p.r)
  return (
    <section className="absolute inset-x-0 bottom-0 z-20 max-h-[75%] overflow-auto rounded-t-3xl bg-[var(--card)] px-4 pb-4 pt-3 shadow-[0_-4px_20px_rgba(0,0,0,.25)]" aria-label={`${p.r} 路段資訊`}>
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-black">{p.r}</h2>
          <p className="flex items-center gap-1.5 font-semibold">
            <span className="inline-block h-2.5 w-6 rounded" style={{ background: lv.color }} aria-hidden />
            {lv.label}・{p.v ? `目前 ${p.v} km/h` : '目前沒有即時資料'}・速限 {p.lim}
          </p>
        </div>
        <button type="button" className="btn btn-ghost w-11 !px-0" onClick={onClose} aria-label="關閉路段資訊">
          <X size={22} />
        </button>
      </header>
      <h3 className="mt-3 flex items-center gap-1 font-black">
        <Cctv size={18} aria-hidden /> 附近監視器
      </h3>
      {!near.length && <p className="mt-1 text-sm sub">{cams.length ? '這段 3 公里內沒有監視器' : '監視器清單尚未載入'}</p>}
      <ul className="mt-1 space-y-1.5">
        {near.map(({ c, m }) => (
          <li key={c.id}>
            <button type="button" className="card flex w-full items-center gap-2 p-3 text-left" onClick={() => onCam(c)}>
              <Cctv size={20} className="shrink-0 text-[#7C3AED]" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">
                  {DIR_LABEL[c.dir] ?? c.dir}・{c.mile}
                </span>
                <span className="block truncate text-sm sub">{c.section}</span>
              </span>
              <span className="text-sm sub">{m < 1000 ? `${Math.round(m)} 公尺` : `${(m / 1000).toFixed(1)} 公里`}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

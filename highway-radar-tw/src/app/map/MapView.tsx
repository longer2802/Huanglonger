'use client'
import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import { type Map as MLMap, type GeoJSONSource } from 'maplibre-gl'
import { ChevronUp, Layers, Loader2 } from 'lucide-react'
import BaseMap from '@/components/BaseMap'
import { LivePill } from '@/components/LiveBadge'
import { LEVELS } from '@/lib/congestion'
import type { LiveStatus } from '@/lib/types'

type Layer = 'traffic' | 'junction'

export default function MapView() {
  const map = useRef<MLMap | null>(null)
  const [live, setLive] = useState<LiveStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [layers, setLayers] = useState<Record<Layer, boolean>>({ traffic: true, junction: true })
  const [sheet, setSheet] = useState(false)
  const data = useRef<GeoJSON.FeatureCollection | null>(null)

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
  }, [layers])

  const ready = (m: MLMap) => {
    map.current = m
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
    m.on('click', 'net-line', (e) => {
      const p = e.features?.[0]?.properties as { r: string; k: number; v: number | null; lim: number; len: number } | undefined
      if (!p) return
      const lv = LEVELS[p.k] ?? LEVELS[0]
      const html = `<div style="font-size:14px;line-height:1.5;color:#14213D"><b style="font-size:16px">${p.r}</b><br/>壅塞程度：<b>${lv.label}</b><br/>目前平均車速：${p.v ?? '資料不足'}${p.v ? ' km/h' : ''}<br/>速限：${p.lim} km/h<br/>這一小段長度：${(p.len / 1000).toFixed(2)} 公里<br/><span style="color:#52606D">${p.v ? '資料：TDX 即時路況' : '此路段目前沒有即時資料'}</span></div>`
      new maplibregl.Popup({ maxWidth: '260px' }).setLngLat(e.lngLat).setHTML(html).addTo(m)
    })
    m.on('mouseenter', 'net-line', () => (m.getCanvas().style.cursor = 'pointer'))
    m.on('mouseleave', 'net-line', () => (m.getCanvas().style.cursor = ''))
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
              ] as [Layer, string][]
            ).map(([k, l]) => (
              <button key={k} type="button" className="chip" aria-pressed={layers[k]} onClick={() => setLayers({ ...layers, [k]: !layers[k] })}>
                {l}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm sub">道路攝影機、事故、施工與封閉圖層需要 TDX 金鑰與官方資料驗證後才會開放。</p>
          <p className="mt-2 text-xs sub">點路段可看車速。路網：OpenStreetMap 貢獻者（ODbL）；底圖：OpenFreeMap。</p>
        </div>
      </section>
    </div>
  )
}

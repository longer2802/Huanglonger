'use client'
import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import { type Map as MLMap, type GeoJSONSource } from 'maplibre-gl'
import BaseMap from './BaseMap'
import type { RouteOut } from '@/lib/types'
import type { LatLon } from '@/lib/navlinks'

/** 候選路線地圖：選取的路線以綠色粗線顯示，其他路線為灰色細線；標示起點、終點與轉換交流道 */
export default function RouteMap({ routes, selected, origin, dest }: { routes: RouteOut[]; selected: string; origin: LatLon; dest: LatLon }) {
  const map = useRef<MLMap | null>(null)
  const markers = useRef<maplibregl.Marker[]>([])
  const fc = () => ({
    type: 'FeatureCollection' as const,
    features: routes.map((r) => ({ type: 'Feature' as const, properties: { id: r.id, sel: r.id === selected ? 1 : 0 }, geometry: { type: 'LineString' as const, coordinates: r.geometry } })),
  })
  const draw = () => {
    const m = map.current
    if (!m) return
    ;(m.getSource('routes') as GeoJSONSource | undefined)?.setData(fc())
    markers.current.forEach((x) => x.remove())
    const r = routes.find((x) => x.id === selected)
    const mk = (p: LatLon, color: string, label: string) => {
      const el = document.createElement('div')
      el.className = 'rounded-full border-2 border-white px-2 py-0.5 text-xs font-bold text-white shadow'
      el.style.background = color
      el.textContent = label
      el.setAttribute('aria-label', label)
      markers.current.push(new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(m))
    }
    mk(origin, '#102A43', '起')
    mk(dest, '#087F5B', '終')
    r?.transfers.forEach((t) => mk(t, '#F97316', t.at.replace(/交流道$/, '')))
  }
  useEffect(draw)
  const ready = (m: MLMap) => {
    map.current = m
    m.addSource('routes', { type: 'geojson', data: fc() })
    m.addLayer({ id: 'routes-other', type: 'line', source: 'routes', filter: ['==', ['get', 'sel'], 0], paint: { 'line-color': '#7B8794', 'line-width': 4, 'line-opacity': 0.8 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
    m.addLayer({ id: 'routes-sel-casing', type: 'line', source: 'routes', filter: ['==', ['get', 'sel'], 1], paint: { 'line-color': '#FFFFFF', 'line-width': 9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
    m.addLayer({ id: 'routes-sel', type: 'line', source: 'routes', filter: ['==', ['get', 'sel'], 1], paint: { 'line-color': '#087F5B', 'line-width': 6 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
    const all = routes.flatMap((r) => r.geometry).concat([[origin.lon, origin.lat], [dest.lon, dest.lat]])
    const b = new maplibregl.LngLatBounds(all[0], all[0])
    all.forEach((p) => b.extend(p))
    m.fitBounds(b, { padding: 40, duration: 0 })
    draw()
  }
  return <BaseMap onReady={ready} className="h-72 w-full overflow-hidden rounded-2xl" />
}

'use client'
import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl'
import BaseMap from './BaseMap'
import type { RouteOut } from '@/lib/types'

/** 導航地圖：路線（綠）、目前位置（藍點），跟隨模式下鏡頭跟著車子 */
export default function DriveMap({ route, pos, follow }: { route: RouteOut; pos: [number, number] | null; follow: boolean }) {
  const map = useRef<MLMap | null>(null)
  const me = useRef<maplibregl.Marker | null>(null)
  const line = () => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: route.geometry } })
  useEffect(() => {
    const m = map.current
    if (!m) return
    ;(m.getSource('drive') as GeoJSONSource | undefined)?.setData(line())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route])
  useEffect(() => {
    const m = map.current
    if (!m || !pos) return
    if (!me.current) {
      const el = document.createElement('div')
      el.className = 'h-5 w-5 rounded-full border-[3px] border-white bg-[#2563EB] shadow-lg'
      el.setAttribute('aria-label', '目前位置')
      me.current = new maplibregl.Marker({ element: el }).setLngLat(pos).addTo(m)
    } else me.current.setLngLat(pos)
    if (follow) m.easeTo({ center: pos, zoom: Math.max(m.getZoom(), 12), duration: 600 })
  }, [pos, follow])
  const ready = (m: MLMap) => {
    map.current = m
    m.addSource('drive', { type: 'geojson', data: line() })
    m.addLayer({ id: 'drive-casing', type: 'line', source: 'drive', paint: { 'line-color': '#FFFFFF', 'line-width': 10 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
    m.addLayer({ id: 'drive-line', type: 'line', source: 'drive', paint: { 'line-color': '#087F5B', 'line-width': 6 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
    const b = new maplibregl.LngLatBounds(route.geometry[0], route.geometry[0])
    route.geometry.forEach((p) => b.extend(p))
    if (pos) b.extend(pos)
    m.fitBounds(b, { padding: 40, duration: 0 })
  }
  return <BaseMap onReady={ready} className="h-full w-full" />
}

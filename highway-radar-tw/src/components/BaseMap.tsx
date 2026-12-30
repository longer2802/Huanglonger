'use client'
import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MLMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

/**
 * 底圖：OpenFreeMap（OpenStreetMap 資料，免金鑰、無用量上限的公益圖磚）。
 * 只在需要時建立地圖，離開頁面即釋放。
 */
const v = maplibregl.getVersion()
maplibregl.setWorkerUrl(`/maplibre/maplibre-gl-worker.mjs?v=${v}`)

export const STYLE = 'https://tiles.openfreemap.org/styles/liberty'

export default function BaseMap({ onReady, className, bounds }: { onReady: (m: MLMap) => void; className?: string; bounds?: [[number, number], [number, number]] }) {
  const el = useRef<HTMLDivElement>(null)
  const ready = useRef(onReady)
  useEffect(() => {
    ready.current = onReady
  })
  useEffect(() => {
    if (!el.current) return
    const m = new maplibregl.Map({
      container: el.current,
      style: STYLE,
      bounds: bounds ?? [
        [119.9, 21.85],
        [122.1, 25.35],
      ],
      fitBoundsOptions: { padding: 24 },
      attributionControl: { compact: true },
      maxBounds: [
        [117.5, 20.5],
        [124.5, 27],
      ],
    })
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    m.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: false }, trackUserLocation: false }), 'top-right')
    let done = false
    const go = () => {
      if (done || !m.isStyleLoaded()) return
      done = true
      ready.current(m)
    }
    m.on('style.load', go)
    m.on('load', go)
    return () => m.remove()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return <div ref={el} className={className} role="region" aria-label="地圖" />
}

import { useEffect, useRef, useState } from 'react'
import type { Map as MLMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Crosshair } from 'lucide-react'
import { hasWebGL, provider } from '../services/tiles'

/** 選位置：拖動地圖讓中央十字對準地點。沒有 WebGL 時改用經緯度輸入。 */
export default function PlacePicker({ value, onChange }: { value: { lat: number; lon: number }; onChange: (v: { lat: number; lon: number }) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MLMap | null>(null)
  const [noMap, setNoMap] = useState(() => !hasWebGL())
  const cb = useRef(onChange)
  cb.current = onChange

  useEffect(() => {
    if (noMap || !box.current) return
    let disposed = false
    void (async () => {
      const ml = await import('maplibre-gl')
      if (disposed || !box.current) return
      ml.setWorkerUrl(workerUrl)
      try {
        const m = new ml.Map({ container: box.current, style: provider().style, center: [value.lon, value.lat], zoom: 15, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false })
        m.touchZoomRotate.disableRotation()
        m.on('moveend', () => {
          const c = m.getCenter()
          cb.current({ lat: +c.lat.toFixed(6), lon: +c.lng.toFixed(6) })
        })
        map.current = m
      } catch {
        setNoMap(true)
      }
    })()
    return () => {
      disposed = true
      map.current?.remove()
      map.current = null
    }
    // 只在建立時用初始位置；之後由 recenter 控制
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noMap])

  // 外部改變位置（例如按「用目前位置」）時移動地圖
  useEffect(() => {
    const m = map.current
    if (!m) return
    const c = m.getCenter()
    if (Math.abs(c.lat - value.lat) > 1e-5 || Math.abs(c.lng - value.lon) > 1e-5) m.jumpTo({ center: [value.lon, value.lat] })
  }, [value.lat, value.lon])

  return (
    <div>
      {!noMap && (
        <div className="relative mt-2 h-60 overflow-hidden rounded-2xl bg-ocean/10">
          <div ref={box} className="h-full w-full" aria-label="選擇地標位置的地圖" />
          <Crosshair size={34} strokeWidth={2.5} className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-sunset drop-shadow" aria-hidden />
        </div>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="text-xs font-bold text-muted">
          緯度
          <input inputMode="decimal" aria-label="緯度" value={value.lat} onChange={(e) => Number.isFinite(+e.target.value) && onChange({ ...value, lat: +e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-black/10 bg-white px-2 text-sm text-ink" />
        </label>
        <label className="text-xs font-bold text-muted">
          經度
          <input inputMode="decimal" aria-label="經度" value={value.lon} onChange={(e) => Number.isFinite(+e.target.value) && onChange({ ...value, lon: +e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-black/10 bg-white px-2 text-sm text-ink" />
        </label>
      </div>
    </div>
  )
}

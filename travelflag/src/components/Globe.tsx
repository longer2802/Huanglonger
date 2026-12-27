import { useEffect, useRef, useState } from 'react'
import type { GeoJSONSource, Map as MLMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// MapLibre 6 的背景執行緒是獨立的 ES module 檔案，需要明確指定網址
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { flagCanvas } from '../flags/render'
import type { Flag } from '../flags/model'
import type { Visit } from '../lib/types'
import { hasWebGL, provider } from '../services/tiles'

export interface GlobeHandle {
  flyHome: () => void
  flyTo: (lat: number, lon: number, zoom?: number) => void
  setProjection: (p: 'globe' | 'mercator') => void
}

interface Props {
  visits: Visit[]
  flags: Record<string, Flag>
  assets: Record<string, string>
  me?: { lat: number; lon: number; accuracy: number; simulated?: boolean } | null
  projection: 'globe' | 'mercator'
  onSelect: (visitIds: string[]) => void
  onReady?: (h: GlobeHandle) => void
  onFail?: (reason: string) => void
}

const HOME = { center: [121, 23.6] as [number, number], get zoom() { return innerWidth < 520 ? 0.9 : 1.6 } }
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * 3D 地球：MapLibre globe 投影＋OpenFreeMap 向量圖資。
 * 旗幟用 GeoJSON symbol 圖層（內建 cluster 聚合）；globe 模式下背面的符號由 MapLibre 自動遮蔽。
 */
export default function Globe({ visits, flags, assets, me, projection, onSelect, onReady, onFail }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MLMap | null>(null)
  const meMarker = useRef<Marker | null>(null)
  const loaded = useRef(false)
  const [err, setErr] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const images = useRef(new Set<string>())
  const selectRef = useRef(onSelect)
  const updateRef = useRef<(() => Promise<void>) | null>(null)
  selectRef.current = onSelect

  useEffect(() => {
    if (!box.current) return
    if (!hasWebGL()) {
      setErr('這台裝置不支援 WebGL，無法顯示 3D 地球')
      onFail?.('webgl')
      return
    }
    let disposed = false
    let rotating = !reduced()
    let resumeTimer: ReturnType<typeof setTimeout> | undefined
    let raf = 0
    void (async () => {
      const ml = await import('maplibre-gl')
      if (disposed || !box.current) return
      ml.setWorkerUrl(workerUrl)
      let m: MLMap
      try {
        m = new ml.Map({
          container: box.current,
          style: provider().style,
          center: HOME.center,
          zoom: HOME.zoom,
          minZoom: 0.3,
          attributionControl: { compact: true },
          maxPitch: 60,
          renderWorldCopies: false,
          canvasContextAttributes: { antialias: true },
        })
      } catch (e) {
        setErr('地圖初始化失敗：' + (e as Error).message)
        onFail?.('init')
        return
      }
      map.current = m
      m.on('error', (e) => {
        const msg = (e.error as Error | undefined)?.message ?? ''
        if (/Failed to fetch|NetworkError|style/i.test(msg) && !loaded.current) setErr('地圖圖資載入失敗，請檢查網路連線')
      })
      m.on('style.load', () => {
        m.setProjection({ type: projection })
        m.setSky({ 'sky-color': '#102D46', 'horizon-color': '#26766B', 'fog-color': '#102D46', 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] } as never)
      })
      m.on('load', () => {
        loaded.current = true
        setErr(null)
        m.addSource('visits', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, cluster: true, clusterRadius: 46, clusterMaxZoom: 14 })
        m.addLayer({ id: 'clusters', type: 'circle', source: 'visits', filter: ['has', 'point_count'], paint: { 'circle-color': '#F28C52', 'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 26], 'circle-stroke-width': 3, 'circle-stroke-color': '#F7F6F2' } })
        m.addLayer({ id: 'cluster-count', type: 'symbol', source: 'visits', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 13, 'text-font': ['Noto Sans Bold'] }, paint: { 'text-color': '#102D46' } })
        m.addLayer({ id: 'flags', type: 'symbol', source: 'visits', filter: ['!', ['has', 'point_count']], // 旗圖 360×300（pixelRatio 2 → 180×150）；旗桿底部在 (14,135)，對齊到景點座標
          layout: { 'icon-image': ['get', 'img'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 0, 0.26, 6, 0.34, 14, 0.42], 'icon-anchor': 'top-left', 'icon-offset': [-14, -135], 'icon-allow-overlap': true } })
        m.on('click', 'clusters', async (e) => {
          const f = e.features?.[0]
          if (!f) return
          const src = m.getSource('visits') as GeoJSONSource
          const id = f.properties.cluster_id as number
          const z = await src.getClusterExpansionZoom(id)
          if (z > 14) {
            const leaves = await src.getClusterLeaves(id, 50, 0)
            selectRef.current(leaves.map((l) => String(l.properties?.id)))
          } else m.easeTo({ center: (f.geometry as { coordinates: [number, number] }).coordinates, zoom: z + 0.5 })
        })
        m.on('click', 'flags', (e) => {
          const ids = (e.features ?? []).map((f) => String(f.properties.id))
          if (ids.length) selectRef.current(ids)
        })
        for (const l of ['clusters', 'flags']) {
          m.on('mouseenter', l, () => (m.getCanvas().style.cursor = 'pointer'))
          m.on('mouseleave', l, () => (m.getCanvas().style.cursor = ''))
        }
        updateRef.current?.()
        setReady(true)
        onReady?.({
          flyHome: () => m.flyTo({ center: HOME.center, zoom: HOME.zoom, pitch: 0, bearing: 0, duration: reduced() ? 0 : 1600 }),
          flyTo: (lat, lon, zoom = 14) => m.flyTo({ center: [lon, lat], zoom, duration: reduced() ? 0 : 2200, essential: false }),
          setProjection: (p) => m.setProjection({ type: p }),
        })
      })
      // 自動緩慢旋轉：使用者操作時停止，8 秒後恢復；縮放到 3 以上不轉
      const stop = () => {
        rotating = false
        clearTimeout(resumeTimer)
        resumeTimer = setTimeout(() => (rotating = !reduced()), 8000)
      }
      for (const ev of ['mousedown', 'touchstart', 'wheel', 'dragstart'] as const) m.on(ev, stop)
      let last = performance.now()
      const tick = (t: number) => {
        const dt = t - last
        last = t
        if (rotating && loaded.current && m.getZoom() < 3 && !m.isMoving() && document.visibilityState === 'visible') {
          const c = m.getCenter()
          m.jumpTo({ center: [c.lng + dt * 0.002, c.lat] })
        }
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    })()
    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      clearTimeout(resumeTimer)
      map.current?.remove()
      map.current = null
      loaded.current = false
      images.current.clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const m = map.current
    if (m && loaded.current) m.setProjection({ type: projection })
  }, [projection])

  // 旗幟資料：每種旗幟產生一張圖（canvas → addImage）
  useEffect(() => {
    let cancelled = false
    const update = async () => {
      const m = map.current
      if (!m || !loaded.current) return
      const need = [...new Set(visits.map((v) => v.flagId))]
      for (const id of need) {
        const key = `flag-${id}-${flags[id]?.updatedAt ?? 0}`
        if (images.current.has(key) || !flags[id]) continue
        try {
          const c = await flagCanvas(flags[id].design, assets, 1)
          if (cancelled || !map.current) return
          const ctx = c.getContext('2d')!
          if (!m.hasImage(key)) m.addImage(key, ctx.getImageData(0, 0, c.width, c.height), { pixelRatio: 2 })
          images.current.add(key)
        } catch {
          /* 單一旗幟渲染失敗不影響其他 */
        }
      }
      const src = m.getSource('visits') as GeoJSONSource | undefined
      src?.setData({
        type: 'FeatureCollection',
        features: visits.map((v) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [v.longitude, v.latitude] },
          properties: { id: v.id, img: flags[v.flagId] ? `flag-${v.flagId}-${flags[v.flagId].updatedAt}` : '' },
        })),
      })
    }
    updateRef.current = update
    if (loaded.current) void update()
    return () => {
      cancelled = true
    }
  }, [visits, flags, assets])

  // 目前位置
  useEffect(() => {
    const m = map.current
    if (!m) return
    void (async () => {
      const ml = await import('maplibre-gl')
      if (!me) {
        meMarker.current?.remove()
        meMarker.current = null
        return
      }
      if (!meMarker.current) {
        const el = document.createElement('div')
        el.className = 'me-dot'
        el.setAttribute('aria-label', '我的位置')
        meMarker.current = new ml.Marker({ element: el, opacityWhenCovered: '0' }).setLngLat([me.lon, me.lat]).addTo(m)
      }
      meMarker.current.setLngLat([me.lon, me.lat])
      meMarker.current.getElement().classList.toggle('sim', !!me.simulated)
    })()
  }, [me, ready])

  return (
    <div className="absolute inset-0">
      <div ref={box} className="stars h-full w-full" role="application" aria-label="3D 旅行地球，可拖曳旋轉與縮放" data-testid="globe" />
      {err && (
        <div className="absolute inset-x-4 top-24 z-10 rounded-2xl bg-white/95 p-4 text-sm text-ocean shadow-lg" role="alert">
          {err}
        </div>
      )}
    </div>
  )
}

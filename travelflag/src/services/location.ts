import { distance } from '../lib/geo'
import { useApp, type GeoError } from '../store/app'
import { nearby, type Wiki } from './attractions'

/**
 * 定位服務：
 * - locateOnce：getCurrentPosition（使用者按「定位」時）
 * - startGuide / stopGuide：使用者開啟「行動導遊模式」才 watchPosition；離開前景自動暫停
 * - 不記錄移動軌跡，只保留目前位置在記憶體
 */
let watchId: number | null = null
let resumeOnVisible = false

const errKind = (e: GeolocationPositionError): GeoError => (e.code === 1 ? 'denied' : e.code === 3 ? 'timeout' : 'unavailable')

export function locateOnce(): Promise<boolean> {
  const app = useApp.getState()
  if (!('geolocation' in navigator)) {
    app.set({ geoError: 'unsupported' })
    return Promise.resolve(false)
  }
  app.set({ locating: true })
  return new Promise((res) => {
    navigator.geolocation.getCurrentPosition(
      (p) => {
        useApp.getState().set({ locating: false, simSpot: null })
        useApp.getState().setPosition({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, at: p.timestamp || Date.now() })
        res(true)
      },
      (e) => {
        useApp.getState().set({ locating: false, geoError: errKind(e) })
        res(false)
      },
      { enableHighAccuracy: !useApp.getState().settings.batterySaver, timeout: 15000, maximumAge: 30000 },
    )
  })
}

export function startGuide() {
  const app = useApp.getState()
  if (!('geolocation' in navigator)) return app.set({ geoError: 'unsupported' })
  stopWatch()
  app.set({ guideMode: true, simSpot: null })
  const saver = app.settings.batterySaver
  watchId = navigator.geolocation.watchPosition(
    (p) => useApp.getState().setPosition({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, at: p.timestamp || Date.now() }),
    (e) => useApp.getState().set({ geoError: errKind(e) }),
    // 省電模式：關閉高精準度並允許較舊的位置
    { enableHighAccuracy: !saver, maximumAge: saver ? 60000 : 10000, timeout: 20000 },
  )
}

function stopWatch() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId)
  watchId = null
}

export function stopGuide() {
  stopWatch()
  useApp.getState().set({ guideMode: false })
}

/** App 進入背景時停止定位（iOS PWA 背景定位本來就不可靠，也省電） */
export function installVisibilityHandler() {
  document.addEventListener('visibilitychange', () => {
    const s = useApp.getState()
    if (document.hidden && s.guideMode) {
      resumeOnVisible = true
      stopWatch()
    } else if (!document.hidden && resumeOnVisible) {
      resumeOnVisible = false
      if (useApp.getState().guideMode) startGuide()
    }
  })
}

/** 模擬定位（開發者）：位置標示為模擬，仍然查詢真實景點 API */
export function simulate(lat: number, lon: number, name: string) {
  stopWatch()
  useApp.getState().set({ simSpot: name, guideMode: false, arrival: { inside: {}, notifiedAt: {} } })
  useApp.getState().setPosition({ lat, lon, accuracy: 10, at: Date.now(), simulated: true })
}

let ctl: AbortController | null = null
let debounce: ReturnType<typeof setTimeout> | undefined

/**
 * 依位置更新附近景點：移動距離小於 max(150m, 範圍/3) 且 10 分鐘內不重新查詢（不要每次 GPS 微小變動都打 API）。
 */
export function refreshNearby(force = false, wiki: Wiki = 'zh') {
  clearTimeout(debounce)
  debounce = setTimeout(() => void doRefresh(force, wiki), force ? 0 : 600)
}

async function doRefresh(force: boolean, wiki: Wiki) {
  const s = useApp.getState()
  const p = s.position
  if (!p) return
  const radius = Math.max(s.settings.radius * 2.5, 1000)
  const last = s.nearbyAt
  if (!force && last && last.radius >= radius && Date.now() - last.at < 600000 && distance(p.lat, p.lon, last.lat, last.lon) < Math.max(150, radius / 3)) {
    // 位置沒變多少：只重新計算距離
    useApp.getState().setNearby(
      s.nearby.map((a) => ({ ...a, distance: distance(p.lat, p.lon, a.lat, a.lon) })).sort((x, y) => (x.distance ?? 0) - (y.distance ?? 0) || y.score - x.score),
      last,
    )
    return
  }
  ctl?.abort()
  ctl = new AbortController()
  useApp.getState().set({ nearbyStatus: 'loading' })
  try {
    const r = await nearby(p.lat, p.lon, radius, wiki, ctl.signal)
    useApp.getState().setNearby(r.items, { lat: p.lat, lon: p.lon, at: Date.now(), radius })
  } catch (e) {
    if ((e as Error).name === 'AbortError') return
    useApp.getState().set({ nearbyStatus: 'error', nearbyError: (e as Error).message })
  }
}

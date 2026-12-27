import { create } from 'zustand'
import { db, getKV, setKV } from '../lib/db'
import type { Attraction, Lang } from '../lib/types'
import { COOLDOWN_MS, emptyArrival, step, type ArrivalState } from '../services/arrival'
import type { GuideLength } from '../services/guide'

export interface Position {
  lat: number
  lon: number
  accuracy: number
  at: number
  simulated?: boolean
}

export interface Settings {
  radius: number
  guideLang: Lang
  uiLang: Lang
  guideLength: GuideLength
  rate: number
  voiceURI?: string
  batterySaver: boolean
}

export const DEFAULT_SETTINGS: Settings = { radius: 200, guideLang: 'zh-TW', uiLang: 'zh-TW', guideLength: 'standard', rate: 1, batterySaver: false }

export type GeoError = 'denied' | 'unavailable' | 'timeout' | 'unsupported' | null

interface State {
  settings: Settings
  position: Position | null
  geoError: GeoError
  locating: boolean
  guideMode: boolean
  simSpot: string | null
  nearby: Attraction[]
  nearbyStatus: 'idle' | 'loading' | 'ok' | 'error'
  nearbyError?: string
  nearbyAt?: { lat: number; lon: number; at: number; radius: number }
  arrival: ArrivalState
  arrived: (Attraction & { distance: number })[]
  lowAccuracy: boolean
  selected: Attraction | null
  toast: { text: string; kind: 'info' | 'error' | 'ok'; id: number } | null
  user: { uid: string; email?: string | null; name?: string | null; photo?: string | null } | null
  syncState: 'off' | 'idle' | 'syncing' | 'error' | 'offline'
  syncError?: string
  set: (p: Partial<State>) => void
  setSettings: (p: Partial<Settings>) => void
  notify: (text: string, kind?: 'info' | 'error' | 'ok') => void
  setPosition: (p: Position) => void
  setNearby: (list: Attraction[], at: State['nearbyAt']) => void
  dismissArrival: () => void
}

export const useApp = create<State>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  position: null,
  geoError: null,
  locating: false,
  guideMode: false,
  simSpot: null,
  nearby: [],
  nearbyStatus: 'idle',
  arrival: emptyArrival(),
  arrived: [],
  lowAccuracy: false,
  selected: null,
  toast: null,
  user: null,
  syncState: 'off',
  set: (p) => set(p),
  setSettings: (p) => {
    const settings = { ...get().settings, ...p }
    set({ settings })
    void setKV('settings', settings)
  },
  notify: (text, kind = 'info') => set({ toast: { text, kind, id: Date.now() } }),
  setPosition: (p) => {
    set({ position: p, geoError: null })
    runArrival()
  },
  setNearby: (list, at) => {
    set({ nearby: list, nearbyAt: at, nearbyStatus: 'ok', nearbyError: undefined })
    runArrival()
  },
  dismissArrival: () => set({ arrived: [] }),
}))

/** 只在「行動導遊模式」或模擬時判定抵達 */
function runArrival() {
  const s = useApp.getState()
  if (!s.position || (!s.guideMode && !s.position.simulated) || !s.nearby.length) return
  const r = step(s.arrival, s.position, s.nearby, { radius: s.settings.radius, cooldownMs: COOLDOWN_MS })
  useApp.setState({ arrival: r.state, lowAccuracy: r.lowAccuracy, ...(r.arrived.length ? { arrived: r.arrived } : {}) })
  void setKV('arrival', { inside: {}, notifiedAt: r.state.notifiedAt })
}

export async function loadSettings() {
  const s = await getKV<Settings>('settings')
  const a = await getKV<ArrivalState>('arrival')
  useApp.setState({ settings: { ...DEFAULT_SETTINGS, ...s }, arrival: a ? { inside: {}, notifiedAt: a.notifiedAt ?? {} } : emptyArrival() })
  void db
}

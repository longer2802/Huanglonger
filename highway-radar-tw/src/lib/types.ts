import type { SpeedSource } from './graph/router'
import type { LatLon } from './navlinks'

export type LiveState = 'live' | 'recent' | 'stale' | 'error' | 'not-configured'
export interface LiveStatus {
  state: LiveState
  message: string
  updatedAt?: number
  sections?: number
  matchedEdges?: number
}
export interface Confidence {
  level: 'high' | 'medium' | 'low'
  reasons: string[]
}
export interface SegmentOut {
  road: string
  isRamp: boolean
  from?: string
  to?: string
  km: number
  min: number
  freeMin: number
  avgKmh: number
  slowestKmh: number
  enterAt: number
  source: SpeedSource
  /** 這一段的路線座標（依行進方向，[經度, 緯度]），用來找沿途監視器 */
  line?: [number, number][]
}
export interface RouteOut {
  id: string
  label: string
  strategy: string
  departAt: number
  arriveAt: number
  totalMin: number
  freewayMin: number
  delayMin: number
  accessMin: number
  egressMin: number
  accessSource: 'osrm' | 'straight-line'
  lengthKm: number
  extraKm: number
  congestedKm: number
  roads: string[]
  transfers: { at: string; from: string; to: string; lat: number; lon: number }[]
  entry: LatLon & { name?: string }
  exit: LatLon & { name?: string }
  segments: SegmentOut[]
  coverage: Record<SpeedSource, number>
  confidence: Confidence
  geometry: [number, number][]
  nav: { google: string; apple: string; waypoints: number }
  /** 沿途仍可通行但要注意的管制（車道封閉、已符合高乘載） */
  alerts?: string[]
}
export interface PlanResult {
  origin: LatLon
  dest: LatLon
  departAt: number
  generatedAt: number
  live: LiveStatus
  recommendId: string
  reason: string
  savingVsSimplestMin: number
  routes: RouteOut[]
  notes: string[]
  graphBuiltAt: string
  /** 是否以「車上 3 人以上」規劃 */
  hov?: boolean
  /** 開車中重新規劃：目前所在的國道／快速公路 */
  startOnRoad?: string
  controls?: { ok: boolean; active: number; avoided: string[]; message: string }
}

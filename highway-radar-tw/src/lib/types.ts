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
}

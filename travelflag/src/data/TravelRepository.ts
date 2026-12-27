import type { Flag, FlagAsset } from '../flags/model'
import type { Favorite, GuideHistory, Visit, VisitPhoto } from '../lib/types'
import type { VisitPatch } from '../lib/repo'

/**
 * 旅行資料存取介面。畫面只依賴這個介面，不直接依賴 IndexedDB 或 Firestore。
 * - 第一階段：LocalTravelRepository（IndexedDB，離線可用）
 * - 第二階段：FirebaseTravelRepository（本機優先寫入＋Firestore 同步）
 */
export interface TravelRepository {
  readonly kind: 'local' | 'firebase'
  listFlags(): Promise<Flag[]>
  getFlag(id: string): Promise<Flag | undefined>
  saveFlag(f: Flag): Promise<Flag>
  deleteFlag(id: string): Promise<void>
  saveAsset(a: FlagAsset): Promise<void>
  listVisits(): Promise<Visit[]>
  getVisit(id: string): Promise<Visit | undefined>
  addVisit(v: Omit<Visit, 'id' | 'createdAt' | 'updatedAt' | 'schemaVersion'>): Promise<Visit>
  updateVisit(id: string, patch: VisitPatch): Promise<void>
  deleteVisit(id: string): Promise<void>
  listPhotos(visitId: string): Promise<VisitPhoto[]>
  listFavorites(): Promise<Favorite[]>
  listHistory(): Promise<GuideHistory[]>
}

/** 同步服務介面：本機模式下是「關閉」的空實作，不會載入 Firebase SDK */
export interface SyncService {
  readonly enabled: boolean
  /** 啟動（監聽登入狀態、上線事件） */
  start(onUser?: () => void): void
  /** 盡快把待上傳的變更送出 */
  kick(): void
  pending(): Promise<number>
}

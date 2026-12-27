import { LocalTravelRepository } from './LocalTravelRepository'
import type { TravelRepository } from './TravelRepository'

/**
 * 第二階段：本機優先（離線可用）＋雲端同步。
 * 每次寫入先存 IndexedDB，再排入 outbox；登入後由 SyncService（src/lib/sync.ts）上傳到
 * Firestore users/{uid}/…，並以 updatedAt 新的覆蓋舊的處理衝突。
 * 因此讀寫介面與本機版相同，差別只在資料空間（u_<uid>）與同步佇列。
 */
export const FirebaseTravelRepository: TravelRepository = { ...LocalTravelRepository, kind: 'firebase' }

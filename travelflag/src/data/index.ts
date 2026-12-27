import { firebaseConfigured } from '../lib/firebase'
import { FirebaseTravelRepository } from './FirebaseTravelRepository'
import { LocalTravelRepository } from './LocalTravelRepository'

export type { TravelRepository, SyncService } from './TravelRepository'
export { syncService } from './sync'

/** 依環境變數選擇資料層：VITE_ENABLE_FIREBASE=1 且設定完整才啟用雲端 */
export const travelRepository = firebaseConfigured ? FirebaseTravelRepository : LocalTravelRepository

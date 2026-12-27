import { firebaseConfigured } from '../lib/firebase'
import type { SyncService } from './TravelRepository'

/** 本機模式：什麼都不做（不載入 Firebase SDK、不會出現初始化錯誤） */
const NoopSync: SyncService = { enabled: false, start() {}, kick() {}, pending: async () => 0 }

/** Firebase 模式：延遲載入同步模組，避免本機模式下載 Firebase 程式碼 */
const FirebaseSync: SyncService = {
  enabled: true,
  start(onUser) {
    void import('../lib/sync').then((m) => m.initAuth(onUser))
  },
  kick() {
    void import('../lib/sync').then((m) => m.kick())
  },
  pending: () => import('../lib/sync').then((m) => m.pendingCount()),
}

export const syncService: SyncService = firebaseConfigured ? FirebaseSync : NoopSync

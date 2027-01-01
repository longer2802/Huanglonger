import type { WeekHours } from './time'

export type Role = 'admin' | 'staff' | 'display'
export type EventType = 'next' | 'specific' | 'recall' | 'previous'
export type EventStatus = 'pending' | 'playing' | 'completed' | 'cancelled' | 'failed'

export interface CallEvent {
  eventId: string
  storeId: string
  businessDate: string
  cycle: number
  sequence: number
  number: number
  type: EventType
  createdAt: number
  createdBy: string
  status: EventStatus
  startedAt?: number | null
  completedAt?: number | null
  retryCount: number
  /** 接手播放的裝置 */
  playedBy?: string | null
  /** 已收到（顯示端收到事件的時間） */
  receivedAt?: number | null
  /** failed／cancelled 的原因 */
  reason?: string | null
}

/** 叫號計數器（Transaction 目標） */
export interface CounterState {
  businessDate: string
  /** 全店流水序號，永不歸零，事件依此排序 */
  lastSeq: number
  /** 連續叫號計數器（下一號從這裡往後找） */
  lastNumber: number
  /** 每日重新開始（重置）就加一；同一營業日的號碼以 cycle 區分 */
  cycle: number
  /** 本輪已叫出的號碼 */
  called?: Record<string, true> | null
  /** 本輪起始號碼 */
  startNumber: number
  open: boolean
  paused: boolean
  pausedAt?: number | null
  resumedAt?: number | null
  updatedAt: number
}

export interface PendingPickup {
  number: number
  cycle: number
  firstCalledAt: number
  lastCalledAt: number
  recallCount: number
  status: 'waiting' | 'picked'
  pickedAt?: number | null
}

export interface VoiceSettings {
  mode: 'tts' | 'recorded'
  /** 錄音模式使用的語音包；'random' = 每次隨機 */
  packId: string
  voiceURI: string
  rate: number
  pitch: number
  volume: number
  repeat: number
  intervalMs: number
  chime: boolean
  template: string
}

export interface AdSettings {
  enabled: boolean
  idleSec: number
  slideSec: number
}

export interface StoreSettings {
  storeName: string
  brand: string
  slogan: string
  hours: WeekHours
  startNumber: number
  /** 指定叫號是否更新連續計數器 */
  specificUpdatesCounter: boolean
  warnMin: number
  alertMin: number
  /** 超過這個時間還沒播的叫號不再播（避免斷線恢復後大量播報） */
  staleSec: number
  voice: VoiceSettings
  ads: AdSettings
  logoDataUrl?: string | null
  /** 店家已完成初始登錄（店名、標語、Logo） */
  setupDone?: boolean
  /** 顧客「現在叫號」頁排版（存在店家設定，連結參數由它產生） */
  nowLayout?: import('./nowLayout').NowLayout
  /** 電視看板的文字、配色、大小與輪播訊息 */
  displayText?: Partial<import('./screenText').DisplayText>
}

export interface DisplayDevice {
  deviceId: string
  uid: string
  name: string
  online: boolean
  lastSeen: number
  audio: 'unlocked' | 'locked' | 'blocked' | 'unsupported'
  speech: 'ok' | 'missing' | 'unsupported'
  speaking: boolean
  shownNumber?: number | null
}

export interface PrimaryLease {
  deviceId: string
  uid: string
  heartbeatAt: number
}

export interface PairingRequest {
  uid: string
  deviceName: string
  createdAt: number
  expiresAt: number
}

export interface Member {
  role: Role
  name: string
  addedAt: number
}

export interface PublicBoard {
  storeName: string
  current: number | null
  waiting: number[]
  updatedAt: number
  open: boolean
}

export interface AdSlide {
  id: string
  title: string
  dataUrl: string
  order: number
}

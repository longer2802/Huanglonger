export type Lang = 'zh-TW' | 'en-US' | 'ja-JP' | 'ko-KR'
export const GUIDE_LANGS: { code: Lang; wiki: 'zh' | 'en' | 'ja' | 'ko'; label: string; short: string }[] = [
  { code: 'zh-TW', wiki: 'zh', label: '繁體中文', short: '中' },
  { code: 'en-US', wiki: 'en', label: 'English', short: 'EN' },
  { code: 'ja-JP', wiki: 'ja', label: '日本語', short: '日' },
  { code: 'ko-KR', wiki: 'ko', label: '한국어', short: '韓' },
]
/** 架構預留：之後加入只要補上 wiki 語言代碼 */
export const FUTURE_LANGS = ['fr-FR', 'es-ES', 'de-DE', 'it-IT'] as const

export type AttractionKind =
  | 'heritage' | 'historic' | 'temple' | 'shrine' | 'church' | 'castle' | 'museum' | 'gallery' | 'building'
  | 'park' | 'mountain' | 'lake' | 'coast' | 'landmark' | 'nature' | 'district' | 'other'
  /** 使用者自建：自己的家 */
  | 'home'

export interface Attraction {
  /** 有 Wikidata 時是 QID，否則是 wiki:<lang>:<pageid> */
  id: string
  qid?: string
  title: string // 依偏好語言的標題
  titles: Partial<Record<'zh' | 'en' | 'ja' | 'ko' | string, string>> // sitelinks
  localTitle?: string // 當地語言原名
  lat: number
  lon: number
  distance?: number // 公尺
  kinds: AttractionKind[]
  score: number
  sitelinkCount: number
  description?: string
  countryQid?: string
  countryCode?: string
  adminQid?: string
  thumbnail?: string
  /** Wikidata P18 主要圖片（Commons 檔名） */
  image?: string
  /** 大型景點（公園、城堡）允許的有效範圍 */
  radius?: number
  source: { lang: string; pageid: number; url: string }
  /** 地址（OpenStreetMap） */
  address?: string
  /** 來自 OpenStreetMap 的地點（沒有維基條目） */
  osm?: { url: string; countryCode?: string; country?: string; city?: string }
  /** 使用者自建地標 */
  custom?: { placeId: string; countryCode?: string; countryName?: string; city?: string }
}

/** 使用者自建地標（本機；不上傳雲端，包含在 JSON 備份） */
export interface CustomPlace {
  id: string
  name: string
  lat: number
  lon: number
  kind: AttractionKind
  countryCode?: string
  countryName?: string
  city?: string
  note?: string
  address?: string
  /** 使用者上傳的照片（壓縮後 data URL） */
  photo?: string
  photoWidth?: number
  photoHeight?: number
  createdAt: number
  updatedAt: number
  schemaVersion: number
  deleted?: boolean
}

export type Mood = 'happy' | 'amazed' | 'relaxed' | 'moved' | 'tired' | 'excited'
export type VisitType = 'gps' | 'manual' | 'custom'

export interface Visit {
  id: string
  attractionId: string
  wikidataQid?: string
  attractionName: string
  localName?: string
  countryCode?: string
  countryName?: string
  adminRegion?: string
  city?: string
  continent?: string
  latitude: number
  longitude: number
  flagId: string
  visitedAt: number
  localDate: string // YYYY-MM-DD
  timeZone: string
  createdAt: number
  updatedAt: number
  note?: string
  mood?: Mood
  visitType: VisitType
  sourceUrl?: string
  kinds?: AttractionKind[]
  accuracy?: number
  photoLocal?: boolean
  /** 評分 1～5 */
  rating?: number
  schemaVersion: number
  deleted?: boolean
}

/** 旅行照片（第一階段只存在本機 IndexedDB；第二階段改存 Firebase Storage） */
export interface VisitPhoto {
  id: string
  visitId: string
  dataUrl: string
  width: number
  height: number
  bytes: number
  takenAt?: number
  createdAt: number
  updatedAt: number
  schemaVersion: number
  deleted?: boolean
}

export interface Favorite {
  id: string
  attractionId: string
  title: string
  latitude: number
  longitude: number
  lang?: string
  sourceUrl?: string
  createdAt: number
  updatedAt: number
  schemaVersion: number
  deleted?: boolean
}

export interface GuideHistory {
  id: string
  attractionId: string
  title: string
  lang: string
  length?: string
  listenedAt: number
  createdAt: number
  updatedAt: number
  schemaVersion: number
}

export const SCHEMA_VERSION = 1

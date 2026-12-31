import { DEFAULT_HOURS } from './time'
import { DEFAULT_TEMPLATE } from './numerals'
import type { StoreSettings } from './types'

export const STORE_ID = 'egg-grove'

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: '艾格森蛋餅',
  brand: 'Egg Grove',
  slogan: '小森林的早安，森間的蛋香日常',
  hours: DEFAULT_HOURS,
  startNumber: 1,
  specificUpdatesCounter: false,
  warnMin: 3,
  alertMin: 5,
  staleSec: 180,
  voice: { mode: 'tts', packId: '', voiceURI: '', rate: 0.95, pitch: 1, volume: 1, repeat: 2, intervalMs: 800, chime: true, template: DEFAULT_TEMPLATE },
  ads: { enabled: false, idleSec: 90, slideSec: 8 },
  logoDataUrl: null,
}

/** 合併使用者設定與預設值（缺欄位時補預設） */
export function withDefaults(s: Partial<StoreSettings> | null | undefined): StoreSettings {
  const v = s ?? {}
  return {
    ...DEFAULT_SETTINGS,
    ...v,
    hours: v.hours && v.hours.length === 7 ? v.hours : DEFAULT_SETTINGS.hours,
    voice: { ...DEFAULT_SETTINGS.voice, ...(v.voice ?? {}) },
    ads: { ...DEFAULT_SETTINGS.ads, ...(v.ads ?? {}) },
  }
}

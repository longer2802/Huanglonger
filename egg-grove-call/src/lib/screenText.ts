/** 看板與顧客叫號頁的可自訂文字、配色與變化 */
export type ThemeId = 'forest' | 'sunny' | 'night' | 'berry' | 'ocean'
export type ThemeChoice = ThemeId | 'random'

export const THEMES: Record<ThemeId, { name: string; vars: Record<string, string> }> = {
  forest: { name: '森林綠', vars: { '--color-cream': '#FFF9EE', '--color-forest': '#214E3B', '--color-leaf': '#47745B', '--color-mist': '#EEF2EC', '--color-ink': '#27332D', '--egc-panel': 'rgba(255,255,255,.8)' } },
  sunny: { name: '暖陽黃', vars: { '--color-cream': '#FFF3D1', '--color-forest': '#7A3E00', '--color-leaf': '#B0641A', '--color-mist': '#FFE3A3', '--color-ink': '#4A2A08', '--egc-panel': 'rgba(255,255,255,.7)' } },
  night: { name: '夜間深色', vars: { '--color-cream': '#13241C', '--color-forest': '#F6C453', '--color-leaf': '#A9D3B8', '--color-mist': '#24402F', '--color-ink': '#E8EFE9', '--egc-panel': 'rgba(255,255,255,.08)' } },
  berry: { name: '莓果粉', vars: { '--color-cream': '#FFF0F2', '--color-forest': '#8A2C44', '--color-leaf': '#B5536C', '--color-mist': '#FAD9E0', '--color-ink': '#3F1620', '--egc-panel': 'rgba(255,255,255,.75)' } },
  ocean: { name: '海洋藍', vars: { '--color-cream': '#EEF6FB', '--color-forest': '#1B4F72', '--color-leaf': '#3D7EA6', '--color-mist': '#D5E8F4', '--color-ink': '#152A38', '--egc-panel': 'rgba(255,255,255,.8)' } },
}
export const THEME_IDS = Object.keys(THEMES) as ThemeId[]

/** 依號碼挑一個（同一個號碼在每台裝置都挑到一樣的，不會各說各話） */
export function pick<T>(list: readonly T[], seed: number): T | undefined {
  if (!list.length) return undefined
  const h = Math.abs(Math.imul(seed + 1, 2654435761) | 0)
  return list[h % list.length]
}

export function themeVars(choice: ThemeChoice, seed: number): Record<string, string> {
  const id = choice === 'random' ? pick(THEME_IDS, seed) ?? 'forest' : choice in THEMES ? choice : 'forest'
  return THEMES[id].vars
}

/** 一行一個，去掉空白行，限制長度與數量 */
export function lines(s: string, max = 10, len = 40): string[] {
  return s.split('\n').map((x) => x.trim().slice(0, len)).filter(Boolean).slice(0, max)
}

export interface DisplayText {
  /** 叫號時的標題，多個會每次叫號隨機換一個 */
  callLabels: string[]
  idleLabel: string
  closedLabel: string
  waitingLabel: string
  /** 輪播訊息（例如今日新品、公告），空的就不顯示 */
  messages: string[]
  rotateSec: number
  theme: ThemeChoice
  labelSize: number
  numberSize: number
  waitingSize: number
  messageSize: number
  showSlogan: boolean
  showClock: boolean
}

export const DISPLAY_TEXT_DEFAULT: DisplayText = {
  callLabels: ['請取餐'], idleLabel: '歡迎光臨', closedLabel: '準備中', waitingLabel: '待取餐',
  messages: [], rotateSec: 8, theme: 'forest',
  labelSize: 100, numberSize: 100, waitingSize: 100, messageSize: 100, showSlogan: true, showClock: true,
}

const rng = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.round(Math.min(hi, Math.max(lo, n))) : d }
const str = (v: unknown, d: string, len = 20) => (typeof v === 'string' ? v.trim().slice(0, len) : d)

export function normalizeDisplayText(x: Partial<DisplayText> | null | undefined): DisplayText {
  const v = { ...DISPLAY_TEXT_DEFAULT, ...(x ?? {}) }
  const labels = Array.isArray(v.callLabels) ? v.callLabels.map((s) => String(s).trim().slice(0, 20)).filter(Boolean).slice(0, 10) : []
  return {
    callLabels: labels.length ? labels : DISPLAY_TEXT_DEFAULT.callLabels,
    idleLabel: str(v.idleLabel, DISPLAY_TEXT_DEFAULT.idleLabel),
    closedLabel: str(v.closedLabel, DISPLAY_TEXT_DEFAULT.closedLabel),
    waitingLabel: str(v.waitingLabel, DISPLAY_TEXT_DEFAULT.waitingLabel, 12),
    messages: Array.isArray(v.messages) ? v.messages.map((s) => String(s).trim().slice(0, 40)).filter(Boolean).slice(0, 10) : [],
    rotateSec: rng(v.rotateSec, 3, 60, 8),
    theme: v.theme === 'random' || v.theme in THEMES ? v.theme : 'forest',
    labelSize: rng(v.labelSize, 50, 250, 100),
    numberSize: rng(v.numberSize, 50, 130, 100),
    waitingSize: rng(v.waitingSize, 50, 160, 100),
    messageSize: rng(v.messageSize, 50, 250, 100),
    showSlogan: v.showSlogan !== false,
    showClock: v.showClock !== false,
  }
}

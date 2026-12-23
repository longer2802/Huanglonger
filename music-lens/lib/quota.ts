// 伺服器端辨識額度管制。
// 注意：Vercel 函式是無狀態的，這裡的計數只存在單一執行個體的記憶體裡，
// 冷啟動或多個執行個體就會各自歸零，所以「不是」可靠的全站額度。
// 因此：公開版本預設關閉辨識（ENABLE_MUSIC_RECOGNITION=false），
// 只在開發者測試時配合很小的上限使用；若日後有不需綁卡的持久化服務，再換成原子計數。

export interface QuotaConfig {
  enabled: boolean
  hasToken: boolean
  dailyLimit: number
  totalLimit: number
}

export interface QuotaState {
  day: string
  usedToday: number
  usedTotal: number
  inFlight: number
}

export function readConfig(env: Record<string, string | undefined>): QuotaConfig {
  const n = (v: string | undefined) => {
    const x = Math.floor(Number(v))
    return Number.isFinite(x) && x > 0 ? x : 0
  }
  return {
    enabled: env.ENABLE_MUSIC_RECOGNITION === 'true',
    hasToken: !!env.AUDD_API_TOKEN && env.AUDD_API_TOKEN.trim().length > 0,
    dailyLimit: n(env.DAILY_RECOGNITION_LIMIT),
    totalLimit: n(env.TOTAL_RECOGNITION_LIMIT),
  }
}

export const MAX_IN_FLIGHT = 2

export type Decision = { ok: true } | { ok: false; code: 'disabled' | 'no_token' | 'daily' | 'total' | 'busy'; message: string }

export function decide(cfg: QuotaConfig, st: QuotaState, today: string): Decision {
  if (!cfg.enabled) return { ok: false, code: 'disabled', message: '音樂辨識目前未開放，請改用手動搜尋。' }
  if (!cfg.hasToken) return { ok: false, code: 'no_token', message: '伺服器尚未設定辨識服務金鑰，請改用手動搜尋。' }
  const usedToday = st.day === today ? st.usedToday : 0
  if (cfg.totalLimit <= 0 || st.usedTotal >= cfg.totalLimit) return { ok: false, code: 'total', message: '免費辨識額度已用完，請改用手動搜尋。' }
  if (cfg.dailyLimit <= 0 || usedToday >= cfg.dailyLimit) return { ok: false, code: 'daily', message: '今天的免費辨識次數已用完，請明天再試或改用手動搜尋。' }
  if (st.inFlight >= MAX_IN_FLIGHT) return { ok: false, code: 'busy', message: '目前辨識請求較多，請稍後再試。' }
  return { ok: true }
}

/** 先佔用額度（同步執行，避免同一個執行個體內的併發超量），失敗時可退回 */
export function reserve(st: QuotaState, today: string): QuotaState {
  const usedToday = st.day === today ? st.usedToday : 0
  return { day: today, usedToday: usedToday + 1, usedTotal: st.usedTotal + 1, inFlight: st.inFlight + 1 }
}
export function release(st: QuotaState, refund: boolean): QuotaState {
  return {
    ...st,
    inFlight: Math.max(0, st.inFlight - 1),
    usedToday: refund ? Math.max(0, st.usedToday - 1) : st.usedToday,
    usedTotal: refund ? Math.max(0, st.usedTotal - 1) : st.usedTotal,
  }
}

export function remaining(cfg: QuotaConfig, st: QuotaState, today: string) {
  const usedToday = st.day === today ? st.usedToday : 0
  return {
    today: Math.max(0, cfg.dailyLimit - usedToday),
    total: Math.max(0, cfg.totalLimit - st.usedTotal),
  }
}

// 營業日與營業時間一律以 Asia/Taipei 計算（不論裝置時區）

export const TZ = 'Asia/Taipei'

const parts = (t: number) => {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hourCycle: 'h23' })
  const o: Record<string, string> = {}
  for (const p of f.formatToParts(new Date(t))) o[p.type] = p.value
  return o
}

/** 營業日 YYYY-MM-DD（台北） */
export function businessDate(t: number): string {
  const p = parts(t)
  return `${p.year}-${p.month}-${p.day}`
}

const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
export function weekday(t: number): number {
  return WD[parts(t).weekday]
}

export function hhmm(t: number): string {
  const p = parts(t)
  return `${p.hour}:${p.minute}`
}
export function hhmmss(t: number): string {
  const p = parts(t)
  return `${p.hour}:${p.minute}:${p.second}`
}
export function hourOf(t: number): number {
  return Number(parts(t).hour)
}

export interface DayHours { open: string; close: string; closed: boolean }
/** 0=日 … 6=六 */
export type WeekHours = DayHours[]

export const DEFAULT_HOURS: WeekHours = [0, 1, 2, 3, 4, 5, 6].map((d) => {
  if (d === 3) return { open: '06:00', close: '11:00', closed: true }
  if (d === 0 || d === 6) return { open: '06:00', close: '13:30', closed: false }
  return { open: '06:00', close: '11:00', closed: false }
})

export const WEEKDAY_LABEL = ['日', '一', '二', '三', '四', '五', '六']

export function hoursStatus(t: number, week: WeekHours): { open: boolean; label: string } {
  const d = week[weekday(t)]
  if (!d || d.closed) return { open: false, label: `今日公休（星期${WEEKDAY_LABEL[weekday(t)]}）` }
  const now = hhmm(t)
  const open = now >= d.open && now < d.close
  return { open, label: `今日營業 ${d.open}～${d.close}` }
}

/** 等待時間 → 綠／黃／紅 */
export function waitLevel(ms: number, warnMin: number, alertMin: number): 'ok' | 'warn' | 'alert' {
  const m = ms / 60000
  return m >= alertMin ? 'alert' : m >= warnMin ? 'warn' : 'ok'
}

export function durationLabel(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(s / 60)
  return m > 0 ? `${m} 分 ${String(s % 60).padStart(2, '0')} 秒` : `${s} 秒`
}

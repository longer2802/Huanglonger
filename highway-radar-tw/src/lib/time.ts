/** 所有時間以 Asia/Taipei 顯示 */
export const TZ = 'Asia/Taipei'
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('zh-TW', { timeZone: TZ, hour12: false, ...o })
export const hm = (t: number) => fmt({ hour: '2-digit', minute: '2-digit' }).format(t)
export const mdhm = (t: number) => fmt({ month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(t)
export const dayLabel = (t: number) => fmt({ month: 'numeric', day: 'numeric', weekday: 'short' }).format(t)
export function dur(min: number) {
  const m = Math.round(min)
  if (m < 60) return `${m} 分`
  return `${Math.floor(m / 60)} 小時 ${m % 60} 分`
}
/** 台北時間的 yyyy-mm-ddThh:mm（給 datetime-local 用） */
export function taipeiLocalInput(t: number) {
  const p = Object.fromEntries(fmt({ year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(t).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}T${p.hour === '24' ? '00' : p.hour}:${p.minute}`
}
/** datetime-local（視為台北時間）→ 毫秒 */
export const fromTaipeiInput = (s: string) => Date.parse(`${s}:00+08:00`)
/** 跨午夜時顯示「隔天」 */
export function arriveLabel(depart: number, arrive: number) {
  const d0 = fmt({ year: 'numeric', month: 'numeric', day: 'numeric' }).format(depart)
  const d1 = fmt({ year: 'numeric', month: 'numeric', day: 'numeric' }).format(arrive)
  return d0 === d1 ? hm(arrive) : `隔天 ${hm(arrive)}`
}

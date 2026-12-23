/** 台灣時間的今天 YYYY-MM-DD */
export function todayStr(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/** 兩個 YYYY-MM-DD 相差幾天（b - a） */
export function daysBetween(a: string, b: string): number {
  const pa = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))
  const pb = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10))
  return Math.round((pb - pa) / 86400000)
}

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
/** 2027-01-05 → 1/5（二） */
export function shortDate(d: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return d
  const w = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).getUTCDay()
  return `${+d.slice(5, 7)}/${+d.slice(8, 10)}（${WEEK[w]}）`
}

export function countdownLabel(days: number): string {
  if (days === 0) return '就是今天'
  if (days === 1) return '明天'
  if (days === 2) return '後天'
  if (days < 0) return `已過 ${-days} 天`
  return `還有 ${days} 天`
}

/** 「3 分鐘前」「昨天 14:05」之類的更新時間 */
export function agoLabel(ms: number | undefined, now = Date.now()): string {
  if (!ms) return ''
  const s = Math.max(0, Math.round((now - ms) / 1000))
  if (s < 60) return '剛剛'
  if (s < 3600) return `${Math.floor(s / 60)} 分鐘前`
  if (s < 86400) return `${Math.floor(s / 3600)} 小時前`
  const d = new Date(ms)
  const f = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
  return f.format(d)
}

export function ageFrom(birthYear: number | undefined, now = new Date()): number | undefined {
  if (!birthYear || birthYear < 1900) return undefined
  return Number(todayStr(now).slice(0, 4)) - birthYear
}

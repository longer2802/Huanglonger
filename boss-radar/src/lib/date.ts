const pad = (n: number) => String(n).padStart(2, '0')

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export const todayStr = () => ymd(new Date())
export const monthOf = (date: string) => date.slice(0, 7)
export const daysInMonth = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()
export const shiftMonth = (m: string, delta: number) =>
  ymd(new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + delta, 1)).slice(0, 7)
export const addDays = (date: string, delta: number) => {
  const d = new Date(date + 'T00:00:00')
  d.setDate(d.getDate() + delta)
  return ymd(d)
}
const WEEK = '日一二三四五六'
export const mdLabel = (date: string) => {
  const d = new Date(date + 'T00:00:00')
  return `${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）`
}
export const monthLabel = (m: string) => `${m.slice(0, 4)} 年 ${Number(m.slice(5))} 月`
export const mdShort = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`

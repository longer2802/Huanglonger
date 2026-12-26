import { daysBetween, todayStr } from './dates'
import { EVENT_KINDS, type CareEvent, type EventKind, type Visit } from './types'

/** 行事曆上的一個項目：自己新增的行程，或從看診紀錄自動帶入的看診／回診 */
export interface CalItem {
  key: string
  date: string
  time: string
  kind: EventKind
  title: string
  place: string
  note: string
  assignee: string
  helpType: string
  /** 從看診紀錄帶入（要到「紀錄 → 看診紀錄」修改） */
  fromVisit?: Visit
  event?: CareEvent
}

export const kindLabel = (k: EventKind) => EVENT_KINDS.find((x) => x.key === k)?.label ?? '其他'

const byTime = (a: CalItem, b: CalItem) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99') || a.title.localeCompare(b.title)

/** 合併看診紀錄（看診日、下次回診）與行事曆行程，依日期時間排序 */
export function buildCalendar(visits: Visit[], events: CareEvent[]): CalItem[] {
  const out: CalItem[] = events.map((e) => ({
    key: 'e:' + e.id,
    date: e.date,
    time: e.time || '',
    kind: e.kind,
    title: e.title,
    place: e.place || '',
    note: e.note || '',
    assignee: e.assignee || '',
    helpType: e.helpType || '',
    event: e,
  }))
  const has = (date: string, kinds: EventKind[]) => events.some((e) => e.date === date && kinds.includes(e.kind))
  for (const v of visits) {
    const where = [v.hospital, v.dept, v.doctor].filter(Boolean).join(' ')
    if (v.date && !has(v.date, ['visit', 'followup']))
      out.push({ key: 'v:' + v.id, date: v.date, time: '', kind: 'visit', title: where || '看診', place: '', note: v.diagnosis || '', assignee: '', helpType: '', fromVisit: v })
    if (v.nextDate && !has(v.nextDate, ['followup', 'visit']))
      out.push({ key: 'n:' + v.id, date: v.nextDate, time: '', kind: 'followup', title: where || '回診', place: '', note: v.companion ? `陪同：${v.companion}` : '', assignee: '', helpType: '', fromVisit: v })
  }
  return out.sort(byTime)
}

/** 某天的所有項目 */
export const itemsOn = (items: CalItem[], date: string) => items.filter((i) => i.date === date)

/** 今天起 N 天內的項目 */
export function upcoming(items: CalItem[], today = todayStr(), days = 30): CalItem[] {
  return items.filter((i) => {
    const d = daysBetween(today, i.date)
    return d >= 0 && d <= days
  })
}

/** 月曆格子：回傳 6 週 × 7 天的 YYYY-MM-DD（週日開始），不屬於本月的格子也有日期 */
export function monthGrid(year: number, month: number): { date: string; inMonth: boolean }[] {
  const first = new Date(Date.UTC(year, month - 1, 1))
  const start = new Date(first.getTime() - first.getUTCDay() * 86400000)
  const cells: { date: string; inMonth: boolean }[] = []
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getTime() + i * 86400000)
    cells.push({ date: d.toISOString().slice(0, 10), inMonth: d.getUTCMonth() === month - 1 })
  }
  // 最後一週整週都是下個月就省略
  return cells.slice(35).every((c) => !c.inMonth) ? cells.slice(0, 35) : cells
}

/** 協助項目的說明，例如「接送・由 二姊 負責」 */
export function helpLabel(i: Pick<CalItem, 'helpType' | 'assignee'>, nameOf: (id: string) => string): string {
  const what = i.helpType || '協助'
  return i.assignee ? `${what}・由 ${nameOf(i.assignee)} 負責` : `${what}・尚未有人負責`
}

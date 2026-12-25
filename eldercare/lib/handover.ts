import { ageFrom, countdownLabel, daysBetween, shortDate, todayStr } from './dates'
import { money, openDebts } from './expenses'
import { MED_TIMES, type CareEvent, type Contact, type Expense, type Family, type Med, type Visit } from './types'
import { buildCalendar, helpLabel, kindLabel, upcoming } from './calendar'

export interface HandoverInput {
  family: Family
  visits: Visit[]
  meds: Med[]
  expenses: Expense[]
  contacts: Contact[]
  events?: CareEvent[]
  nameOf: (id: string) => string
  now?: Date
}

export const sortVisits = (v: Visit[]) => [...v].sort((a, b) => b.date.localeCompare(a.date))

/** 下一次回診：所有看診紀錄裡「今天以後」最近的那個日期 */
export function nextAppointment(visits: Visit[], today: string): { date: string; visit: Visit; days: number } | null {
  let best: { date: string; visit: Visit; days: number } | null = null
  for (const v of visits) {
    if (!v.nextDate) continue
    const d = daysBetween(today, v.nextDate)
    if (d < 0) continue
    if (!best || v.nextDate < best.date) best = { date: v.nextDate, visit: v, days: d }
  }
  return best
}

const timesLabel = (m: Med) => m.times.map((t) => MED_TIMES.find((x) => x.key === t)?.label ?? t).join('、')

/** 可直接貼進 LINE 群組的純文字交接卡 */
export function buildHandover({ family, visits, meds, expenses, contacts, events = [], nameOf, now = new Date() }: HandoverInput): string {
  const p = family.profile
  const today = todayStr(now)
  const who = [p.title, p.name].filter(Boolean).join(' ') || '長輩'
  const age = ageFrom(p.birthYear, now)
  const out: string[] = []
  const line = '━━━━━━━━━━'

  out.push(`【${who} 最新現況交接卡】`)
  out.push(`產出時間：${shortDate(today)}`)
  out.push('')

  out.push('■ 基本資料')
  const basics = [age !== undefined ? `${age} 歲` : '', p.bloodType ? `血型 ${p.bloodType}` : ''].filter(Boolean).join('・')
  if (basics) out.push(basics)
  out.push(`慢性病：${p.chronic || '未填寫'}`)
  out.push(`⚠ 過敏：${p.allergies || '無已知過敏（未填寫）'}`)
  if (p.hospital || p.doctor) out.push(`主要就診：${[p.hospital, p.doctor].filter(Boolean).join(' ')}`)
  out.push('')

  out.push('■ 最新病況')
  out.push(p.notes.trim() || '（尚未填寫）')
  out.push('')

  const next = nextAppointment(visits, today)
  out.push('■ 下次回診')
  if (next) {
    const v = next.visit
    out.push(`${shortDate(next.date)}・${countdownLabel(next.days)}`)
    out.push([v.hospital, v.dept, v.doctor].filter(Boolean).join(' '))
  } else out.push('目前沒有排定的回診')
  out.push('')

  const plan = upcoming(buildCalendar([], events), today, 14)
  if (plan.length) {
    out.push('■ 近期行程（14 天內）')
    for (const i of plan) {
      const head = `${shortDate(i.date)}${i.time ? ` ${i.time}` : ''}`
      if (i.kind === 'help') out.push(`${head}【${helpLabel(i, nameOf)}】${i.title ? ` ${i.title}` : ''}`)
      else out.push(`${head} ${kindLabel(i.kind)}：${i.title}${i.assignee ? `（${nameOf(i.assignee)} 陪同）` : ''}`)
    }
    out.push('')
  }

  const last = sortVisits(visits).find((v) => v.date <= today)
  out.push('■ 最近一次看診')
  if (last) {
    out.push(`${shortDate(last.date)} ${[last.hospital, last.dept, last.doctor].filter(Boolean).join(' ')}`)
    if (last.diagnosis) out.push(`診斷：${last.diagnosis}`)
    if (last.orders) out.push(`醫囑：${last.orders}`)
    if (last.companion) out.push(`陪同：${last.companion}`)
  } else out.push('尚無看診紀錄')
  out.push('')

  const active = meds.filter((m) => !m.stopped)
  out.push(`■ 目前用藥（${active.length} 種）`)
  if (active.length) {
    active.forEach((m, i) => {
      const parts = [m.dose, timesLabel(m)].filter(Boolean).join('・')
      out.push(`${i + 1}. ${m.name}${m.purpose ? `（${m.purpose}）` : ''}${parts ? `：${parts}` : ''}`)
      if (m.notes) out.push(`   注意：${m.notes}`)
    })
  } else out.push('目前沒有登記用藥')
  out.push('')

  const debts = openDebts(expenses)
  if (debts.length) {
    out.push('■ 待分攤開銷')
    for (const d of debts) out.push(`${nameOf(d.from)} → ${nameOf(d.to)}：${money(d.amount)}`)
    out.push('')
  }

  out.push('■ 緊急聯絡')
  const withPhone = contacts.filter((c) => c.phone)
  if (withPhone.length) for (const c of withPhone) out.push(`${c.role ? `${c.role}｜` : ''}${c.name}：${c.phone}`)
  else out.push('尚未登記緊急聯絡人')
  out.push('急救：119')
  out.push(line)
  out.push('由「長輩安心照護管家」產出')
  return out.join('\n')
}

/** 給 LINE 群組的分攤提醒 */
export function buildSettleReminder(expenses: Expense[], nameOf: (id: string) => string, who: string): string {
  const debts = openDebts(expenses)
  if (!debts.length) return `【${who} 照護開銷】目前沒有待結清的款項 👍`
  const lines = [`【${who} 照護開銷・分攤提醒】`]
  for (const d of debts) lines.push(`${nameOf(d.from)} 尚需給 ${nameOf(d.to)} ${money(d.amount)}`)
  lines.push('結清後請到 App 標記，謝謝！')
  return lines.join('\n')
}

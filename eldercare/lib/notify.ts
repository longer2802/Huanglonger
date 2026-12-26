import { countdownLabel, daysBetween, shortDate, todayStr } from './dates'
import { money, openDebts } from './expenses'
import { buildCalendar, kindLabel } from './calendar'
import type { CareEvent, Expense, Family, Med, Visit } from './types'

export type NoticeTab = 'home' | 'care' | 'money' | 'sos' | 'cal'

export interface Notice {
  /** 內容變了 key 就會變，家人改過的事會重新變成「未讀」 */
  key: string
  title: string
  body: string
  /** 必須知道的事：指派給我、有人求助、今明天的行程、手術 */
  important: boolean
  tab: NoticeTab
  /** 排序用（毫秒） */
  at: number
  /** 行事曆項目的日期，點開時跳到那天 */
  date?: string
}

export interface NoticeInput {
  me: string
  family: Family
  visits: Visit[]
  meds: Med[]
  expenses: Expense[]
  events: CareEvent[]
  nameOf: (id: string) => string
  now?: Date
}

const RECENT_DAYS = 14
const dayMs = 86400000

/** 依照家庭資料算出「給我」的通知：越重要越前面 */
export function buildNotices({ me, family, visits, meds, expenses, events, nameOf, now = new Date() }: NoticeInput): Notice[] {
  const today = todayStr(now)
  const nowMs = now.getTime()
  const out: Notice[] = []
  const byOther = (m: { updatedBy?: { uid: string }; updatedAt?: number }) => !!m.updatedBy && m.updatedBy.uid !== me && !!m.updatedAt && nowMs - m.updatedAt < RECENT_DAYS * dayMs
  const ver = (m: { updatedAt?: number }) => String(m.updatedAt ?? 0)
  const when = (date: string, time: string) => `${shortDate(date)}${time ? ` ${time}` : ''}`

  // 1. 請家人協助：指派給我、或還沒人負責（今天以後）
  for (const e of events) {
    if (e.kind !== 'help') continue
    const d = daysBetween(today, e.date)
    if (d < 0) continue
    const what = e.helpType || '協助'
    const from = e.updatedBy?.name ?? '家人'
    if (e.assignee === me) {
      if (e.updatedBy?.uid === me) continue // 自己認領的不用通知自己
      out.push({ key: `help-me:${e.id}:${ver(e)}`, title: `${from} 請你負責${what}`, body: `${when(e.date, e.time)}・${countdownLabel(d)}${e.title ? `｜${e.title}` : ''}`, important: true, tab: 'cal', at: e.updatedAt ?? 0, date: e.date })
    } else if (!e.assignee && e.updatedBy?.uid !== me) {
      out.push({ key: `help-open:${e.id}:${ver(e)}`, title: `需要人${what}，誰能幫忙？`, body: `${when(e.date, e.time)}・${countdownLabel(d)}${e.title ? `｜${e.title}` : ''}（${from} 發出）`, important: true, tab: 'cal', at: e.updatedAt ?? 0, date: e.date })
    } else if (byOther(e)) {
      out.push({ key: `help-set:${e.id}:${ver(e)}`, title: `${nameOf(e.assignee)} 會負責${what}`, body: when(e.date, e.time), important: false, tab: 'cal', at: e.updatedAt ?? 0, date: e.date })
    }
  }

  // 2. 今天、明天的行程（含看診紀錄裡的回診）；手術提前 3 天提醒
  for (const i of buildCalendar(visits, events)) {
    if (i.kind === 'help') continue
    if (i.fromVisit && i.kind === 'visit') continue // 看診紀錄是事後記錄，不用提醒
    const d = daysBetween(today, i.date)
    const lead = i.kind === 'surgery' ? 3 : 1
    if (d < 0 || d > lead) continue
    const who = i.assignee ? `・${nameOf(i.assignee)} 陪同` : ''
    out.push({
      key: `soon:${i.key}:${i.date}:${i.time}`,
      title: `${countdownLabel(d)}${kindLabel(i.kind)}${i.kind === 'surgery' ? '（請預先安排）' : ''}`,
      body: `${when(i.date, i.time)}｜${i.title}${who}`,
      important: true,
      tab: 'cal',
      at: nowMs - d * 1000, // 越近越前面
      date: i.date,
    })
  }

  // 3. 家人新增／修改的行程
  for (const e of events) {
    if (e.kind === 'help' || !byOther(e) || daysBetween(today, e.date) < 0) continue
    out.push({ key: `ev:${e.id}:${ver(e)}`, title: `${e.updatedBy!.name} 更新了行事曆：${kindLabel(e.kind)}`, body: `${when(e.date, e.time)}｜${e.title}`, important: false, tab: 'cal', at: e.updatedAt!, date: e.date })
  }

  // 4. 家人更新的看診紀錄、用藥、病況
  for (const v of visits) {
    if (!byOther(v)) continue
    out.push({ key: `visit:${v.id}:${ver(v)}`, title: `${v.updatedBy!.name} 更新了看診紀錄`, body: `${shortDate(v.date)} ${[v.hospital, v.dept].filter(Boolean).join(' ')}${v.nextDate ? `・下次回診 ${shortDate(v.nextDate)}` : ''}`, important: false, tab: 'care', at: v.updatedAt! })
  }
  for (const m of meds) {
    if (!byOther(m)) continue
    out.push({ key: `med:${m.id}:${ver(m)}`, title: `${m.updatedBy!.name} ${m.stopped ? '停用了' : '更新了'}用藥`, body: `${m.name}${m.dose ? `・${m.dose}` : ''}`, important: !m.stopped, tab: 'care', at: m.updatedAt! })
  }
  if (byOther(family) && family.profile.notes.trim()) {
    const first = family.profile.notes.trim().split('\n')[0]
    out.push({ key: `profile:${ver(family)}`, title: `${family.updatedBy!.name} 更新了長輩資料與病況`, body: first.length > 40 ? first.slice(0, 40) + '…' : first, important: true, tab: 'home', at: family.updatedAt! })
  }

  // 5. 我還沒還的錢
  const owe = openDebts(expenses).filter((d) => d.from === me)
  for (const d of owe) out.push({ key: `owe:${d.to}:${d.amount}`, title: `你還需給 ${nameOf(d.to)} ${money(d.amount)}`, body: '結清後請到「紀錄 → 開銷分攤」標記', important: false, tab: 'money', at: nowMs - 2 * dayMs })

  return out.sort((a, b) => Number(b.important) - Number(a.important) || b.at - a.at)
}

/* ───────── 已讀紀錄（存在這支手機） ───────── */

const readKey = (fid: string, uid: string) => `eldercare:read:${fid}:${uid}`

export function loadRead(fid: string, uid: string): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(readKey(fid, uid)) || '[]')
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

/** 只留目前還存在的通知，紀錄不會越存越多 */
export function saveRead(fid: string, uid: string, read: Set<string>, current: Notice[]) {
  const keep = current.map((n) => n.key).filter((k) => read.has(k))
  try {
    localStorage.setItem(readKey(fid, uid), JSON.stringify(keep))
  } catch {
    /* 略過 */
  }
}

import { shortDate } from './dates'
import { money } from './expenses'
import { kindLabel } from './calendar'
import type { Backup, CareEvent, Contact, Expense, Family, Med, Visit } from './types'

/** 家人最新動態：從每筆資料的「誰、何時更新」整理（不另外存資料） */
export interface Activity {
  key: string
  who: string
  what: string // 更新項目
  detail: string
  at: number
  tab: 'home' | 'cal' | 'records' | 'money' | 'sos'
}

export function buildActivity(d: { family: Family; visits: Visit[]; meds: Med[]; expenses: Expense[]; contacts: Contact[]; backups: Backup[]; events: CareEvent[] }): Activity[] {
  const out: Activity[] = []
  const add = (m: { id?: string; updatedBy?: { name: string }; updatedAt?: number }, prefix: string, what: string, detail: string, tab: Activity['tab']) => {
    if (m.updatedBy && m.updatedAt) out.push({ key: `${prefix}:${m.id ?? ''}:${m.updatedAt}`, who: m.updatedBy.name, what, detail, at: m.updatedAt, tab })
  }
  add(d.family, 'family', '長輩資料與病況', d.family.profile.notes.trim().split('\n')[0]?.slice(0, 40) || '基本資料', 'home')
  for (const v of d.visits) add(v, 'visit', '看診紀錄', `${shortDate(v.date)} ${[v.hospital, v.dept].filter(Boolean).join(' ')}`, 'records')
  for (const m of d.meds) add(m, 'med', m.stopped ? '停用藥物' : '用藥', m.name, 'records')
  for (const e of d.expenses) add(e, 'exp', '照護開銷', `${e.item} ${money(e.amount)}`, 'money')
  for (const c of d.contacts) add(c, 'contact', '緊急聯絡人', c.name, 'sos')
  for (const b of d.backups) add(b, 'backup', b.kind === 'support' ? '支援人力' : '物品位置', b.title, 'sos')
  for (const e of d.events) add(e, 'event', e.kind === 'help' ? '協助請求' : `行程・${kindLabel(e.kind)}`, `${shortDate(e.date)} ${e.kind === 'help' ? e.helpType : e.title}`, 'cal')
  return out.sort((a, b) => b.at - a.at)
}

/** 依台灣時間的問候語 */
export function greeting(now = new Date()): string {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', hour: 'numeric', hour12: false }).format(now)) % 24
  if (h < 5) return '夜深了'
  if (h < 11) return '早安'
  if (h < 14) return '午安'
  if (h < 18) return '下午好'
  return '晚安'
}

/** 12 月 26 日・星期六 */
export function longDate(now = new Date()): string {
  const p = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', weekday: 'long' }).formatToParts(now)
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? ''
  return `${g('month')} 月 ${g('day')} 日・${g('weekday')}`
}

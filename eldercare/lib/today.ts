import { buildCalendar, helpLabel, kindLabel } from './calendar'
import { countdownLabel, daysBetween, shortDate, todayStr } from './dates'
import { money, openDebts } from './expenses'
import { MED_TIMES, type CareEvent, type Expense, type Family, type Med, type Visit } from './types'

/** 首頁「今日照護」的一列。status 一定搭配文字，不只靠顏色 */
export interface TodayItem {
  key: string
  time: string // 顯示用：08:30、早上、全天
  title: string
  detail: string
  status: 'done' | 'todo' | 'alert' | 'info' | 'none'
  statusText: string
  tab: 'cal' | 'records' | 'money'
  date?: string
}

const SLOT_TIME: Record<string, string> = { morning: '早上', noon: '中午', evening: '晚上', bedtime: '睡前', prn: '需要時' }

/**
 * 只整理現有資料，不推論健康狀態：
 * - App 沒有「服藥打卡」資料，所以用藥一律標「未記錄服藥」，不會當成已完成
 * - 沒有任何資料時回傳空陣列，畫面顯示「今天沒有排定的事項」，不會顯示「一切正常」
 */
export function buildToday({ me, visits, meds, expenses, events, nameOf, now = new Date() }: { me: string; family?: Family; visits: Visit[]; meds: Med[]; expenses: Expense[]; events: CareEvent[]; nameOf: (id: string) => string; now?: Date }): TodayItem[] {
  const today = todayStr(now)
  const out: TodayItem[] = []
  const cal = buildCalendar(visits, events)

  // 今天的行程
  for (const i of cal) {
    if (i.date !== today) continue
    if (i.fromVisit && i.kind === 'visit') continue // 看診紀錄是事後記錄
    if (i.kind === 'help') {
      out.push({
        key: i.key,
        time: i.time || '全天',
        title: `${i.helpType || '協助'}${i.title ? `：${i.title}` : ''}`,
        detail: helpLabel(i, nameOf),
        status: i.assignee ? 'done' : 'alert',
        statusText: i.assignee ? '已安排' : '尚未有人負責',
        tab: 'cal',
        date: i.date,
      })
    } else {
      out.push({
        key: i.key,
        time: i.time || '全天',
        title: `${kindLabel(i.kind)}：${i.title}`,
        detail: [i.place, i.assignee ? `${nameOf(i.assignee)} 陪同` : ''].filter(Boolean).join('・'),
        status: i.kind === 'surgery' ? 'alert' : 'todo',
        statusText: i.kind === 'surgery' ? '手術日' : '今天',
        tab: 'cal',
        date: i.date,
      })
    }
  }

  // 今日用藥（依時段）
  const active = meds.filter((m) => !m.stopped)
  for (const { key } of MED_TIMES) {
    const ms = active.filter((m) => m.times.includes(key))
    if (!ms.length) continue
    out.push({
      key: 'med:' + key,
      time: SLOT_TIME[key],
      title: `用藥：${ms.map((m) => m.name).join('、')}`,
      detail: ms.map((m) => [m.name, m.dose].filter(Boolean).join(' ')).join('；'),
      status: 'none',
      statusText: '未記錄服藥',
      tab: 'records',
    })
  }

  // 7 天內：還沒人負責的協助、即將回診／手術
  for (const i of cal) {
    const d = daysBetween(today, i.date)
    if (d <= 0 || d > 7) continue
    if (i.kind === 'help' && !i.assignee) {
      out.push({ key: 'soon:' + i.key, time: shortDate(i.date), title: `${i.helpType || '協助'}需要人手`, detail: `${countdownLabel(d)}${i.time ? ` ${i.time}` : ''}・尚未有人負責`, status: 'alert', statusText: '需要注意', tab: 'cal', date: i.date })
    } else if (i.kind === 'followup' || i.kind === 'surgery') {
      out.push({ key: 'soon:' + i.key, time: shortDate(i.date), title: `即將${kindLabel(i.kind)}：${i.title}`, detail: countdownLabel(d) + (i.time ? ` ${i.time}` : ''), status: 'info', statusText: countdownLabel(d), tab: 'cal', date: i.date })
    }
  }

  // 我待結清的款項
  for (const d of openDebts(expenses).filter((x) => x.from === me)) {
    out.push({ key: `owe:${d.to}`, time: '待辦', title: `給 ${nameOf(d.to)} ${money(d.amount)}`, detail: '照護開銷分攤，結清後請標記', status: 'todo', statusText: '待結清', tab: 'money' })
  }
  return out
}

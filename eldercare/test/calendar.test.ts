import { describe, expect, it } from 'vitest'
import { buildCalendar, helpLabel, itemsOn, monthGrid, upcoming } from '@/lib/calendar'
import { buildNotices } from '@/lib/notify'
import { emptyProfile, type CareEvent, type Expense, type Family, type Med, type Visit } from '@/lib/types'

// 全部是虛構的測試資料
const names: Record<string, string> = { A: '大哥', B: '二姊', C: '小弟' }
const nameOf = (id: string) => names[id] ?? id
const now = new Date('2027-01-10T02:00:00Z') // 台灣 1/10 上午 10 點
const ms = now.getTime()
const visit = (p: Partial<Visit>): Visit => ({ id: 'v1', date: '2027-01-03', hospital: '示範醫院', dept: '心臟內科', doctor: '', diagnosis: '', orders: '', nextDate: '', companion: '', ...p })
const ev = (p: Partial<CareEvent>): CareEvent => ({ id: 'e' + Math.random().toString(36).slice(2), date: '2027-01-12', time: '', kind: 'family', title: '探望', place: '', note: '', assignee: '', helpType: '', ...p })
const family: Family = { id: 'f', name: '阿嬤', inviteCode: 'ABCDEF', memberUids: ['A', 'B'], members: { A: { name: '大哥' }, B: { name: '二姊' } }, guests: [], profile: emptyProfile() }
const base = { me: 'A', family, visits: [] as Visit[], meds: [] as Med[], expenses: [] as Expense[], events: [] as CareEvent[], nameOf, now }

describe('行事曆', () => {
  it('看診紀錄自動帶入看診日與下次回診', () => {
    const items = buildCalendar([visit({ nextDate: '2027-01-31' })], [])
    expect(items.map((i) => [i.date, i.kind])).toEqual([
      ['2027-01-03', 'visit'],
      ['2027-01-31', 'followup'],
    ])
    expect(items[1].fromVisit?.id).toBe('v1')
  })
  it('同一天已手動排了回診就不重複顯示', () => {
    const items = buildCalendar([visit({ nextDate: '2027-01-31' })], [ev({ date: '2027-01-31', kind: 'followup', title: '回診' })])
    expect(itemsOn(items, '2027-01-31')).toHaveLength(1)
    expect(itemsOn(items, '2027-01-31')[0].event).toBeDefined()
  })
  it('同一天依時間排序，沒填時間排最後', () => {
    const items = buildCalendar([], [ev({ title: '下午', time: '14:00' }), ev({ title: '未定' }), ev({ title: '上午', time: '09:30' })])
    expect(items.map((i) => i.title)).toEqual(['上午', '下午', '未定'])
  })
  it('近期行程只算今天以後', () => {
    const items = buildCalendar([], [ev({ date: '2027-01-09' }), ev({ date: '2027-01-10' }), ev({ date: '2027-03-01' })])
    expect(upcoming(items, '2027-01-10', 30).map((i) => i.date)).toEqual(['2027-01-10'])
  })
  it('月曆從週日開始、涵蓋整個月', () => {
    const g = monthGrid(2027, 1) // 2027/1/1 是週五
    expect(g[0].date).toBe('2026-12-27')
    expect(g[5]).toEqual({ date: '2027-01-01', inMonth: true })
    expect(g.filter((c) => c.inMonth)).toHaveLength(31)
    expect(g.length % 7).toBe(0)
  })
  it('協助項目標出誰負責', () => {
    expect(helpLabel({ helpType: '接送', assignee: 'B' }, nameOf)).toBe('接送・由 二姊 負責')
    expect(helpLabel({ helpType: '交接班', assignee: '' }, nameOf)).toBe('交接班・尚未有人負責')
  })
})

describe('給我的通知', () => {
  it('家人指派我負責接送 → 重要通知排最前面', () => {
    const n = buildNotices({ ...base, events: [ev({ kind: 'help', helpType: '接送', assignee: 'A', date: '2027-01-11', time: '08:30', updatedBy: { uid: 'B', name: '二姊' }, updatedAt: ms - 60000 })] })
    expect(n[0]).toMatchObject({ title: '二姊 請你負責接送', important: true, tab: 'cal', date: '2027-01-11' })
    expect(n[0].body).toContain('1/11（一） 08:30・明天')
  })
  it('沒人負責的協助請求，所有家人都會收到', () => {
    const n = buildNotices({ ...base, me: 'B', events: [ev({ kind: 'help', helpType: '交接班', updatedBy: { uid: 'A', name: '大哥' }, updatedAt: ms })] })
    expect(n.some((x) => x.title === '需要人交接班，誰能幫忙？' && x.important)).toBe(true)
  })
  it('我自己認領的不通知自己；過去的協助不通知', () => {
    const n = buildNotices({
      ...base,
      events: [ev({ kind: 'help', assignee: 'A', updatedBy: { uid: 'A', name: '大哥' }, updatedAt: ms }), ev({ kind: 'help', date: '2027-01-01', updatedBy: { uid: 'B', name: '二姊' }, updatedAt: ms })],
    })
    expect(n.filter((x) => x.key.startsWith('help'))).toHaveLength(0)
  })
  it('明天回診（看診紀錄的下次回診）提醒；手術提前 3 天', () => {
    const n = buildNotices({ ...base, visits: [visit({ nextDate: '2027-01-11' })], events: [ev({ kind: 'surgery', title: '白內障手術', date: '2027-01-13' }), ev({ kind: 'family', date: '2027-01-13' })] })
    const titles = n.map((x) => x.title)
    expect(titles).toContain('明天回診')
    expect(titles).toContain('還有 3 天手術（請預先安排）')
    expect(titles.filter((t) => t.includes('探望'))).toHaveLength(0)
    expect(buildNotices({ ...base, visits: [visit({ date: '2027-01-10' })] })).toHaveLength(0) // 今天的看診紀錄不提醒
  })
  it('家人更新用藥、病況會通知；我自己改的不通知', () => {
    const med: Med = { id: 'm1', name: '降壓藥', purpose: '', dose: '1 顆', times: ['morning'], notes: '', stopped: false, updatedBy: { uid: 'B', name: '二姊' }, updatedAt: ms - 3600000 }
    const mine: Med = { ...med, id: 'm2', updatedBy: { uid: 'A', name: '大哥' } }
    const fam = { ...family, profile: { ...emptyProfile(), notes: '血壓偏高' }, updatedBy: { uid: 'B', name: '二姊' }, updatedAt: ms }
    const n = buildNotices({ ...base, family: fam, meds: [med, mine] })
    expect(n.map((x) => x.title)).toEqual(expect.arrayContaining(['二姊 更新了用藥', '二姊 更新了長輩資料與病況']))
    expect(n.filter((x) => x.key.startsWith('med:'))).toHaveLength(1)
  })
  it('兩週前的更新不再通知', () => {
    const med: Med = { id: 'm1', name: '降壓藥', purpose: '', dose: '', times: [], notes: '', stopped: false, updatedBy: { uid: 'B', name: '二姊' }, updatedAt: ms - 15 * 86400000 }
    expect(buildNotices({ ...base, meds: [med] })).toHaveLength(0)
  })
  it('資料被修改後 key 改變，會重新變成未讀', () => {
    const e = ev({ kind: 'help', assignee: 'A', updatedBy: { uid: 'B', name: '二姊' }, updatedAt: ms - 1000 })
    const k1 = buildNotices({ ...base, events: [e] })[0].key
    const k2 = buildNotices({ ...base, events: [{ ...e, time: '10:00', updatedAt: ms }] })[0].key
    expect(k1).not.toBe(k2)
  })
  it('我還沒還的錢', () => {
    const x: Expense = { id: 'x', date: '2027-01-05', item: '看護費', category: '看護', amount: 6000, payer: 'B', split: ['A', 'B'], settled: {} }
    expect(buildNotices({ ...base, expenses: [x] }).map((n) => n.title)).toContain('你還需給 二姊 $3,000')
  })
})

import { describe, expect, it } from 'vitest'
import { buildToday } from '@/lib/today'
import { buildActivity, greeting, longDate } from '@/lib/activity'
import { emptyProfile, type CareEvent, type Family, type Med, type Visit } from '@/lib/types'

// 全部是虛構的測試資料
const names: Record<string, string> = { A: '大哥', B: '二姊' }
const nameOf = (id: string) => names[id] ?? id
const now = new Date('2027-01-10T02:00:00Z') // 台灣 1/10（日）上午 10 點
const ev = (p: Partial<CareEvent>): CareEvent => ({ id: 'e' + Math.random().toString(36).slice(2), date: '2027-01-10', time: '', kind: 'family', title: '探望', place: '', note: '', assignee: '', helpType: '', ...p })
const med = (p: Partial<Med>): Med => ({ id: 'm', name: '降壓藥', purpose: '', dose: '1 顆', times: ['morning'], notes: '', stopped: false, ...p })
const family: Family = { id: 'f', name: '阿嬤', inviteCode: 'ABCDEF', memberUids: ['A', 'B'], members: {}, guests: [], profile: emptyProfile() }
const base = { me: 'A', visits: [] as Visit[], meds: [] as Med[], expenses: [], events: [] as CareEvent[], nameOf, now }

describe('今日照護', () => {
  it('沒有資料就是空的（不會顯示一切正常）', () => {
    expect(buildToday(base)).toEqual([])
  })
  it('用藥沒有服藥紀錄 → 標「未記錄服藥」，不是已完成', () => {
    const t = buildToday({ ...base, meds: [med({}), med({ id: 'm2', name: '停掉的藥', stopped: true })] })
    expect(t).toHaveLength(1)
    expect(t[0]).toMatchObject({ time: '早上', status: 'none', statusText: '未記錄服藥' })
    expect(t[0].title).not.toContain('停掉的藥')
  })
  it('今天的協助：有人負責＝已安排，沒人＝需要注意', () => {
    const t = buildToday({ ...base, events: [ev({ kind: 'help', helpType: '接送', assignee: 'B', time: '08:30' }), ev({ kind: 'help', helpType: '交接班' })] })
    expect(t.map((x) => [x.statusText, x.status])).toEqual([
      ['已安排', 'done'],
      ['尚未有人負責', 'alert'],
    ])
    expect(t[0].detail).toBe('接送・由 二姊 負責')
  })
  it('7 天內回診與沒人負責的協助也列出', () => {
    const t = buildToday({ ...base, visits: [{ id: 'v', date: '2027-01-01', hospital: '示範醫院', dept: '', doctor: '', diagnosis: '', orders: '', nextDate: '2027-01-13', companion: '' }], events: [ev({ kind: 'help', date: '2027-01-12', helpType: '接送' })] })
    expect(t.map((x) => x.title)).toEqual(['接送需要人手', '即將回診：示範醫院'])
  })
  it('我待結清的款項', () => {
    const t = buildToday({ ...base, expenses: [{ id: 'x', date: '2027-01-05', item: '看護', category: '看護', amount: 1000, payer: 'B', split: ['A', 'B'], settled: {} }] as never })
    expect(t[0]).toMatchObject({ title: '給 二姊 $500', status: 'todo', statusText: '待結清' })
  })
})

describe('家人最新動態與問候', () => {
  it('依更新時間排序，只列有記錄更新者的資料', () => {
    const a = buildActivity({
      family: { ...family, updatedBy: { uid: 'B', name: '二姊' }, updatedAt: 100 },
      visits: [],
      meds: [med({ updatedBy: { uid: 'A', name: '大哥' }, updatedAt: 300 }), med({ id: 'x' })],
      expenses: [],
      contacts: [],
      backups: [],
      events: [ev({ kind: 'help', helpType: '接送', updatedBy: { uid: 'B', name: '二姊' }, updatedAt: 200 })],
    })
    expect(a.map((x) => [x.who, x.what])).toEqual([
      ['大哥', '用藥'],
      ['二姊', '協助請求'],
      ['二姊', '長輩資料與病況'],
    ])
  })
  it('問候語與日期（台灣時間）', () => {
    expect(greeting(now)).toBe('早安')
    expect(greeting(new Date('2027-01-10T11:00:00Z'))).toBe('晚安')
    expect(longDate(now)).toBe('1 月 10 日・星期日')
  })
})

describe('長輩大頭貼性別（由稱謂判斷）', () => {
  it('阿公／阿嬤與常見稱謂', async () => {
    const { elderGender } = await import('@/lib/elder')
    expect(['阿公', '爺爺', '外公', '爸爸', '伯父'].map((t) => elderGender(t))).toEqual(Array(5).fill('male'))
    expect(['阿嬤', '奶奶', '外婆', '媽媽', '姑姑'].map((t) => elderGender(t))).toEqual(Array(5).fill('female'))
    expect(elderGender('', '')).toBe('unknown')
    expect(elderGender('長輩', '王小明')).toBe('unknown')
  })
})

import { describe, expect, it } from 'vitest'
import { balances, monthSummary, openDebts, shareOf, unsettledOf } from '@/lib/expenses'
import { buildHandover, buildSettleReminder, nextAppointment } from '@/lib/handover'
import { countdownLabel, daysBetween, shortDate, todayStr } from '@/lib/dates'
import { isValidCode, newInviteCode, normalizeCode } from '@/lib/invite'
import { emptyProfile, type Contact, type Expense, type Family, type Med, type Visit } from '@/lib/types'

// 全部是虛構的測試資料
const exp = (p: Partial<Expense>): Expense => ({ id: Math.random().toString(), date: '2027-01-10', item: '測試', category: '醫療', amount: 900, payer: 'A', split: ['A', 'B', 'C'], settled: {}, ...p })
const names: Record<string, string> = { A: '大哥', B: '二姊', C: '小弟' }
const nameOf = (id: string) => names[id] ?? id

describe('開銷分攤', () => {
  it('每人應攤＝金額 ÷ 人數（四捨五入）', () => {
    expect(shareOf({ amount: 900, split: ['A', 'B', 'C'] })).toBe(300)
    expect(shareOf({ amount: 1000, split: ['A', 'B', 'C'] })).toBe(333)
    expect(shareOf({ amount: 500, split: [] })).toBe(0)
  })
  it('墊付者自己不算欠款；已結清的人不算', () => {
    expect(unsettledOf(exp({ settled: { B: true } }))).toEqual(['C'])
  })
  it('同一對人的欠款合併', () => {
    const d = openDebts([exp({}), exp({ amount: 300 })])
    expect(d).toContainEqual({ from: 'B', to: 'A', amount: 400 })
    expect(d).toContainEqual({ from: 'C', to: 'A', amount: 400 })
  })
  it('每人結清狀態：墊付者待收、其他人未結清', () => {
    const b = balances([exp({}), exp({ payer: 'B', amount: 600, split: ['A', 'B'] })])
    expect(b).toEqual({ A: 600 - 300, B: -300 + 300, C: -300 })
  })
  it('本月總開銷與誰墊付最多（只算該月）', () => {
    const s = monthSummary([exp({ amount: 900 }), exp({ payer: 'B', amount: 2000 }), exp({ date: '2026-12-31', payer: 'C', amount: 9999 })], '2027-01')
    expect(s.total).toBe(2900)
    expect(s.count).toBe(2)
    expect(s.topPayer).toEqual({ id: 'B', amount: 2000 })
  })
  it('分攤提醒文字', () => {
    const t = buildSettleReminder([exp({ settled: { B: true } })], nameOf, '阿嬤')
    expect(t).toContain('小弟 尚需給 大哥 $300')
    expect(t).not.toContain('二姊 尚需')
    expect(buildSettleReminder([], nameOf, '阿嬤')).toContain('沒有待結清')
  })
})

describe('日期', () => {
  it('天數與倒數文字', () => {
    expect(daysBetween('2027-01-30', '2027-02-02')).toBe(3)
    expect(countdownLabel(0)).toBe('就是今天')
    expect(countdownLabel(1)).toBe('明天')
    expect(countdownLabel(5)).toBe('還有 5 天')
  })
  it('台灣時區的今天（UTC 晚上已是台灣隔天）', () => {
    expect(todayStr(new Date('2027-01-05T17:00:00Z'))).toBe('2027-01-06')
  })
  it('日期顯示含星期', () => expect(shortDate('2027-01-05')).toBe('1/5（二）'))
})

describe('邀請碼', () => {
  it('產生 6 碼、不含容易看錯的字', () => {
    for (let i = 0; i < 200; i++) {
      const c = newInviteCode()
      expect(isValidCode(c)).toBe(true)
      expect(c).not.toMatch(/[01OIL]/)
    }
  })
  it('使用者輸入的空白、小寫、連字號都能處理', () => {
    expect(normalizeCode(' k7m-p3q ')).toBe('K7MP3Q')
    expect(isValidCode('K7MP3')).toBe(false)
  })
})

describe('交接卡', () => {
  const visit = (p: Partial<Visit>): Visit => ({ id: Math.random().toString(), date: '2027-01-02', hospital: '測試醫院', dept: '心臟內科', doctor: '林醫師', diagnosis: '', orders: '', nextDate: '', companion: '', ...p })
  const family: Family = {
    id: 'f1',
    name: '測試',
    inviteCode: 'ABCDEF',
    memberUids: ['A'],
    members: { A: { name: '大哥' } },
    guests: [],
    profile: { ...emptyProfile(), title: '阿嬤', name: '王美玉', birthYear: 1946, bloodType: 'O', chronic: '高血壓', allergies: '盤尼西林', notes: '最近血壓偏高' },
  }
  const meds: Med[] = [
    { id: 'm1', name: '降壓藥 A', purpose: '降血壓', dose: '1 顆', times: ['morning', 'evening'], notes: '飯後', stopped: false },
    { id: 'm2', name: '舊藥 B', purpose: '', dose: '', times: [], notes: '', stopped: true },
  ]
  const contacts: Contact[] = [{ id: 'c1', name: '測試醫院急診', role: '醫院急診', phone: '02-0000-0000', note: '' }]
  const now = new Date('2027-01-10T02:00:00Z')

  it('下次回診取今天以後最近的一個', () => {
    const v = [visit({ nextDate: '2027-01-08' }), visit({ nextDate: '2027-02-01' }), visit({ nextDate: '2027-01-15' })]
    expect(nextAppointment(v, '2027-01-10')).toMatchObject({ date: '2027-01-15', days: 5 })
    expect(nextAppointment([], '2027-01-10')).toBeNull()
  })

  it('包含病況、用藥、最近醫囑、下次回診、待分攤、緊急電話', () => {
    const t = buildHandover({
      family,
      visits: [visit({ date: '2027-01-02', orders: '藥量加倍，兩週後回診', nextDate: '2027-01-16' }), visit({ date: '2026-11-01', orders: '舊醫囑' })],
      meds,
      expenses: [exp({})],
      contacts,
      nameOf,
      now,
    })
    expect(t).toContain('【阿嬤 王美玉 最新現況交接卡】')
    expect(t).toContain('81 歲')
    expect(t).toContain('⚠ 過敏：盤尼西林')
    expect(t).toContain('最近血壓偏高')
    expect(t).toContain('1/16（六）・還有 6 天')
    expect(t).toContain('醫囑：藥量加倍，兩週後回診')
    expect(t).not.toContain('舊醫囑')
    expect(t).toContain('■ 目前用藥（1 種）')
    expect(t).toContain('1. 降壓藥 A（降血壓）：1 顆・早、晚')
    expect(t).not.toContain('舊藥 B')
    expect(t).toContain('二姊 → 大哥：$300')
    expect(t).toContain('醫院急診｜測試醫院急診：02-0000-0000')
    expect(t).toContain('急救：119')
  })

  it('資料是空的也能產出，不會出現 undefined', () => {
    const t = buildHandover({ family: { ...family, profile: emptyProfile() }, visits: [], meds: [], expenses: [], contacts: [], nameOf, now })
    expect(t).toContain('【長輩 最新現況交接卡】')
    expect(t).toContain('目前沒有排定的回診')
    expect(t).not.toMatch(/undefined|null|NaN/)
    expect(t).not.toContain('■ 待分攤開銷')
  })
})

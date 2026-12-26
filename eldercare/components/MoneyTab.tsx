'use client'
import { useMemo, useState } from 'react'
import { BellRing, ChevronLeft, ChevronRight, CircleCheck, Circle, Pencil, Plus, Trash2, Crown, Wallet } from 'lucide-react'
import { shortDate, todayStr } from '@/lib/dates'
import { balances, inMonth, isFullySettled, money, monthSummary, shareOf, unsettledOf } from '@/lib/expenses'
import { buildSettleReminder } from '@/lib/handover'
import { EXPENSE_CATEGORIES, type Expense } from '@/lib/types'
import type { NewDoc } from '@/lib/store'
import { useFam } from './useFamily'
import { strip, useSave } from './useSave'
import { Btn, Card, Chip, Empty, Field, SectionTitle, Select, Sheet, UpdatedBy } from './ui'
import { shareText } from './share'
import { useIntentAction } from './intent'

const ymOf = (d: string) => d.slice(0, 7)
const shiftYm = (ym: string, n: number) => {
  const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export function MoneyTab() {
  const { expenses, people, nameOf, user, family } = useFam()
  const [ym, setYm] = useState(ymOf(todayStr()))
  const [edit, setEdit] = useState<{ id?: string; e: NewDoc<'expenses'> } | null>(null)
  const sum = useMemo(() => monthSummary(expenses, ym), [expenses, ym])
  const bal = useMemo(() => balances(expenses), [expenses])
  const list = useMemo(() => expenses.filter((e) => inMonth(e, ym)).sort((a, b) => b.date.localeCompare(a.date)), [expenses, ym])
  const { save } = useSave('expenses')
  const who = family.profile.title || family.profile.name || '長輩'

  const newExpense = (): NewDoc<'expenses'> => ({
    date: todayStr(),
    item: '',
    category: EXPENSE_CATEGORIES[0],
    amount: 0,
    payer: user.uid,
    split: people.map((p) => p.id),
    settled: {},
  })
  useIntentAction('expense', () => setEdit({ e: newExpense() }))
  const settleAll = (e: Expense) => save(strip({ ...e, settled: Object.fromEntries(e.split.map((p) => [p, true])) }), e.id)

  return (
    <>
      <div className="flex items-center justify-between mt-3 bg-card rounded-[16px] border border-line">
        <button type="button" className="w-12 h-12 flex items-center justify-center text-sub" aria-label="上個月" onClick={() => setYm(shiftYm(ym, -1))}>
          <ChevronLeft />
        </button>
        <p className="font-bold text-[1.1rem]" aria-live="polite">
          {+ym.slice(0, 4)} 年 {+ym.slice(5, 7)} 月
        </p>
        <button type="button" className="w-12 h-12 flex items-center justify-center text-sub" aria-label="下個月" onClick={() => setYm(shiftYm(ym, 1))}>
          <ChevronRight />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 mt-2.5">
        <Card>
          <p className="text-sub text-[0.9rem] font-semibold">本月總開銷</p>
          <p className="text-[1.6rem] font-bold">{money(sum.total)}</p>
          <p className="text-faint text-[0.85rem]">{sum.count} 筆</p>
        </Card>
        <Card>
          <p className="text-sub text-[0.9rem] font-semibold flex items-center gap-1">
            <Crown size={16} className="text-sun" /> 誰墊付最多
          </p>
          <p className="text-[1.3rem] font-bold truncate">{sum.topPayer ? nameOf(sum.topPayer.id) : '—'}</p>
          <p className="text-faint text-[0.85rem]">{sum.topPayer ? money(sum.topPayer.amount) : '本月還沒有開銷'}</p>
        </Card>
      </div>

      <SectionTitle
        action={
          <button type="button" className="press min-h-12 px-2 rounded-xl text-brand font-semibold flex items-center gap-1" onClick={() => shareText('分攤提醒', buildSettleReminder(expenses, nameOf, who))}>
            <BellRing size={18} /> 分攤提醒
          </button>
        }
      >
        各家人結清狀態
      </SectionTitle>
      <Card>
        <ul className="divide-y divide-line">
          {people.map((p) => {
            const b = Math.round(bal[p.id] ?? 0)
            return (
              <li key={p.id} className="flex items-center justify-between py-2.5">
                <span className="font-semibold">{p.name}</span>
                {b === 0 ? <Chip tone="leaf">已結清</Chip> : b > 0 ? <Chip tone="sun">待收 {money(b)}</Chip> : <Chip tone="alert">未結清 {money(-b)}</Chip>}
              </li>
            )
          })}
        </ul>
        <p className="text-faint text-[0.85rem] mt-1">「未結清」＝還要把錢給墊付的家人；「待收」＝別人還欠他。統計所有月份。</p>
      </Card>

      <Btn className="w-full mt-5 min-h-14" onClick={() => setEdit({ e: newExpense() })}>
        <Plus size={20} /> 記一筆開銷
      </Btn>

      <SectionTitle>本月明細</SectionTitle>
      {list.length === 0 && <Empty icon={Wallet}>這個月還沒有開銷紀錄。</Empty>}
      <ul className="space-y-2.5">
        {list.map((e) => {
          const open = unsettledOf(e)
          const done = isFullySettled(e)
          return (
            <li key={e.id}>
              <Card>
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-[1.1rem] truncate">{e.item}</p>
                    <p className="text-sub text-[0.9rem]">
                      {shortDate(e.date)}・{e.category}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-[1.25rem]">{money(e.amount)}</p>
                    <button type="button" className="min-h-9 text-sub flex items-center gap-1 ml-auto text-[0.9rem]" aria-label={`編輯 ${e.item}`} onClick={() => setEdit({ id: e.id, e })}>
                      <Pencil size={16} /> 編輯
                    </button>
                  </div>
                </div>
                <p className="mt-1 text-[0.95rem]">
                  <b>{nameOf(e.payer)}</b> 墊付・{e.split.length} 人分攤，每人 {money(shareOf(e))}
                </p>
                <ul className="flex flex-wrap gap-2 mt-2">
                  {e.split
                    .filter((p) => p !== e.payer)
                    .map((p) => {
                      const ok = !!e.settled[p]
                      return (
                        <li key={p}>
                          <button
                            type="button"
                            aria-pressed={ok}
                            aria-label={`${nameOf(p)} ${ok ? '已結清' : '未結清'}，點一下切換`}
                            onClick={() => save(strip({ ...e, settled: { ...e.settled, [p]: !ok } }), e.id)}
                            className={`press min-h-12 px-3.5 rounded-full flex items-center gap-1.5 text-[0.9rem] font-semibold border ${ok ? 'bg-leaf-soft text-leaf border-leaf/30' : 'bg-white text-alert border-alert/30'}`}
                          >
                            {ok ? <CircleCheck size={16} /> : <Circle size={16} />}
                            {nameOf(p)} {ok ? '已結清' : '未結清'}
                          </button>
                        </li>
                      )
                    })}
                </ul>
                {!done && open.length > 1 && (
                  <Btn variant="leaf" className="w-full mt-3" onClick={() => settleAll(e)}>
                    <CircleCheck size={18} /> 一鍵全部標記已結清
                  </Btn>
                )}
                {done && e.split.length > 1 && <p className="mt-2 text-leaf font-semibold text-[0.95rem]">✓ 這筆已全部結清</p>}
                <UpdatedBy m={e} />
              </Card>
            </li>
          )
        })}
      </ul>
      {edit && <ExpenseSheet init={edit.e} id={edit.id} onClose={() => setEdit(null)} />}
    </>
  )
}

function ExpenseSheet({ init, id, onClose }: { init: NewDoc<'expenses'>; id?: string; onClose: () => void }) {
  const { people, nameOf } = useFam()
  const [e, setE] = useState(init)
  const [amountText, setAmountText] = useState(init.amount ? String(init.amount) : '')
  const { save, remove, busy } = useSave('expenses')
  const set = <K extends keyof Expense>(k: K, v: Expense[K]) => setE((x) => ({ ...x, [k]: v }))
  const amount = Number(amountText.replace(/[^\d.]/g, '')) || 0
  const toggle = (pid: string) => set('split', e.split.includes(pid) ? e.split.filter((x) => x !== pid) : [...e.split, pid])
  const valid = e.item.trim() && amount > 0 && e.split.length > 0 && e.date
  const submit = async () => {
    if (!valid) return
    // 只保留仍在分攤名單裡的人的結清狀態
    const settled = Object.fromEntries(Object.entries(e.settled).filter(([k]) => e.split.includes(k)))
    if (await save(strip({ ...e, item: e.item.trim(), amount: Math.round(amount), settled }), id)) onClose()
  }
  return (
    <Sheet
      title={id ? '編輯開銷' : '記一筆開銷'}
      onClose={onClose}
      footer={
        <div className="flex gap-2 pb-1">
          {id && (
            <Btn variant="danger" aria-label="刪除這筆開銷" onClick={async () => (await remove(id, e.item)) && onClose()}>
              <Trash2 size={18} />
            </Btn>
          )}
          <Btn className="flex-1 min-h-14" onClick={submit} disabled={busy || !valid}>
            儲存
          </Btn>
        </div>
      }
    >
      <Field label="項目" required placeholder="例如：2 月看護費" value={e.item} onChange={(x) => set('item', x.target.value)} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="金額（元）" required inputMode="numeric" pattern="[0-9]*" placeholder="0" value={amountText} onChange={(x) => setAmountText(x.target.value)} />
        <Field label="日期" type="date" value={e.date} onChange={(x) => set('date', x.target.value)} />
      </div>
      <Select label="分類" options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))} value={e.category} onChange={(x) => set('category', x.target.value)} />
      <Select label="誰墊付" options={people.map((p) => ({ value: p.id, label: p.name }))} value={e.payer} onChange={(x) => set('payer', x.target.value)} />
      <fieldset>
        <legend className="block text-[0.95rem] font-semibold text-sub mb-1">分攤成員</legend>
        <div className="flex flex-wrap gap-2">
          {people.map((p) => {
            const on = e.split.includes(p.id)
            return (
              <button key={p.id} type="button" aria-pressed={on} onClick={() => toggle(p.id)} className={`min-h-12 px-4 rounded-2xl font-bold border ${on ? 'bg-brand text-white border-brand' : 'bg-white text-sub border-line'}`}>
                {p.name}
              </button>
            )
          })}
        </div>
      </fieldset>
      <p className="rounded-2xl bg-white border border-line px-4 py-3 text-[1.05rem]" aria-live="polite">
        {e.split.length ? (
          <>
            每人應攤 <b className="text-brand text-[1.2rem]">{money(shareOf({ amount, split: e.split }))}</b>
            <span className="block text-sub text-[0.9rem]">
              {e.split.filter((p) => p !== e.payer).map(nameOf).join('、') || '沒有其他人'} 要給 {nameOf(e.payer)}
            </span>
          </>
        ) : (
          '請至少選一位分攤成員'
        )}
      </p>
    </Sheet>
  )
}

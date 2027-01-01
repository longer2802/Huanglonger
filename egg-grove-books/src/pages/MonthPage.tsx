import { useState } from 'react'
import { ChevronDown, Coins, Copy, Package, Plus, Trash2 } from 'lucide-react'
import { AmountInput, Button, Card, Dialog, Money, SectionTitle } from '../ui/kit'
import { CAT_DOT, MonthStepper } from '../ui/common'
import {
  CAT_LABEL, EXPENSE_CATS, addMonths, countsTotal, monthLabel, monthSummary, recurringFrom, setMonthIncome, upsertExpense,
  type Entry, type ExpenseCat, type Month,
} from '../lib/books'
import { uid, update, useData } from '../lib/store'
import { money } from '../lib/format'
import { toast } from '../ui/toast'

export function MonthPage({ month, setMonth, go }: { month: Month; setMonth: (m: Month) => void; go: (t: string) => void }) {
  const data = useData()
  const s = monthSummary(data, month)
  const prev = addMonths(month, -1)
  const prevRecurring = data.entries.filter((e) => e.month === prev && e.cat !== 'income')
  const hasExpense = s.entries.some((e) => e.cat !== 'income')

  const copyPrev = () => {
    const list = recurringFrom(data, prev, month, uid)
    update((d) => ({ ...d, entries: [...d.entries, ...list] }))
    toast.ok(`已從 ${monthLabel(prev)} 帶入 ${list.length} 筆支出，金額不同直接改數字`)
  }

  return (
    <div className="space-y-5">
      <MonthStepper month={month} onChange={setMonth} />

      <Card className="p-5" data-testid="summary">
        <p className="text-[13px] text-muted">本月稅後淨利</p>
        <Money value={s.surplus} className={`block text-[34px] font-bold leading-tight ${s.surplus < 0 ? 'text-neg' : 'text-ink'}`} />
        <p className="mt-1 text-xs text-muted">收入 − 支出合計</p>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4">
          <div><p className="text-[13px] text-muted">收入</p><Money value={s.income} className="text-xl font-semibold text-pos" /></div>
          <div><p className="text-[13px] text-muted">支出</p><Money value={s.expense} className="text-xl font-semibold" /></div>
        </div>
      </Card>

      <section>
        <SectionTitle title="收入" sub="這個月存入的金額，填一筆總數就好" />
        <Card className="px-4 py-3">
          <AmountInput big label="本月收入" value={s.income || null} placeholder="輸入收入金額"
            onChange={(v) => update((d) => setMonthIncome(d, month, v, uid))} />
        </Card>
      </section>

      {!hasExpense && prevRecurring.length > 0 && (
        <Card className="flex items-center gap-3 border-brand/30 bg-brand-soft p-4">
          <Copy size={20} className="shrink-0 text-brand" aria-hidden />
          <p className="flex-1 text-sm text-ink-2">租金、貸款、薪水每月差不多？可以一次帶入上個月的 {prevRecurring.length} 筆支出。</p>
          <Button size="sm" onClick={copyPrev}>帶入上月</Button>
        </Card>
      )}

      <ExpenseList key={month} month={month} entries={s.entries.filter((e) => e.cat !== 'income')} total={s.expense} auto={s.autoAmort} staff={data.staff} go={go} />

      <button onClick={() => go('cash')} className="flex w-full items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-4 py-3 text-left active:bg-sunken">
        <Coins size={20} className="text-brand" aria-hidden />
        <span className="flex-1 text-sm text-ink-2">{monthLabel(month)} 1 號收銀台預備金</span>
        <Money value={countsTotal(data.float)} className="font-semibold" />
      </button>
      <p className="px-1 text-xs leading-relaxed text-muted">收銀台預備金每月 1 號都回到同樣金額，不算收入也不算支出。</p>
    </div>
  )
}

/** 支出欄位：每一列「類別下拉選單＋金額」，按＋再新增一列；改了就自動儲存 */
function ExpenseList({ month, entries, total, auto, staff, go }: {
  month: Month; entries: Entry[]; total: number; auto: ReturnType<typeof monthSummary>['autoAmort']; staff: string[]; go: (t: string) => void
}) {
  // 還沒填金額的新欄位只留在畫面上；這個月完全沒有支出時先給一列空白
  const [drafts, setDrafts] = useState<string[]>(() => (entries.length ? [] : [uid()]))
  // 畫面順序固定：清空金額的欄位不會跳到最後
  const [order, setOrder] = useState<string[]>(() => [...entries.map((e) => e.id), ...drafts])
  const byId = new Map(entries.map((e) => [e.id, e]))
  // 從外面加進來的（例如「帶入上月」）排在空白欄位前面
  const known = order.filter((id) => byId.has(id) || drafts.includes(id))
  const outside = entries.map((e) => e.id).filter((id) => !order.includes(id))
  const cut = known.findIndex((id) => !byId.has(id))
  const ids = cut < 0 ? [...known, ...outside] : [...known.slice(0, cut), ...outside, ...known.slice(cut)]
  const add = () => { const id = uid(); setDrafts((d) => [...d, id]); setOrder((o) => [...o, id]) }
  const remove = (id: string) => {
    update((d) => ({ ...d, entries: d.entries.filter((x) => x.id !== id) }))
    setDrafts((d) => d.filter((x) => x !== id))
  }
  return (
    <section>
      <SectionTitle title="支出" sub="選類別、填金額；不夠再按「新增支出」" action={<Money value={total} className="text-[15px] font-semibold" />} />
      <Card className="divide-y divide-line overflow-hidden" data-testid="expenses">
        {ids.map((id, i) => (
          <ExpenseRow key={id} id={id} n={i + 1} month={month} entry={byId.get(id)} staff={staff}
            onEmpty={() => setDrafts((d) => (d.includes(id) ? d : [...d, id]))} onDelete={() => remove(id)} />
        ))}
        {auto.map((a) => (
          <button key={a.id} onClick={() => go('settings')} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-sunken" data-testid="auto-amort">
            <Package size={18} className="shrink-0 text-muted" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px]">攤提・{a.name}</span>
              <span className="block text-xs text-muted">自動列入・第 {a.period}/{a.months} 期（到設定修改）</span>
            </span>
            <Money value={a.amount} className="text-[15px]" />
          </button>
        ))}
        <button onClick={add} className="flex h-14 w-full items-center justify-center gap-2 text-[15px] font-semibold text-brand active:bg-sunken">
          <Plus size={20} aria-hidden />新增支出
        </button>
      </Card>
    </section>
  )
}

function ExpenseRow({ id, n, month, entry, staff, onEmpty, onDelete }: {
  id: string; n: number; month: Month; entry?: Entry; staff: string[]; onEmpty: () => void; onDelete: () => void
}) {
  const [cat, setCat] = useState<ExpenseCat>((entry?.cat as ExpenseCat) ?? 'rent')
  const [amount, setAmount] = useState<number | null>(entry?.amount ?? null)
  const [text, setText] = useState(entry?.payee ?? entry?.note ?? '')
  const [at] = useState(() => entry?.at ?? Date.now())
  const [ask, setAsk] = useState(false)

  const save = (c: ExpenseCat, a: number | null, t: string) => {
    const tt = t.trim()
    const e: Entry = { id, month, cat: c, amount: a ?? 0, at, ...(tt ? (c === 'salary' ? { payee: tt } : { note: tt }) : {}) }
    if (!a) onEmpty()
    update((d) => upsertExpense(d, e))
  }
  const addStaff = () => {
    const p = text.trim()
    if (cat === 'salary' && p && amount) update((d) => (d.staff.includes(p) ? d : { ...d, staff: [...d.staff, p] }))
  }
  const listId = `staff-${id}`
  return (
    <div className="px-4 py-3" data-testid="expense-row">
      <div className="flex items-center gap-2">
        <span className={`h-2 w-2 shrink-0 rounded-full ${CAT_DOT[cat]}`} aria-hidden />
        <label className="relative shrink-0">
          <select aria-label={`第 ${n} 筆支出類別`} value={cat} onChange={(e) => { const c = e.target.value as ExpenseCat; setCat(c); save(c, amount, text) }}
            className="h-11 appearance-none rounded-[var(--radius-ctl)] border border-line bg-sunken/60 pl-3 pr-8 text-[16px] font-semibold text-ink outline-none focus:border-brand">
            {EXPENSE_CATS.map((c) => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}
          </select>
          <ChevronDown size={16} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
        </label>
        <div className="flex h-11 min-w-0 flex-1 items-center rounded-[var(--radius-ctl)] border border-line bg-surface px-3 focus-within:border-brand">
          <AmountInput label={`第 ${n} 筆支出金額`} value={amount} onChange={(v) => { setAmount(v); save(cat, v, text) }} />
        </div>
        <button onClick={() => (amount || text ? setAsk(true) : onDelete())} aria-label={`刪除第 ${n} 筆支出`} className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-muted active:bg-sunken">
          <Trash2 size={18} />
        </button>
      </div>
      <input list={cat === 'salary' ? listId : undefined} value={text} maxLength={40} aria-label={`第 ${n} 筆支出說明`}
        placeholder={cat === 'salary' ? '發給誰（例如：小美）' : '說明（選填，例如：房東、銀行）'}
        onChange={(e) => { setText(e.target.value); save(cat, amount, e.target.value) }} onBlur={addStaff}
        className="mt-2 h-10 w-full rounded-[var(--radius-ctl)] bg-transparent px-1 text-[15px] text-ink-2 outline-none placeholder:text-muted/70 focus:bg-sunken/50" />
      {cat === 'salary' && staff.length > 0 && <datalist id={listId}>{staff.map((p) => <option key={p} value={p} />)}</datalist>}
      {!amount && (text || entry) && <p className="px-1 text-xs text-warn">還沒填金額，不會算進支出</p>}
      {ask && (
        <Dialog title="刪除這筆支出？" confirmLabel="刪除" cancelLabel="取消" onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); onDelete(); toast.ok('已刪除') }}>
          <p className="text-center text-ink-2">{CAT_LABEL[cat]} {money(amount ?? 0)}，刪除後無法復原。</p>
        </Dialog>
      )}
    </div>
  )
}

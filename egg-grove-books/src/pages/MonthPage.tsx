import { useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Coins, Copy, Receipt } from 'lucide-react'
import { Button, Card, Empty, Money, SectionTitle } from '../ui/kit'
import { CAT_DOT, CAT_ICON, MonthStepper } from '../ui/common'
import { EntrySheet } from '../ui/EntrySheet'
import { CAT_LABEL, EXPENSE_CATS, addMonths, countsTotal, monthLabel, monthSummary, recurringFrom, type Entry, type Month } from '../lib/books'
import { uid, update, useData } from '../lib/store'
import { money } from '../lib/format'
import { toast } from '../ui/toast'

export function MonthPage({ month, setMonth, go }: { month: Month; setMonth: (m: Month) => void; go: (t: string) => void }) {
  const data = useData()
  const s = monthSummary(data, month)
  const [sheet, setSheet] = useState<{ kind: 'income' | 'expense'; entry?: Entry } | null>(null)
  const prev = addMonths(month, -1)
  const prevRecurring = data.entries.filter((e) => e.month === prev && e.cat !== 'income')
  const hasExpense = s.entries.some((e) => e.cat !== 'income')
  const incomes = s.entries.filter((e) => e.cat === 'income')

  const copyPrev = () => {
    const list = recurringFrom(data, prev, month, uid)
    update((d) => ({ ...d, entries: [...d.entries, ...list] }))
    toast.ok(`已從 ${monthLabel(prev)} 複製 ${list.length} 筆支出，金額不同請點進去修改`)
  }

  return (
    <div className="space-y-5">
      <MonthStepper month={month} onChange={setMonth} />

      <Card className="p-5">
        <p className="text-[13px] text-muted">本月稅後盈餘</p>
        <Money value={s.surplus} className={`block text-[34px] font-bold leading-tight ${s.surplus < 0 ? 'text-neg' : 'text-ink'}`} />
        <p className="mt-1 text-xs text-muted">收入 − 所有支出（租金、貸款、薪水、攤提、稅金、其他）</p>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4">
          <div><p className="text-[13px] text-muted">收入</p><Money value={s.income} className="text-xl font-semibold text-pos" /></div>
          <div><p className="text-[13px] text-muted">支出合計</p><Money value={s.expense} className="text-xl font-semibold" /></div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <Button size="lg" icon={ArrowDownToLine} onClick={() => setSheet({ kind: 'income' })}>記收入</Button>
        <Button size="lg" kind="secondary" icon={ArrowUpFromLine} onClick={() => setSheet({ kind: 'expense' })}>記支出</Button>
      </div>

      {!hasExpense && prevRecurring.length > 0 && (
        <Card className="flex items-center gap-3 border-brand/30 bg-brand-soft p-4">
          <Copy size={20} className="shrink-0 text-brand" aria-hidden />
          <p className="flex-1 text-sm text-ink-2">租金、貸款、薪水每月差不多？可以一次帶入上個月的 {prevRecurring.length} 筆支出。</p>
          <Button size="sm" onClick={copyPrev}>帶入上月</Button>
        </Card>
      )}

      <section>
        <SectionTitle title="收入" sub="每月存入的金額" action={<Money value={s.income} className="text-[15px] font-semibold" />} />
        {incomes.length === 0 ? (
          <Empty icon={ArrowDownToLine} title="這個月還沒有收入" hint="例如這個月存入 13 萬，按「記收入」輸入 130,000" />
        ) : (
          <Card className="divide-y divide-line overflow-hidden">{incomes.map((e) => <Row key={e.id} e={e} onClick={() => setSheet({ kind: 'income', entry: e })} />)}</Card>
        )}
      </section>

      <section>
        <SectionTitle title="支出" sub="依類別" action={<Money value={s.expense} className="text-[15px] font-semibold" />} />
        {!hasExpense && s.autoAmort.length === 0 ? (
          <Empty icon={Receipt} title="這個月還沒有支出" hint="租金、貸款、薪水、攤提、稅金都在「記支出」" />
        ) : (
          <div className="space-y-3">
            {EXPENSE_CATS.filter((c) => s.byCat[c] > 0).map((c) => {
              const I = CAT_ICON[c]
              const list = s.entries.filter((e) => e.cat === c)
              return (
                <Card key={c} className="overflow-hidden" data-testid={`cat-${c}`}>
                  <div className="flex items-center gap-2 bg-sunken/60 px-4 py-2.5">
                    <I size={18} className="text-ink-2" aria-hidden />
                    <span className="flex-1 text-[15px] font-semibold">{CAT_LABEL[c]}</span>
                    <Money value={s.byCat[c]} className="font-semibold" />
                  </div>
                  <div className="divide-y divide-line">
                    {list.map((e) => <Row key={e.id} e={e} onClick={() => setSheet({ kind: 'expense', entry: e })} />)}
                    {c === 'amort' && s.autoAmort.map((a) => (
                      <button key={a.id} onClick={() => go('settings')} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-sunken">
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px]">{a.name}</span>
                          <span className="block text-xs text-muted">自動攤提・第 {a.period}/{a.months} 期（到設定修改）</span>
                        </span>
                        <Money value={a.amount} className="text-[15px]" />
                      </button>
                    ))}
                  </div>
                  {c === 'salary' && s.salaryByPayee.length > 1 && (
                    <p className="border-t border-line px-4 py-2 text-xs text-muted">{s.salaryByPayee.map((p) => `${p.payee} ${money(p.amount)}`).join('・')}</p>
                  )}
                </Card>
              )
            })}
          </div>
        )}
      </section>

      <button onClick={() => go('cash')} className="flex w-full items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-4 py-3 text-left active:bg-sunken">
        <Coins size={20} className="text-brand" aria-hidden />
        <span className="flex-1 text-sm text-ink-2">{monthLabel(month)} 1 號收銀台預備金</span>
        <Money value={countsTotal(data.float)} className="font-semibold" />
      </button>
      <p className="px-1 text-xs leading-relaxed text-muted">收銀台預備金每月 1 號都回到同樣金額，不算收入也不算支出。</p>

      {sheet && <EntrySheet month={month} kind={sheet.kind} entry={sheet.entry} onClose={() => setSheet(null)} />}
    </div>
  )
}

function Row({ e, onClick }: { e: Entry; onClick: () => void }) {
  const title = e.cat === 'salary' ? e.payee || '未填寫' : e.note || CAT_LABEL[e.cat].replace('（存入）', '')
  const hint = e.cat === 'salary' ? e.note : undefined
  return (
    <button onClick={onClick} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-sunken" aria-label={`${CAT_LABEL[e.cat]} ${title} ${money(e.amount)}，點一下修改`}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${CAT_DOT[e.cat]}`} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px]">{title}</span>
        {hint && <span className="block truncate text-xs text-muted">{hint}</span>}
      </span>
      <Money value={e.amount} className={`text-[15px] ${e.cat === 'income' ? 'text-pos' : ''}`} />
    </button>
  )
}

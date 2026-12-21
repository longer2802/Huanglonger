// 歷史明細：月份切換、分類篩選、依日期分組、編輯刪除
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, ReceiptText } from 'lucide-react'
import { CATS, CAT_ORDER, METHODS, SUB_MAP, type Cat } from '../lib/categories'
import { mdLabel, monthLabel, monthOf, shiftMonth, todayStr } from '../lib/date'
import { monthRange, operatingProfit, summarize } from '../lib/finance'
import { settingsFor, txnsIn, vendorName, type AppData, type Txn } from '../lib/store'
import { Badge, Button, Card, Chips, Empty, Money } from '../ui/kit'
import { CAT_BG } from '../ui/tokens'

export function Records({ data, onEdit, onAdd }: { data: AppData; onEdit: (t: Txn) => void; onAdd: () => void }) {
  const cur = todayStr().slice(0, 7)
  const [month, setMonth] = useState(cur)
  const [filter, setFilter] = useState<'all' | Cat>('all')
  const earliest = data.txns.reduce((a, t) => (monthOf(t.date) < a ? monthOf(t.date) : a), cur)
  const [from, to] = monthRange(month)
  const sum = useMemo(() => summarize(data.txns, from, to), [data.txns, from, to])
  const profit = operatingProfit(settingsFor(data, month), sum)
  const list = useMemo(
    () => txnsIn(data, month).filter((t) => filter === 'all' || t.cat === filter).sort((a, b) => b.date.localeCompare(a.date) || a.createdAt - b.createdAt),
    [data, month, filter],
  )
  const days = useMemo(() => {
    const m = new Map<string, Txn[]>()
    for (const t of list) m.set(t.date, [...(m.get(t.date) ?? []), t])
    return [...m.entries()]
  }, [list])
  const isPast = month < cur

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-line bg-surface p-1">
        <button className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 disabled:opacity-30" onClick={() => setMonth(shiftMonth(month, -1))} disabled={month <= earliest} aria-label="上個月">
          <ChevronLeft size={22} />
        </button>
        <span className="text-[17px] font-semibold">{monthLabel(month)}</span>
        <button className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 disabled:opacity-30" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= cur} aria-label="下個月">
          <ChevronRight size={22} />
        </button>
      </div>

      <Card className="p-4" aria-label="月份摘要">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-semibold text-muted">{isPast ? '月結果' : '本月到目前'}</p>
          {sum.count > 0 && <Badge tone={sum.balance >= 0 ? 'brand' : 'neg'}>{sum.balance >= 0 ? '收支為正' : '收支為負'}</Badge>}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <Pair label="營業收入" v={sum.income} />
          <Pair label="實際入帳" v={sum.incomeReceived} />
          <Pair label="進貨金額" v={sum.purchase} />
          <Pair label="額外支出" v={sum.expense} />
          <Pair label="已付款支出" v={sum.cashOut} />
          <Pair label="當月未付" v={sum.unpaidInRange} />
          <Pair label="收支結餘" v={sum.balance} strong />
          <Pair label="商品損耗" v={sum.loss} />
        </div>
        <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
          {profit.available ? (
            <>
              實際營業利潤 <Money value={profit.profit} className="font-semibold text-ink" />（已用期初／期末庫存計算）
            </>
          ) : (
            `${profit.reason}；收支結餘不等於淨利。`
          )}
        </p>
      </Card>

      <div className="-mx-4 overflow-x-auto px-4">
        <Chips
          label="分類篩選"
          value={filter}
          onChange={setFilter}
          options={[{ value: 'all' as const, label: '全部' }, ...CAT_ORDER.map((c) => ({ value: c, label: CATS[c].label }))]}
        />
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">交易明細 <span className="text-sm font-normal text-muted">{list.length} 筆</span></h2>
        <Button kind="ghost" size="sm" icon={Plus} onClick={onAdd}>
          手動新增
        </Button>
      </div>

      {days.length === 0 ? (
        <Empty icon={ReceiptText} title="這個月還沒有紀錄" hint="回首頁用語音或文字記帳" />
      ) : (
        days.map(([date, txns]) => {
          const inc = txns.filter((t) => t.cat === 'income').reduce((a, t) => a + t.amount, 0)
          const out = txns.filter((t) => t.cat === 'purchase' || t.cat === 'expense').reduce((a, t) => a + t.amount, 0)
          return (
            <section key={date} aria-label={mdLabel(date)}>
              <div className="mb-1.5 flex items-baseline justify-between px-1 text-xs text-muted">
                <span className="text-[13px] font-semibold text-ink-2">{mdLabel(date)}</span>
                <span>
                  收入 <Money value={inc} /> ・ 支出 <Money value={out} />
                </span>
              </div>
              <Card className="divide-y divide-line">
                {txns.map((t) => (
                  <button key={t.id} onClick={() => onEdit(t)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-sunken">
                    <span className={`h-8 w-1 shrink-0 rounded-full ${CAT_BG[t.cat]}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px]">{t.cat === 'purchase' ? vendorName(data, t) ?? t.name : t.name}</span>
                      <span className="mt-0.5 flex flex-wrap gap-1">
                        <Badge>{SUB_MAP[t.sub].label}</Badge>
                        {t.cat === 'purchase' && vendorName(data, t) && vendorName(data, t) !== t.name && <Badge>{t.name}</Badge>}
                        {t.method && <Badge>{METHODS[t.method]}</Badge>}
                        {!t.paid && (t.cat === 'income' || t.cat === 'purchase' || t.cat === 'expense') && (
                          <Badge tone="warn">{t.cat === 'income' ? '未入帳' : '未付款'}</Badge>
                        )}
                        {t.paid && t.paidDate && t.paidDate !== t.date && <Badge tone="brand">{mdLabel(t.paidDate)} {t.cat === 'income' ? '入帳' : '付清'}</Badge>}
                      </span>
                    </span>
                    <Money value={t.cat === 'income' || t.cat === 'loss' || (t.cat === 'nonop' && (t.sub === 'ownerIn' || t.sub === 'loan')) ? t.amount : -t.amount} className={`text-[16px] font-semibold ${t.cat === 'income' ? 'text-pos' : 'text-ink'}`} signed={t.cat === 'income'} />
                  </button>
                ))}
              </Card>
            </section>
          )
        })
      )}
    </div>
  )
}

function Pair({ label, v, strong }: { label: string; v: number; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-ink-2">{label}</span>
      <Money value={v} className={`${strong ? 'text-[17px] font-bold' : 'font-semibold'} ${v < 0 ? 'text-neg' : 'text-ink'}`} />
    </div>
  )
}

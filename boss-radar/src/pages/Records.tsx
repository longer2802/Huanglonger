// 每日紀錄：月曆（營業／公休／達標）＋ 選取日期的營收與明細
import { useState } from 'react'
import { CalendarOff, CalendarPlus, ChevronLeft, ChevronRight, CircleCheck, Plus, ReceiptText, Undo2 } from 'lucide-react'
import { ceilMoney, costIncluded, isOpen, monthPlan } from '../lib/breakeven'
import { SUB_MAP } from '../lib/categories'
import { daysInMonth, mdLabel, monthLabel, monthOf, shiftMonth } from '../lib/date'
import { holidayName } from '../lib/holidays'
import { fmt, pct } from '../lib/format'
import { overridesFor, profileFor, txnsIn, vendorName, type AppData, type Txn } from '../lib/store'
import { Badge, Button, Card, Empty, Money } from '../ui/kit'
import { CAT_BG } from '../ui/tokens'

const WEEK = ['日', '一', '二', '三', '四', '五', '六']

export function Records({
  data,
  today,
  onEdit,
  onAdd,
  onToggleDay,
  onSettle,
}: {
  data: AppData
  today: string
  onEdit: (t: Txn) => void
  onAdd: (date: string) => void
  onToggleDay: (date: string) => void
  onSettle: (date: string, on: boolean) => void
}) {
  const cur = monthOf(today)
  const [month, setMonth] = useState(cur)
  const [picked, setPicked] = useState<string | null>(null)
  const earliest = data.txns.reduce((a, t) => (monthOf(t.date) < a ? monthOf(t.date) : a), cur)
  const profile = profileFor(data, month)
  const ov = overridesFor(data, month)
  const plan = monthPlan({ profile, month, txns: data.txns, overrides: ov, today, settled: data.settled, startDate: data.startDate })
  const txns = txnsIn(data, month)
  const sel = picked && monthOf(picked) === month ? picked : month === cur ? today : `${month}-01`
  const point = plan.series.find((p) => p.date === sel)
  const dayTxns = txns.filter((t) => t.date === sel).sort((a, b) => a.createdAt - b.createdAt)
  const rev = (date: string) => txns.reduce((a, t) => (t.date === date && t.cat === 'income' ? a + t.amount : a), 0)
  const first = new Date(`${month}-01T00:00:00`).getDay()
  const n = daysInMonth(month)
  const open = isOpen(profile, sel, ov)
  const rate = plan.breakeven > 0 ? plan.revenue / plan.breakeven : null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-line bg-surface p-1">
        <button
          className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 disabled:opacity-30"
          onClick={() => setMonth(shiftMonth(month, -1))}
          disabled={month <= earliest}
          aria-label="上個月"
        >
          <ChevronLeft size={22} />
        </button>
        <span className="text-[17px] font-semibold">{monthLabel(month)}</span>
        <button
          className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 disabled:opacity-30"
          onClick={() => setMonth(shiftMonth(month, 1))}
          disabled={month > cur}
          aria-label="下個月"
        >
          <ChevronRight size={22} />
        </button>
      </div>

      <Card className="grid grid-cols-3 gap-2 p-4 text-sm" aria-label="月份摘要">
        <div>
          <p className="text-xs text-muted">累計營收</p>
          <Money value={plan.revenue} className="font-semibold" />
        </div>
        <div>
          <p className="text-xs text-muted">損益兩平營收</p>
          {plan.ok ? <Money value={ceilMoney(plan.breakeven)} className="font-semibold" /> : <span>—</span>}
        </div>
        <div>
          <p className="text-xs text-muted">達成率・營業日</p>
          <span className="num font-semibold">
            {plan.ok ? pct(rate) : '—'}・{plan.D} 天
          </span>
        </div>
        {plan.phase === 'past' && plan.ok && plan.forecast !== null && (
          <p className="col-span-3 border-t border-line pt-2 text-xs text-ink-2">
            月結估算損益{' '}
            <Money value={plan.forecast} className={`font-semibold ${plan.forecast < 0 ? 'text-neg' : 'text-pos'}`} />
            （依當月損益模型與實際營收）
          </p>
        )}
      </Card>

      <Card className="p-3" aria-label="營業日月曆">
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted" aria-hidden>
          {WEEK.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: first }, (_, i) => (
            <span key={`e${i}`} />
          ))}
          {Array.from({ length: n }, (_, i) => {
            const date = `${month}-${String(i + 1).padStart(2, '0')}`
            const o = isOpen(profile, date, ov)
            const r = rev(date)
            const st = plan.series.find((p) => p.date === date)?.status
            const tone = !o
              ? 'bg-sunken text-muted'
              : st === 'met'
                ? 'bg-brand-soft text-brand'
                : st === 'missed'
                  ? 'bg-neg-soft text-neg'
                  : 'bg-surface text-ink'
            return (
              <button
                key={date}
                onClick={() => setPicked(date)}
                aria-label={`${mdLabel(date)}${o ? '' : '公休'}${r ? `，營收 ${fmt(r)} 元` : ''}`}
                aria-pressed={date === sel}
                className={`flex h-14 flex-col items-center justify-center rounded-lg border text-[13px] ${tone} ${
                  date === sel ? 'border-brand ring-1 ring-brand' : date === today ? 'border-ink-2' : 'border-line'
                }`}
              >
                <span className="font-semibold">{i + 1}</span>
                <span className="num text-[10px] leading-tight">{!o ? '休' : r ? fmt(r) : ''}</span>
              </button>
            )
          })}
        </div>
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-2">
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-brand-soft ring-1 ring-brand/30" aria-hidden />達標</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-neg-soft ring-1 ring-neg/30" aria-hidden />未達標</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-sunken ring-1 ring-line" aria-hidden />公休</span>
        </p>
      </Card>

      <section aria-label={`${mdLabel(sel)} 紀錄`} className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[17px] font-semibold">
            {mdLabel(sel)}
            {holidayName(sel) && <span className="ml-1.5 text-xs font-normal text-muted">{holidayName(sel)}</span>}
          </h2>
          <Badge tone={open ? 'brand' : 'muted'}>{open ? '營業日' : '公休'}</Badge>
        </div>
        <Card className="space-y-3 p-4">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-ink-2">當日營收</span>
            <Money value={rev(sel)} className="text-[17px] font-bold" />
          </div>
          {point?.target !== null && point?.target !== undefined && (
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-ink-2">當天開始時的目標</span>
              <span className="num font-semibold">
                ${fmt(ceilMoney(point.target))}
                {point.status !== 'today' && (
                  <span className={`ml-1.5 text-xs ${point.status === 'met' ? 'text-pos' : 'text-neg'}`}>{point.status === 'met' ? '達標' : '未達標'}</span>
                )}
              </span>
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <Button kind="secondary" size="sm" icon={open ? CalendarOff : CalendarPlus} onClick={() => onToggleDay(sel)}>
              {open ? '設為公休' : '改為營業日'}
            </Button>
            {sel === today &&
              (data.settled.includes(today) ? (
                <Button kind="secondary" size="sm" icon={Undo2} onClick={() => onSettle(today, false)}>
                  取消今日結帳
                </Button>
              ) : (
                <Button kind="secondary" size="sm" icon={CircleCheck} onClick={() => onSettle(today, true)}>
                  完成今日結帳
                </Button>
              ))}
          </div>
        </Card>

        {dayTxns.length === 0 ? (
          <Empty icon={ReceiptText} title="這天沒有紀錄" action={<Button size="sm" icon={Plus} onClick={() => onAdd(sel)}>新增這天的紀錄</Button>} />
        ) : (
          <>
            <Card className="divide-y divide-line">
              {dayTxns.map((t) => {
                const inc = costIncluded(t, profile)
                const vn = t.cat === 'purchase' ? vendorName(data, t) : undefined
                return (
                  <button key={t.id} onClick={() => onEdit(t)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-sunken">
                    <span className={`h-8 w-1 shrink-0 rounded-full ${CAT_BG[t.cat]}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px]">{vn ?? t.name}</span>
                      <span className="mt-0.5 flex flex-wrap gap-1">
                        <Badge>{SUB_MAP[t.sub].label}</Badge>
                        {t.cat === 'purchase' && <Badge>變動成本，不另扣</Badge>}
                        {(t.cat === 'expense' || t.cat === 'loss') && <Badge tone={inc ? 'muted' : 'warn'}>{inc ? '已含在成本模型' : '額外費用・提高目標'}</Badge>}
                        {t.cat === 'nonop' && <Badge>非營業，不計入</Badge>}
                      </span>
                    </span>
                    <Money value={t.amount} className={`text-[16px] font-semibold ${t.cat === 'income' ? 'text-pos' : 'text-ink'}`} />
                  </button>
                )
              })}
            </Card>
            <Button kind="ghost" size="sm" icon={Plus} onClick={() => onAdd(sel)}>
              新增這天的紀錄
            </Button>
          </>
        )}
      </section>
    </div>
  )
}

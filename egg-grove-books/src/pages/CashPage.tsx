import { useState } from 'react'
import { CalendarClock, Check, Minus, Pencil, Plus, RotateCcw } from 'lucide-react'
import { Badge, Button, Card, Dialog, Money, SectionTitle, Sheet } from '../ui/kit'
import { MonthStepper } from '../ui/common'
import { DENOMS, addMonths, cashDiff, countsPieces, countsTotal, isBill, monthLabel, type Counts, type Denom, type Month } from '../lib/books'
import { update, useData } from '../lib/store'
import { fmt, money } from '../lib/format'
import { toast } from '../ui/toast'

const unit = (d: Denom) => (isBill(d) ? '張' : '個')

export function CashPage({ month, setMonth }: { month: Month; setMonth: (m: Month) => void }) {
  const data = useData()
  const saved = data.counts[month]
  const [draft, setDraft] = useState<{ month: Month; counts: Counts } | null>(null)
  const [editStd, setEditStd] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const counted = draft?.month === month ? draft.counts : saved?.counts ?? { ...data.float }
  const dirty = draft?.month === month
  const standard = saved && !dirty ? saved.standard : data.float
  const r = cashDiff(standard, counted)

  const setCount = (d: Denom, v: number) => setDraft({ month, counts: { ...counted, [d]: Math.max(0, Math.min(99999, Math.floor(v) || 0)) } })
  const save = () => {
    update((x) => ({ ...x, counts: { ...x.counts, [month]: { month, counts: counted, standard: { ...x.float }, at: Date.now() } } }))
    setDraft(null)
    toast.ok(`${monthLabel(month)} 月底盤點已儲存`)
  }
  const history = Object.values(data.counts).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 12)

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[13px] text-muted">標準收銀台預備金</p>
            <Money value={countsTotal(data.float)} className="block text-[34px] font-bold leading-tight" />
            <p className="mt-1 text-xs text-muted">每月 1 號都重新回到這個金額（共 {fmt(countsPieces(data.float))} 張／個）</p>
          </div>
          <Button size="sm" kind="secondary" icon={Pencil} className="shrink-0 whitespace-nowrap" onClick={() => setEditStd(true)}>修改</Button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-line pt-4 text-[14px]" data-testid="std-table">
          {DENOMS.filter((d) => data.float[d] > 0).map((d) => (
            <div key={d} className="flex justify-between"><span className="text-ink-2">${d} × {data.float[d]} {unit(d)}</span><Money value={d * data.float[d]} /></div>
          ))}
        </div>
      </Card>

      <section>
        <SectionTitle title="月底盤點" sub="點完收銀台後輸入每種面額的數量" />
        <MonthStepper month={month} onChange={(m) => { setMonth(m); }} sub={saved ? `已盤點・${new Date(saved.at).toLocaleDateString('zh-TW')}` : '尚未盤點'} />
      </section>

      <Card className="divide-y divide-line overflow-hidden" data-testid="count-list">
        {r.rows.map((row) => (
          <div key={row.denom} className="flex items-center gap-2 px-3 py-2.5">
            <div className="w-[4.6rem] shrink-0">
              <p className="num text-[17px] font-semibold">${row.denom}</p>
              <p className="text-[11px] text-muted">{isBill(row.denom) ? '紙鈔' : '硬幣'}・標準 {row.standard}</p>
            </div>
            <div className="flex items-center gap-1">
              <button aria-label={`${row.denom} 元減 1`} onClick={() => setCount(row.denom, row.counted - 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-line active:bg-sunken"><Minus size={16} /></button>
              <input
                inputMode="numeric"
                aria-label={`${row.denom} 元數量`}
                value={String(row.counted)}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setCount(row.denom, Number(e.target.value.replace(/\D/g, '')))}
                className="num h-10 w-14 rounded-[10px] border border-line bg-surface text-center font-semibold outline-none focus:border-brand"
              />
              <button aria-label={`${row.denom} 元加 1`} onClick={() => setCount(row.denom, row.counted + 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-line active:bg-sunken"><Plus size={16} /></button>
            </div>
            <div className="min-w-0 flex-1 text-right" data-testid={`diff-${row.denom}`}>
              {row.diff === 0 ? (
                <span className="text-xs text-muted">剛好</span>
              ) : row.diff > 0 ? (
                <span className="text-xs font-semibold text-brand">多 {row.diff} {unit(row.denom)}<br /><span className="font-normal">取出 {money(row.amount)}</span></span>
              ) : (
                <span className="text-xs font-semibold text-neg">少 {-row.diff} {unit(row.denom)}<br /><span className="font-normal">要補 {money(-row.amount)}</span></span>
              )}
            </div>
          </div>
        ))}
      </Card>

      <Card className="p-4" data-testid="cash-summary">
        <div className="grid grid-cols-2 gap-3">
          <div><p className="text-[13px] text-muted">實點總額</p><Money value={r.countedTotal} className="text-xl font-semibold" /></div>
          <div><p className="text-[13px] text-muted">與標準相差</p><Money value={r.net} signed className={`text-xl font-semibold ${r.net < 0 ? 'text-neg' : ''}`} /></div>
        </div>
        <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
          {r.balanced ? (
            <p className="flex items-center gap-1.5 font-semibold text-brand"><Check size={16} aria-hidden />每種面額都等於標準，{monthLabel(addMonths(month, 1))} 1 號直接開店</p>
          ) : (
            <>
              {r.takeOut > 0 && <p>多出的面額先取出：<b className="num">{money(r.takeOut)}</b></p>}
              {r.topUp > 0 && <p>不足的面額要換零錢補齊：<b className="num text-neg">{money(r.topUp)}</b></p>}
              <p className="text-xs text-muted">補齊後，{monthLabel(addMonths(month, 1))} 1 號收銀台回到 {money(countsTotal(data.float))}</p>
            </>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-[auto_1fr] gap-2">
        <Button kind="secondary" icon={RotateCcw} onClick={() => setConfirmReset(true)}>帶入標準</Button>
        <Button size="lg" onClick={save} disabled={!dirty && !!saved}>{saved && !dirty ? '已儲存' : '儲存月底盤點'}</Button>
      </div>
      <p className="px-1 text-xs leading-relaxed text-muted">預備金是放在收銀台找零用的錢，每月重置，不算收入也不算支出，不影響淨利。</p>

      {history.length > 0 && (
        <section>
          <SectionTitle title="盤點紀錄" />
          <Card className="divide-y divide-line">
            {history.map((h) => {
              const d = cashDiff(h.standard, h.counts)
              return (
                <button key={h.month} onClick={() => setMonth(h.month)} className="flex min-h-12 w-full items-center gap-2 px-4 text-left active:bg-sunken">
                  <CalendarClock size={16} className="text-muted" aria-hidden />
                  <span className="flex-1 text-[15px]">{monthLabel(h.month)}</span>
                  {d.balanced ? <Badge tone="brand">剛好</Badge> : <Money value={d.net} signed className={`text-sm font-semibold ${d.net < 0 ? 'text-neg' : ''}`} />}
                </button>
              )
            })}
          </Card>
        </section>
      )}

      {editStd && <StandardSheet onClose={() => setEditStd(false)} />}
      {confirmReset && (
        <Dialog title="帶入標準數量？" confirmLabel="帶入" cancelLabel="取消" onCancel={() => setConfirmReset(false)} onConfirm={() => { setDraft({ month, counts: { ...data.float } }); setConfirmReset(false) }}>
          <p className="text-center text-ink-2">把每種面額的數量改回標準預備金，方便從標準開始調整。</p>
        </Dialog>
      )}
    </div>
  )
}

function StandardSheet({ onClose }: { onClose: () => void }) {
  const data = useData()
  const [c, setC] = useState<Counts>({ ...data.float })
  const set = (d: Denom, v: number) => setC({ ...c, [d]: Math.max(0, Math.min(99999, Math.floor(v) || 0)) })
  return (
    <Sheet
      title="標準收銀台預備金"
      onClose={onClose}
      footer={<div className="pb-1"><Button size="lg" className="w-full" onClick={() => { update((x) => ({ ...x, float: c })); toast.ok(`標準預備金改為 ${money(countsTotal(c))}`); onClose() }}>儲存（共 {money(countsTotal(c))}）</Button></div>}
    >
      <p className="mb-3 text-sm text-ink-2">每月 1 號開店時，收銀台要準備的每種面額數量。已儲存的舊盤點紀錄不會被改變。</p>
      <Card className="divide-y divide-line">
        {DENOMS.map((d) => (
          <div key={d} className="flex items-center gap-2 px-3 py-2">
            <span className="num w-16 text-[16px] font-semibold">${d}</span>
            <button aria-label={`標準 ${d} 元減 1`} onClick={() => set(d, c[d] - 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-line"><Minus size={16} /></button>
            <input inputMode="numeric" aria-label={`標準 ${d} 元數量`} value={String(c[d])} onFocus={(e) => e.target.select()} onChange={(e) => set(d, Number(e.target.value.replace(/\D/g, '')))} className="num h-10 w-14 rounded-[10px] border border-line text-center font-semibold outline-none focus:border-brand" />
            <button aria-label={`標準 ${d} 元加 1`} onClick={() => set(d, c[d] + 1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-line"><Plus size={16} /></button>
            <span className="text-xs text-muted">{unit(d)}</span>
            <Money value={d * c[d]} className="flex-1 text-right text-sm" />
          </div>
        ))}
      </Card>
    </Sheet>
  )
}

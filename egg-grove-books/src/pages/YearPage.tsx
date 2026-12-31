import { useState } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import { Button, Card, Money, SectionTitle } from '../ui/kit'
import { CAT_DOT, Stepper } from '../ui/common'
import { CAT_LABEL, EXPENSE_CATS, yearCsv, yearSummary, type Month } from '../lib/books'
import { useData } from '../lib/store'
import { money, signedMoney } from '../lib/format'
import { toast } from '../ui/toast'

export function YearPage({ year, setYear, openMonth }: { year: number; setYear: (y: number) => void; openMonth: (m: Month) => void }) {
  const data = useData()
  const y = yearSummary(data, year)
  const [sel, setSel] = useState<number | null>(null)

  const exportCsv = () => {
    const blob = new Blob([yearCsv(data, year)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `艾格森內帳-${year}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    toast.ok('已匯出 CSV，可用 Excel 或 Numbers 開啟')
  }

  return (
    <div className="space-y-5">
      <Stepper label="年度" value={`${year} 年`} onPrev={() => setYear(year - 1)} onNext={() => setYear(year + 1)} />

      <Card className="p-5">
        <p className="text-[13px] text-muted">{year} 年稅後盈餘合計（1～12 月）</p>
        <Money value={y.surplus} className={`block text-[34px] font-bold leading-tight ${y.surplus < 0 ? 'text-neg' : 'text-ink'}`} />
        <p className="mt-1 text-xs text-muted">
          {y.activeMonths ? `${y.activeMonths} 個月有紀錄，平均每月 ${money(y.avgSurplus)}` : '今年還沒有紀錄'}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4">
          <div><p className="text-[13px] text-muted">全年收入</p><Money value={y.income} className="text-xl font-semibold text-pos" /></div>
          <div><p className="text-[13px] text-muted">全年支出</p><Money value={y.expense} className="text-xl font-semibold" /></div>
        </div>
      </Card>

      <section>
        <SectionTitle title="每月盈餘" sub="點長條看數字" />
        <Card className="p-4">
          <p className="mb-2 h-5 text-sm text-ink-2" aria-live="polite">
            {sel === null ? '綠色是賺錢、紅色是虧損' : `${sel + 1} 月：${signedMoney(y.months[sel].surplus)}（累計 ${signedMoney(y.cumulative[sel])}）`}
          </p>
          <Bars values={y.months.map((m) => m.surplus)} sel={sel} onSel={setSel} />
        </Card>
      </section>

      <section>
        <SectionTitle title="月份明細" sub="點一個月份查看當月收支" />
        <Card className="overflow-hidden">
          <div className="grid grid-cols-[3rem_1fr_1fr_1fr] gap-2 border-b border-line bg-sunken/60 px-4 py-2 text-xs font-semibold text-muted">
            <span>月份</span><span className="text-right">收入</span><span className="text-right">支出</span><span className="text-right">盈餘</span>
          </div>
          <div className="divide-y divide-line" data-testid="year-table">
            {y.months.map((m, i) => (
              <button key={m.month} onClick={() => openMonth(m.month)} className="grid min-h-12 w-full grid-cols-[3rem_1fr_1fr_1fr] items-center gap-2 px-4 text-left text-[14px] active:bg-sunken">
                <span className="text-ink-2">{i + 1} 月</span>
                <Money value={m.hasData ? m.income : null} className="text-right" />
                <Money value={m.hasData ? m.expense : null} className="text-right" />
                <Money value={m.hasData ? m.surplus : null} className={`text-right font-semibold ${m.surplus < 0 ? 'text-neg' : ''}`} />
              </button>
            ))}
          </div>
          <div className="grid grid-cols-[3rem_1fr_1fr_1fr] gap-2 border-t-2 border-line bg-brand-soft px-4 py-3 text-[14px] font-bold" data-testid="year-total">
            <span>全年</span>
            <Money value={y.income} className="text-right" />
            <Money value={y.expense} className="text-right" />
            <Money value={y.surplus} className={`text-right ${y.surplus < 0 ? 'text-neg' : ''}`} />
          </div>
        </Card>
      </section>

      {y.expense > 0 && (
        <section>
          <SectionTitle title="全年支出結構" />
          <Card className="space-y-3 p-4">
            {EXPENSE_CATS.filter((c) => y.byCat[c] > 0).sort((a, b) => y.byCat[b] - y.byCat[a]).map((c) => {
              const r = y.byCat[c] / y.expense
              return (
                <div key={c}>
                  <div className="flex items-center gap-2 text-sm">
                    <span className={`h-2 w-2 rounded-full ${CAT_DOT[c]}`} aria-hidden />
                    <span className="flex-1">{CAT_LABEL[c]}</span>
                    <Money value={y.byCat[c]} className="font-semibold" />
                    <span className="num w-11 text-right text-xs text-muted">{Math.round(r * 100)}%</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-sunken"><div className="h-1.5 rounded-full bg-brand-2" style={{ width: `${Math.max(1, r * 100)}%` }} /></div>
                </div>
              )
            })}
          </Card>
        </section>
      )}

      {y.salaryByPayee.length > 0 && (
        <section>
          <SectionTitle title="全年薪水（依人）" />
          <Card className="divide-y divide-line">
            {y.salaryByPayee.map((p) => (
              <div key={p.payee} className="flex min-h-12 items-center px-4 text-[15px]"><span className="flex-1">{p.payee}</span><Money value={p.amount} className="font-semibold" /></div>
            ))}
          </Card>
        </section>
      )}

      <Button kind="secondary" className="w-full" icon={FileSpreadsheet} onClick={exportCsv}>匯出 {year} 年 CSV（Excel）</Button>
    </div>
  )
}

/** 12 個月盈餘長條圖：單一數列，正負以顏色＋方向區分；資料表在下方 */
function Bars({ values, sel, onSel }: { values: number[]; sel: number | null; onSel: (i: number | null) => void }) {
  const W = 336, H = 150, pad = 18
  const max = Math.max(1, ...values.map(Math.abs))
  const hasNeg = values.some((v) => v < 0)
  const zero = hasNeg ? pad + (H - pad * 2) / 2 : H - pad
  const span = hasNeg ? (H - pad * 2) / 2 : H - pad * 2
  const bw = W / 12
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="每月盈餘長條圖">
      <line x1="0" x2={W} y1={zero} y2={zero} stroke="#e3dfd6" />
      {values.map((v, i) => {
        const h = Math.max(v === 0 ? 0 : 2, (Math.abs(v) / max) * span)
        const x = i * bw + 4
        const y = v >= 0 ? zero - h : zero
        return (
          <g key={i} onClick={() => onSel(sel === i ? null : i)} onMouseEnter={() => onSel(i)} className="cursor-pointer">
            <rect x={i * bw} y={0} width={bw} height={H} fill="transparent" />
            <rect x={x} y={y} width={bw - 8} height={h} rx={3} fill={v < 0 ? '#a3432f' : '#2e6b4e'} opacity={sel === null || sel === i ? 1 : 0.35} />
            <text x={i * bw + bw / 2} y={H - 3} textAnchor="middle" fontSize="10" fill="#747a75">{i + 1}</text>
          </g>
        )
      })}
    </svg>
  )
}

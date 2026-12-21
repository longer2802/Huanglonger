// 損益試算：即時模擬，不會改變正式設定；使用者確認後才套用
import { useState } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { ceilMoney, simulate, type Profile, type SimInput, type SimResult } from '../lib/breakeven'
import { fmt, pct } from '../lib/format'
import { AmountInput, Button, Card, Chips, ListGroup, ListRow, Sheet } from '../ui/kit'
import { ErrorNote } from '../ui/ModelForms'

export function Simulator({
  base,
  profile,
  onApply,
}: {
  /** 目前正式設定換算成的試算參數 */
  base: SimInput
  profile: Profile
  /** 回傳錯誤訊息或 null */
  onApply: (p: Profile) => string | null
}) {
  const [s, setS] = useState<SimInput>(base)
  const [hire, setHire] = useState(30000)
  const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = (p: Partial<SimInput>) => setS((x) => ({ ...x, ...p }))
  const now = simulate(base)
  const sim = simulate(s)
  const changed = JSON.stringify(s) !== JSON.stringify(base)

  const scenarios: { label: string; run: () => void }[] = [
    { label: '售價 +5 元', run: () => set({ price: s.price + 5 }) },
    {
      label: '食材成本 −5%',
      run: () => (s.mode === 'unit' ? set({ unitCost: Math.round(s.unitCost * 0.95 * 100) / 100 }) : set({ costRate: Math.round(s.costRate * 0.95 * 100) / 100 })),
    },
    { label: '多聘一位員工', run: () => set({ fixed: s.fixed + hire }) },
    { label: '每月少營業 2 天', run: () => set({ days: Math.max(1, s.days - 2) }) },
    { label: '每月多賺 3 萬', run: () => set({ targetProfit: s.targetProfit + 30000 }) },
  ]

  const apply = () => {
    const delta = s.fixed - base.fixed
    const other = profile.fixed.other + delta
    if (other < 0) {
      setErr('固定成本減少的金額超過「其他固定成本」，請到基本設定逐項修改。')
      return
    }
    const next: Profile = {
      ...profile,
      mode: s.mode,
      price: s.price,
      unitCost: s.unitCost,
      costRate: s.costRate,
      fixed: { ...profile.fixed, other },
      goal: s.targetProfit > 0 ? 'profit' : 'breakeven',
      targetProfit: s.targetProfit,
    }
    const e = onApply(next)
    if (e) setErr(e)
    else setConfirm(false)
  }

  return (
    <div className="space-y-4">
      <p className="px-1 text-sm text-ink-2">調整數字即時看結果。試算不會改動正式設定，確認後才會套用。</p>

      <div className="-mx-4 overflow-x-auto px-4" role="group" aria-label="快速情境">
        <div className="flex w-max gap-1.5">
          {scenarios.map((x) => (
            <button key={x.label} onClick={x.run} className="h-9 rounded-full border border-brand/30 bg-brand-soft px-3 text-sm font-medium whitespace-nowrap text-brand active:bg-brand/15">
              {x.label}
            </button>
          ))}
        </div>
      </div>

      <ResultCard now={now} sim={sim} goal={s.targetProfit > 0} />

      <div>
        <Chips
          label="變動成本計算方式"
          value={s.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: 'unit', label: '每份售價與成本' },
            { value: 'rate', label: '變動成本率' },
          ]}
        />
      </div>
      <ListGroup>
        <ListRow label="平均每份售價">
          <AmountInput className="w-28" label="試算平均每份售價" value={s.price || null} onChange={(v) => set({ price: v ?? 0 })} />
        </ListRow>
        {s.mode === 'unit' ? (
          <ListRow label="平均每份變動成本">
            <AmountInput className="w-28" label="試算平均每份變動成本" value={s.unitCost || null} onChange={(v) => set({ unitCost: v ?? 0 })} />
          </ListRow>
        ) : (
          <ListRow label="變動成本率">
            <AmountInput className="w-24" label="試算變動成本率" suffix="%" value={s.costRate} onChange={(v) => set({ costRate: v ?? 0 })} />
          </ListRow>
        )}
        <ListRow label="每月固定成本">
          <AmountInput className="w-32" label="試算每月固定成本" value={s.fixed} onChange={(v) => set({ fixed: v ?? 0 })} />
        </ListRow>
        <ListRow label="每月營業天數">
          <AmountInput className="w-24" label="試算每月營業天數" suffix="天" value={s.days} onChange={(v) => set({ days: Math.min(31, v ?? 0) })} />
        </ListRow>
        <ListRow label="每月目標利潤" hint="0＝損益兩平">
          <AmountInput className="w-32" label="試算每月目標利潤" value={s.targetProfit} onChange={(v) => set({ targetProfit: v ?? 0 })} />
        </ListRow>
        <ListRow label="一位員工月薪" hint="「多聘一位員工」情境使用">
          <AmountInput className="w-32" label="一位員工月薪" value={hire} onChange={(v) => setHire(v ?? 0)} />
        </ListRow>
      </ListGroup>

      <div className="grid grid-cols-[auto_1fr] gap-2">
        <Button kind="secondary" icon={RotateCcw} disabled={!changed} onClick={() => setS(base)}>
          回到目前設定
        </Button>
        <Button icon={Check} disabled={!changed || !sim.ok} onClick={() => {
            setErr(null)
            setConfirm(true)
          }}>
          套用到正式設定
        </Button>
      </div>

      {confirm && (
        <Sheet
          title="套用試算結果？"
          onClose={() => setConfirm(false)}
          footer={
            <div className="grid grid-cols-2 gap-2 pb-1">
              <Button kind="secondary" onClick={() => setConfirm(false)}>
                取消
              </Button>
              <Button onClick={apply}>確認套用</Button>
            </div>
          }
        >
          <ul className="space-y-2 text-[15px] text-ink-2">
            <li>售價、變動成本、目標利潤會改成試算的數字。</li>
            {s.fixed !== base.fixed && <li>固定成本差額 ${fmt(s.fixed - base.fixed)} 會調整在「其他固定成本」。</li>}
            {s.days !== base.days && <li>營業天數不會自動改變，請到「每日紀錄」月曆調整實際公休日。</li>}
            <li>今天以前的營收紀錄不會改變，本月目標會立即重新計算。</li>
          </ul>
          {err && (
            <div className="mt-3">
              <ErrorNote text={err} />
            </div>
          )}
        </Sheet>
      )}
    </div>
  )
}

function ResultCard({ now, sim, goal }: { now: SimResult; sim: SimResult; goal: boolean }) {
  if (!sim.ok) return <ErrorNote text={sim.reason} />
  const rows: { k: string; v: number | null; b: number | null; unit?: string; strong?: boolean }[] = [
    { k: '每月損益兩平營收', v: ceilMoney(sim.breakeven), b: now.ok ? ceilMoney(now.breakeven) : null },
    { k: '每日需要營業額', v: ceilMoney(sim.daily), b: now.ok ? ceilMoney(now.daily) : null, strong: true },
    { k: '每日需要銷售', v: sim.dailyUnits, b: now.ok ? now.dailyUnits : null, unit: '份', strong: true },
    { k: '每月需要銷售', v: sim.monthlyUnits, b: now.ok ? now.monthlyUnits : null, unit: '份' },
  ]
  if (goal)
    rows.push(
      { k: '達成目標利潤所需營收', v: ceilMoney(sim.target), b: now.ok ? ceilMoney(now.target) : null },
      { k: '含利潤每日需要', v: ceilMoney(sim.targetDaily), b: now.ok ? ceilMoney(now.targetDaily) : null },
      { k: '含利潤每日需要銷售', v: sim.targetDailyUnits, b: now.ok ? now.targetDailyUnits : null, unit: '份' },
    )
  return (
    <Card className="p-4" aria-label="試算結果">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold">試算結果</h2>
        <span className="text-xs text-muted">貢獻毛利率 {pct(sim.m, 1)}</span>
      </div>
      <dl className="mt-2 divide-y divide-line">
        {rows.map((r) => {
          const d = r.v !== null && r.b !== null ? r.v - r.b : null
          const show = (x: number | null) => (x === null ? '—' : r.unit ? `${fmt(x)} ${r.unit}` : `$${fmt(x)}`)
          return (
            <div key={r.k} className="flex items-baseline justify-between gap-2 py-2">
              <dt className="text-sm text-ink-2">{r.k}</dt>
              <dd className="text-right">
                <span className={`num ${r.strong ? 'text-[19px] font-bold' : 'font-semibold'}`}>{show(r.v)}</span>
                {d !== null && d !== 0 && (
                  <span className={`num block text-xs ${d > 0 ? 'text-neg' : 'text-pos'}`}>
                    {d > 0 ? '多 ' : '少 '}
                    {r.unit ? `${fmt(Math.abs(d))} ${r.unit}` : `$${fmt(Math.abs(d))}`}
                  </span>
                )}
              </dd>
            </div>
          )
        })}
      </dl>
      <p className="mt-1 text-xs text-muted">份數依平均售價估算。紅色＝比目前設定更難達成，綠色＝更容易。</p>
    </Card>
  )
}

// 損益試算：快捷鍵跳窗確認後才改試算數字；可回復上一步；確認後才套用到正式設定
import { useEffect, useState } from 'react'
import { Check, Plus, RotateCcw, Trash2, Undo2 } from 'lucide-react'
import { ceilMoney, simulate, type Profile, type SimInput, type SimResult } from '../lib/breakeven'
import { fmt, pct } from '../lib/format'
import { newId } from '../lib/store'
import {
  applyShortcut,
  autoLabel,
  explain,
  KIND_META,
  loadSim,
  PRESETS,
  saveSim,
  type Shortcut,
  type ShortcutKind,
  type SimState,
} from '../lib/shortcuts'
import { AmountInput, Button, Card, Chips, DecimalInput, Field, inputCls, ListGroup, ListRow, Sheet } from '../ui/kit'
import { ErrorNote } from '../ui/ModelForms'

export function Simulator({
  base,
  profile,
  extra = 0,
  onApply,
}: {
  /** 目前正式設定換算成的試算參數 */
  base: SimInput
  profile: Profile
  /** 本月未含在成本模型的額外費用（首頁兩平營收已加上） */
  extra?: number
  /** 回傳錯誤訊息或 null */
  onApply: (p: Profile) => string | null
}) {
  const baseKey = JSON.stringify(base)
  const [st, setSt] = useState<SimState>(() => loadSim(baseKey))
  const [manualOpen, setManualOpen] = useState(false)
  const [pending, setPending] = useState<{ sc: Shortcut; amount: number } | null>(null)
  const [adding, setAdding] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => saveSim(st), [st])

  const s = st.s ?? base
  const now = simulate(base)
  const sim = simulate(s)
  const changed = JSON.stringify(s) !== baseKey

  /** 改變試算數字並記住上一步；連續手動輸入只記一次 */
  const commit = (next: SimInput, manual = false) => {
    if (JSON.stringify(next) === JSON.stringify(s)) return
    setSt((x) => ({ ...x, s: next, history: manual && manualOpen ? x.history : [...x.history, s] }))
    setManualOpen(manual)
  }
  const set = (p: Partial<SimInput>) => commit({ ...s, ...p }, true)
  const undo = () => {
    setManualOpen(false)
    setSt((x) => (x.history.length ? { ...x, s: x.history[x.history.length - 1], history: x.history.slice(0, -1) } : x))
  }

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

  const chip = 'h-9 shrink-0 rounded-full border px-3 text-sm font-medium whitespace-nowrap'

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="-mx-4 overflow-x-auto px-4" role="group" aria-label="快速情境">
          <div className="flex w-max gap-1.5">
            {PRESETS.map((x) => (
              <button key={x.id} onClick={() => setPending({ sc: x, amount: Math.abs(x.amount) })} className={`${chip} border-brand/30 bg-brand-soft text-brand active:bg-brand/15`}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <div className="-mx-4 overflow-x-auto px-4" role="group" aria-label="自訂快捷鍵">
          <div className="flex w-max gap-1.5">
            <button onClick={() => setAdding(true)} className={`${chip} flex items-center gap-1 border-dashed border-brand/50 bg-surface text-brand active:bg-sunken`}>
              <Plus size={16} aria-hidden />
              自行新增
            </button>
            {st.custom.map((x) => (
              <button key={x.id} onClick={() => setPending({ sc: x, amount: Math.abs(x.amount) })} className={`${chip} border-line bg-surface text-ink active:bg-sunken`}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex justify-end">
          <button
            onClick={undo}
            disabled={!st.history.length}
            className="flex h-9 items-center gap-1 rounded-full px-3 text-sm font-medium text-ink-2 active:bg-sunken disabled:opacity-40"
          >
            <Undo2 size={16} aria-hidden />
            回復前一個設定
          </button>
        </div>
      </div>

      <ResultCard now={now} sim={sim} goal={s.targetProfit > 0} />
      {extra > 0 && (
        <p className="-mt-2 px-1 text-xs leading-relaxed text-muted">
          本月另有 ${fmt(ceilMoney(extra))} 未含在成本模型的額外費用，首頁的損益兩平營收已加上，所以會比這裡高一些。
        </p>
      )}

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
            <DecimalInput className="w-24" label="試算變動成本率" suffix="%" value={s.costRate} onChange={(v) => set({ costRate: v })} />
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
      </ListGroup>

      <div className="grid grid-cols-[auto_1fr] gap-2">
        <Button kind="secondary" icon={RotateCcw} disabled={!changed} onClick={() => commit(base)}>
          回到目前設定
        </Button>
        <Button
          icon={Check}
          disabled={!changed || !sim.ok}
          onClick={() => {
            setErr(null)
            setConfirm(true)
          }}
        >
          套用到正式設定
        </Button>
      </div>

      {pending && (
        <ShortcutSheet
          sc={pending.sc}
          amount={pending.amount}
          setAmount={(amount) => setPending({ ...pending, amount })}
          s={s}
          onClose={() => setPending(null)}
          onConfirm={(signed) => {
            commit(applyShortcut(s, pending.sc.kind, signed))
            setPending(null)
          }}
          onDelete={
            pending.sc.custom
              ? () => {
                  setSt((x) => ({ ...x, custom: x.custom.filter((c) => c.id !== pending.sc.id) }))
                  setPending(null)
                }
              : undefined
          }
        />
      )}

      {adding && (
        <AddShortcutSheet
          onClose={() => setAdding(false)}
          onSave={(sc) => {
            setSt((x) => ({ ...x, custom: [...x.custom, sc] }))
            setAdding(false)
          }}
        />
      )}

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

/** 點快捷鍵後的說明＋確認視窗 */
function ShortcutSheet({
  sc,
  amount,
  setAmount,
  s,
  onClose,
  onConfirm,
  onDelete,
}: {
  sc: Shortcut
  amount: number
  setAmount: (v: number) => void
  s: SimInput
  onClose: () => void
  onConfirm: (signedAmount: number) => void
  onDelete?: () => void
}) {
  const sign = sc.amount < 0 ? -1 : 1
  const signed = sign * amount
  const meta = KIND_META[sc.kind]
  const before = simulate(s)
  const after = simulate(applyShortcut(s, sc.kind, signed))
  const rows: { k: string; a: number | null; b: number | null; unit?: string }[] = [
    { k: '每月損益兩平營收', a: before.ok ? ceilMoney(before.breakeven) : null, b: after.ok ? ceilMoney(after.breakeven) : null },
    { k: '每日需要營業額', a: before.ok ? ceilMoney(before.daily) : null, b: after.ok ? ceilMoney(after.daily) : null },
    { k: '每日需要銷售', a: before.ok ? before.dailyUnits : null, b: after.ok ? after.dailyUnits : null, unit: '份' },
  ]
  if (sc.kind === 'profit' || s.targetProfit > 0)
    rows.push({ k: '含利潤每日需要', a: before.ok ? ceilMoney(before.targetDaily) : null, b: after.ok ? ceilMoney(after.targetDaily) : null })
  const show = (x: number | null, unit?: string) => (x === null ? '—' : unit ? `${fmt(x)} ${unit}` : `$${fmt(x)}`)
  return (
    <Sheet
      title={sc.label}
      onClose={onClose}
      footer={
        <div className="grid grid-cols-2 gap-2 pb-1">
          <Button kind="secondary" onClick={onClose}>
            取消
          </Button>
          <Button icon={Check} disabled={!(amount > 0) || !after.ok} onClick={() => onConfirm(signed)}>
            確認儲存
          </Button>
        </div>
      }
    >
      <p className="text-[15px] leading-relaxed text-ink-2">{explain(sc.kind, signed, s.mode)}</p>
      <div className="mt-4">
        <ListGroup>
          <ListRow label={`${meta.name}${sign < 0 ? '減少' : '增加'}`}>
            {meta.money ? (
              <AmountInput className="w-32" label="調整幅度" value={amount || null} onChange={(v) => setAmount(v ?? 0)} />
            ) : (
              <DecimalInput className="w-24" label="調整幅度" suffix={meta.unit} value={amount} onChange={(v) => setAmount(Math.abs(v))} />
            )}
          </ListRow>
        </ListGroup>
      </div>
      {after.ok ? (
        <dl className="mt-4 divide-y divide-line rounded-[var(--radius-ctl)] bg-surface px-3" aria-label="調整前後">
          {rows.map((r) => (
            <div key={r.k} className="flex items-baseline justify-between gap-2 py-2 text-sm">
              <dt className="text-ink-2">{r.k}</dt>
              <dd className="num text-right">
                <span className="text-muted">{show(r.a, r.unit)}</span>
                <span className="mx-1.5 text-muted">→</span>
                <span className="font-semibold">{show(r.b, r.unit)}</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="mt-4">
          <ErrorNote text={after.reason} />
        </div>
      )}
      <p className="mt-3 text-xs leading-relaxed text-muted">確認後只會改變試算數字，不會改動正式設定；按「回復前一個設定」可以退回。</p>
      {onDelete && (
        <button onClick={onDelete} className="mt-4 flex h-10 items-center gap-1.5 text-sm font-medium text-neg">
          <Trash2 size={16} aria-hidden />
          刪除這個快捷鍵
        </button>
      )}
    </Sheet>
  )
}

/** 自行新增快捷鍵 */
function AddShortcutSheet({ onClose, onSave }: { onClose: () => void; onSave: (sc: Shortcut) => void }) {
  const [kind, setKind] = useState<ShortcutKind>('price')
  const [dir, setDir] = useState<'up' | 'down'>('up')
  const [amount, setAmount] = useState(0)
  const [name, setName] = useState('')
  const meta = KIND_META[kind]
  const signed = (dir === 'down' ? -1 : 1) * amount
  const label = name.trim() || (amount > 0 ? autoLabel(kind, signed) : '')
  return (
    <Sheet
      title="自行新增快捷鍵"
      onClose={onClose}
      footer={
        <div className="grid grid-cols-2 gap-2 pb-1">
          <Button kind="secondary" onClick={onClose}>
            取消
          </Button>
          <Button
            icon={Check}
            disabled={!(amount > 0)}
            onClick={() => onSave({ id: newId(), label: label.slice(0, 20), kind, amount: signed, custom: true })}
          >
            確認新增
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="要調整什麼" group>
          <Chips
            label="要調整什麼"
            value={kind}
            onChange={setKind}
            options={(Object.keys(KIND_META) as ShortcutKind[]).map((k) => ({ value: k, label: KIND_META[k].name }))}
          />
        </Field>
        <Field label="增加或減少" group>
          <Chips
            label="增加或減少"
            value={dir}
            onChange={setDir}
            options={[
              { value: 'up', label: '增加' },
              { value: 'down', label: '減少' },
            ]}
          />
        </Field>
        <ListGroup>
          <ListRow label={`幅度（${meta.unit}）`}>
            {meta.money ? (
              <AmountInput className="w-32" label="快捷鍵幅度" value={amount || null} onChange={(v) => setAmount(v ?? 0)} />
            ) : (
              <DecimalInput className="w-24" label="快捷鍵幅度" suffix={meta.unit} value={amount} onChange={(v) => setAmount(Math.abs(v))} />
            )}
          </ListRow>
        </ListGroup>
        <Field label="快捷鍵名稱（可不填）">
          <input className={inputCls} aria-label="快捷鍵名稱" maxLength={20} placeholder={amount > 0 ? autoLabel(kind, signed) : '例如：雞蛋漲價'} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {amount > 0 && <p className="text-sm text-ink-2">{explain(kind, signed, 'unit').split('。')[0]}。</p>}
      </div>
    </Sheet>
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

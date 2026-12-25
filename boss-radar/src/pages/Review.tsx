// 智慧記帳確認頁：分類卡片、即時小計、批次儲存
import { useMemo, useState } from 'react'
import { ChevronLeft, CircleCheck, Info, Plus, RotateCcw, TriangleAlert } from 'lucide-react'
import { costIncluded, type Profile } from '../lib/breakeven'
import { CATS, CAT_ORDER, subLabel } from '../lib/categories'
import { mdLabel, todayStr } from '../lib/date'
import { blankDraft } from '../lib/drafts'
import { summarizeDrafts, type DraftTxn } from '../lib/ledger-parser'
import { Badge, Button, Card, Dialog, Money } from '../ui/kit'
import { CAT_ICON, CAT_TEXT } from '../ui/tokens'
import { TxnSheet, type EditTxn } from '../ui/TxnSheet'

export interface ReviewState {
  batchId: string
  source: 'voice' | 'text' | 'manual'
  rawText: string
  items: DraftTxn[]
  notes: string[]
}

/** 依目前內容重新計算待確認原因 */
function recheck(x: DraftTxn): DraftTxn {
  const pending = x.pending.filter((p) => p === '總額與明細合計不符' && !x.sub)
  if (!x.sub || !x.cat) pending.push('分類無法判斷')
  if (x.amount === null) pending.push('金額無法辨識')
  else if (x.amount <= 0) pending.push('金額為 0')
  return { ...x, pending: [...new Set(pending)] }
}

export function Review({
  state,
  profile,
  onChange,
  onRestart,
  onClose,
  onConfirm,
}: {
  state: ReviewState
  profile: Profile
  onChange: (s: ReviewState) => void
  onRestart: () => void
  onClose: () => void
  /** 回傳 null 表示成功；字串為錯誤訊息 */
  onConfirm: (s: ReviewState) => string | null
}) {
  const [editing, setEditing] = useState<{ draft: DraftTxn; isNew: boolean } | null>(
    state.source === 'manual' && state.items.length === 1 && !state.items[0].sub ? { draft: state.items[0], isNew: true } : null,
  )
  const [saving, setSaving] = useState(false)
  const [ask, setAsk] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sum = useMemo(() => summarizeDrafts(state.items), [state.items])
  const ok = state.items.filter((x) => !x.pending.length && x.cat && x.sub && x.amount)
  const isExtra = (x: DraftTxn) => (x.cat === 'expense' || x.cat === 'loss') && !costIncluded({ cat: x.cat, sub: x.sub!, inModel: x.inModel }, profile)
  const extra = ok.filter(isExtra).reduce((a, x) => a + (x.amount ?? 0), 0)
  const includedExp = ok.filter((x) => x.cat === 'expense' && !isExtra(x)).reduce((a, x) => a + (x.amount ?? 0), 0)
  const pending = state.items.filter((x) => x.pending.length)
  const today = todayStr()

  const replace = (d: DraftTxn) => onChange({ ...state, items: state.items.map((x) => (x.key === d.key ? d : x)) })
  const remove = (key: string) => onChange({ ...state, items: state.items.filter((x) => x.key !== key) })

  const confirm = () => {
    if (saving) return
    setSaving(true)
    setError(null)
    // 讓按鈕先變成「儲存中」再寫入，避免連點
    requestAnimationFrame(() => {
      const err = onConfirm(state)
      if (err) {
        setError(err)
        setSaving(false)
      }
    })
  }

  const groups = CAT_ORDER.map((c) => ({ cat: c, items: state.items.filter((x) => x.cat === c && !x.pending.length) })).filter(
    (g) => g.items.length || g.cat === 'income' || g.cat === 'purchase' || g.cat === 'expense',
  )

  return (
    <div className="fade-in fixed inset-0 z-40 flex flex-col bg-bg">
      <header className="pt-safe border-b border-line bg-surface px-2 pb-2">
        <div className="mx-auto flex max-w-[520px] items-center gap-1">
          <button onClick={onClose} className="flex h-10 items-center gap-0.5 rounded-lg px-2 text-brand" aria-label="返回">
            <ChevronLeft size={22} /> 返回
          </button>
          <h1 className="flex-1 text-center text-[17px] font-semibold">確認記帳</h1>
          <span className="w-16 text-right text-sm text-muted">{state.items.length} 筆</span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[520px] flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {state.rawText && (
          <p className="rounded-[var(--radius-ctl)] bg-sunken px-3 py-2 text-sm leading-relaxed text-ink-2">「{state.rawText}」</p>
        )}

        <Card className="p-4" aria-label="今日營運摘要">
          <p className="mb-3 text-[13px] font-semibold text-muted">這次記錄摘要</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            <SumRow label="營收" value={sum.income} strong />
            <SumRow label="進貨" value={sum.purchase} />
            <SumRow label="額外支出" value={sum.expense} />
            <SumRow label="損耗" value={sum.loss} />
          </div>
          <div className="mt-3 space-y-1 border-t border-line pt-3 text-xs leading-relaxed text-muted">
            {sum.purchase > 0 && <p>進貨 <Money value={sum.purchase} /> 屬於變動成本，已含在售價與成本設定中，不會再扣一次。</p>}
            {includedExp > 0 && <p>其中 <Money value={includedExp} /> 已包含在每月固定成本，不重複扣除。</p>}
            {extra > 0 ? (
              <p className="font-semibold text-warn">
                <Money value={extra} /> 未包含在成本模型，會提高本月兩平目標。
              </p>
            ) : (
              <p>這次沒有會提高目標的額外費用。</p>
            )}
            {sum.nonopIn + sum.nonopOut > 0 && <p>非營業金流（老闆投入、提款、借還款）不計入營收或成本。</p>}
          </div>
        </Card>

        {state.notes.length > 0 && (
          <div className="space-y-1 rounded-[var(--radius-ctl)] bg-brand-soft px-3 py-2.5 text-sm text-brand">
            {state.notes.map((n) => (
              <p key={n} className="flex gap-1.5">
                <Info size={15} className="mt-0.5 shrink-0" aria-hidden />
                {n}
              </p>
            ))}
          </div>
        )}

        {pending.length > 0 && (
          <Card className="border-warn/40 bg-warn-soft p-4" aria-label="待確認">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-warn">
              <TriangleAlert size={18} aria-hidden /> 待確認 {pending.length} 筆
            </h2>
            <p className="mt-0.5 text-xs text-warn">系統無法確定分類或金額，不會自行猜測。請點選補上，或刪除。</p>
            <ul className="mt-2 divide-y divide-warn/20">
              {pending.map((x) => (
                <ItemRow key={x.key} x={x} today={today} onClick={() => setEditing({ draft: x, isNew: false })} />
              ))}
            </ul>
          </Card>
        )}

        {groups.map((g) => {
          const I = CAT_ICON[g.cat]
          const subtotal = g.items.reduce((a, x) => a + (x.amount ?? 0), 0)
          return (
            <Card key={g.cat} className="p-4" aria-label={CATS[g.cat].label}>
              <div className="flex items-center justify-between">
                <h2 className={`flex items-center gap-2 text-[15px] font-semibold ${CAT_TEXT[g.cat]}`}>
                  <I size={18} aria-hidden /> {CATS[g.cat].label}
                </h2>
                <span className="text-sm text-muted">
                  {CATS[g.cat].total} <Money value={subtotal} className="font-semibold text-ink" />
                </span>
              </div>
              {g.items.length ? (
                <ul className="mt-2 divide-y divide-line">
                  {g.items.map((x) => (
                    <ItemRow key={x.key} x={x} today={today} extra={isExtra(x)} onClick={() => setEditing({ draft: x, isNew: false })} />
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted">沒有{CATS[g.cat].label}</p>
              )}
              <button
                onClick={() => {
                  const d = { ...blankDraft(g.cat), date: state.items[0]?.date ?? today }
                  setEditing({ draft: d, isNew: true })
                }}
                className="mt-2 flex h-10 items-center gap-1.5 rounded-lg px-1 text-sm font-medium text-brand"
              >
                <Plus size={16} /> 新增{CATS[g.cat].label}
              </button>
            </Card>
          )
        })}

        <Button kind="secondary" className="w-full" icon={Plus} onClick={() => setEditing({ draft: blankDraft(null, state.items[0]?.date ?? today), isNew: true })}>
          新增一筆其他交易
        </Button>
        <div className="h-4" />
      </main>

      <footer className="pb-safe border-t border-line bg-surface px-4 pt-3">
        <div className="mx-auto max-w-[520px]">
          {error && (
            <p role="alert" className="mb-2 rounded-lg bg-neg-soft px-3 py-2 text-sm text-neg">
              {error}（內容已保留，可直接重試）
            </p>
          )}
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button kind="secondary" className="whitespace-nowrap" icon={RotateCcw} onClick={onRestart} disabled={saving}>
              重新輸入
            </Button>
            <Button icon={CircleCheck} onClick={() => setAsk(true)} disabled={saving || !state.items.length || pending.length > 0}>
              {saving ? '儲存中…' : pending.length ? `還有 ${pending.length} 筆待確認` : error ? '重試儲存' : `確認全部記帳（${state.items.length}）`}
            </Button>
          </div>
        </div>
      </footer>

      {ask && (
        <Dialog
          title="確定輸入這些帳目？"
          cancelLabel="取消輸入"
          confirmLabel="確定輸入"
          onCancel={() => setAsk(false)}
          onConfirm={() => {
            setAsk(false)
            confirm()
          }}
        >
          <dl className="space-y-2 rounded-[var(--radius-ctl)] bg-sunken px-4 py-3">
            <div className="flex justify-between"><dt className="text-ink-2">營業額</dt><dd><Money value={sum.income} className="font-semibold text-pos" /></dd></div>
            <div className="flex justify-between"><dt className="text-ink-2">貨款（進貨）</dt><dd><Money value={sum.purchase} className="font-semibold" /></dd></div>
            {sum.expense + sum.loss > 0 && (
              <div className="flex justify-between"><dt className="text-ink-2">其他費用</dt><dd><Money value={sum.expense + sum.loss} className="font-semibold" /></dd></div>
            )}
          </dl>
          <p className="mt-2 text-center text-sm text-muted">共 {state.items.length} 筆。確定後會更新今天的目標，之後仍可按今日目標卡片上的「編輯」修改。</p>
        </Dialog>
      )}
      {editing && (
        <TxnSheet
          title={editing.isNew ? '新增交易' : '修改交易'}
          profile={profile}
          value={toEdit(editing.draft)}
          onClose={() => setEditing(null)}
          onDelete={
            editing.isNew && !state.items.some((x) => x.key === editing.draft.key)
              ? undefined
              : () => {
                  remove(editing.draft.key)
                  setEditing(null)
                }
          }
          onSave={(e) => {
            const d = recheck({ ...editing.draft, ...e, vendor: e.cat === 'purchase' ? e.vendor : undefined })
            if (state.items.some((x) => x.key === d.key)) replace(d)
            else onChange({ ...state, items: [...state.items, d] })
            setEditing(null)
          }}
        />
      )}
    </div>
  )
}

function toEdit(d: DraftTxn): EditTxn {
  return { key: d.key, date: d.date, cat: d.cat, sub: d.sub, name: d.name, vendor: d.vendor, amount: d.amount, method: d.method, paid: d.paid, note: d.note, inModel: d.inModel }
}

function SumRow({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-sm text-ink-2">{label}</span>
      <Money value={value} className={`${strong ? 'text-lg font-bold' : 'font-semibold'} ${value < 0 ? 'text-neg' : 'text-ink'}`} />
    </div>
  )
}

function ItemRow({ x, today, extra, onClick }: { x: DraftTxn; today: string; extra?: boolean; onClick: () => void }) {
  const showVendor = x.cat === 'purchase' && x.vendor && x.vendor !== x.name
  return (
    <li>
      <button onClick={onClick} className="flex w-full items-center gap-3 py-2.5 text-left active:bg-sunken">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] text-ink">
            {x.cat === 'purchase' && x.vendor ? x.vendor : x.name || '未命名'}
            {showVendor && <span className="ml-1.5 text-sm text-muted">{x.name}</span>}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1">
            <Badge tone={x.sub ? 'muted' : 'warn'}>{subLabel(x.sub)}</Badge>
            {x.date !== today && <Badge>{mdLabel(x.date)}</Badge>}
            {(x.cat === 'expense' || x.cat === 'loss') && x.sub && <Badge tone={extra ? 'warn' : 'muted'}>{extra ? '額外費用・提高目標' : '已含在成本模型'}</Badge>}
            {x.pending.map((p) => (
              <Badge key={p} tone="warn">
                {p}
              </Badge>
            ))}
          </span>
        </span>
        <Money value={x.amount} className="text-[16px] font-semibold text-ink" />
      </button>
    </li>
  )
}

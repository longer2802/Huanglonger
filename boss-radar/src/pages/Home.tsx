// 營運首頁：月底預估盈虧 → 今日目標 → 剩餘營業日動態目標 → 營收趨勢
import { useState, type ReactNode } from 'react'
import { CalendarCheck2, CalendarOff, CircleCheck, Pencil, Undo2 } from 'lucide-react'
import { ceilMoney, type Plan } from '../lib/breakeven'
import { addDays, mdLabel, mdShort, monthLabel } from '../lib/date'
import { fmt, pct } from '../lib/format'
import { ProgressBar, TargetChart } from '../ui/charts'
import { AmountInput, Badge, Button, Card, Money, Sheet } from '../ui/kit'
import { ErrorNote } from '../ui/ModelForms'

export function Home({
  plan,
  onSettle,
  onToggleToday,
  goSettings,
  onBackfill,
  onEditToday,
}: {
  plan: Plan
  onSettle: (on: boolean) => void
  onToggleToday: () => void
  goSettings: () => void
  /** 月中開始使用者補登 1 日到開始前一天的營業額 */
  onBackfill?: (amount: number) => void
  /** 打開今天的營業額、貨款明細，可逐筆修改 */
  onEditToday?: () => void
}) {
  if (!plan.ok)
    return (
      <div className="space-y-3">
        <ErrorNote text={plan.reason ?? '損益模型設定有誤'} />
        <Button className="w-full" onClick={goSettings}>
          前往基本設定修正
        </Button>
      </div>
    )
  return (
    <div className="space-y-4">
      <TodayCard plan={plan} onSettle={onSettle} onToggleToday={onToggleToday} onEditToday={onEditToday} />
      <MonthCard plan={plan} onBackfill={onBackfill} />
      <RemainingCard plan={plan} />
      <Card className="p-4" aria-label="營收趨勢">
        <h2 className="mb-2 text-[15px] font-semibold">每日營收與目標</h2>
        <TargetChart series={plan.series} />
      </Card>
    </div>
  )
}

const goalWord = (p: Plan) => (p.T > 0 ? '目標' : '兩平')

function MonthCard({ plan: p, onBackfill }: { plan: Plan; onBackfill?: (amount: number) => void }) {
  const rate = p.breakeven > 0 ? p.revenue / p.breakeven : 1
  const pace = p.D ? p.elapsedDays / p.D : 0
  const f = p.forecast
  return (
    <Card className="p-4" aria-label="本月預估盈虧">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-muted">{monthLabel(p.month)}・月底預估</p>
        {p.breakevenReached ? (
          <Badge tone="brand">已達損益兩平</Badge>
        ) : (
          f !== null && <Badge tone={f >= 0 ? 'brand' : 'neg'}>{f >= 0 ? '照目前速度會盈利' : '照目前速度會虧損'}</Badge>
        )}
      </div>
      {f === null ? (
        <p className="mt-2 text-[15px] text-ink-2">營業滿一天後，才會依實際速度預估月底盈虧。</p>
      ) : (
        <p className={`num mt-1 text-[34px] leading-tight font-bold ${f >= 0 ? 'text-pos' : 'text-neg'}`}>
          {f >= 0 ? '盈利 ' : '虧損 '}${fmt(Math.abs(f))}
        </p>
      )}
      {f !== null && p.avgDaily !== null && (
        <p className="text-xs text-muted">
          依目前每營業日平均營收 ${fmt(p.avgDaily)} × {p.D} 天估算
        </p>
      )}
      {p.breakevenReached && <p className="mt-1 text-sm font-semibold text-pos">已超過兩平，目前估算盈利 ${fmt(p.overProfit)}</p>}
      {p.partialFrom && (
        <p className="mt-1 text-xs text-muted">
          本月從 {mdLabel(p.partialFrom)} 開始使用，固定成本依剩餘營業日比例計入（{p.D}/{Math.round(p.D / p.ratio)} 天）。
        </p>
      )}
      {p.partialFrom && onBackfill && <BackfillButton from={p.partialFrom} onSave={onBackfill} />}
      <div className="mt-3">
        <ProgressBar
          value={rate}
          label="損益兩平達成率"
          marker={pace}
          color={p.breakevenReached ? 'var(--color-pos)' : 'var(--color-brand)'}
        />
        <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
          <Stat label="本月累計營收" value={<Money value={p.revenue} />} />
          <Stat label="損益兩平營收" value={<Money value={ceilMoney(p.breakeven)} />} />
          <Stat label="兩平達成率" value={pct(rate)} hint={`時間進度 ${pct(pace)}`} />
        </div>
      </div>
      <details className="mt-3 border-t border-line pt-2 text-sm">
        <summary className="cursor-pointer py-1 text-ink-2">盈虧怎麼算</summary>
        <dl className="mt-1 space-y-1.5 text-ink-2">
          <Row k="A. 本月已累積貢獻毛利" v={<Money value={p.contribution} />} />
          <Row k="B. 截至今日估算損益" v={<Money value={p.toDate} className={p.toDate < 0 ? 'text-neg' : 'text-pos'} />} />
          <Row k="C. 月底預估損益" v={f === null ? '尚無資料' : <Money value={f} className={f < 0 ? 'text-neg' : 'text-pos'} />} />
        </dl>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          A＝累計營收 × 貢獻毛利率 {pct(p.M, 1)}。B 是估算值：固定成本依已過營業日比例（{p.elapsedDays}/{p.D} 天）分攤。C＝平均每日營收 × 本月營業天數 ×
          貢獻毛利率 − 固定成本 ${fmt(p.F)}
          {p.A > 0 ? ` − 額外費用 $${fmt(p.A)}` : ''}。進貨已由變動成本涵蓋，不另外扣除。
        </p>
      </details>
    </Card>
  )
}

function TodayCard({ plan: p, onSettle, onToggleToday, onEditToday }: { plan: Plan; onSettle: (on: boolean) => void; onToggleToday: () => void; onEditToday?: () => void }) {
  const t = p.today
  if (!t) return null
  if (!t.open)
    return (
      <Card className="p-4" aria-label="今日營運目標">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          <CalendarOff size={18} aria-hidden /> 今天公休
        </h2>
        <p className="mt-1 text-sm text-ink-2">
          {p.daily !== null ? (
            <>
              下一個營業日目標 <Money value={ceilMoney(p.daily)} className="font-semibold text-ink" />
              {p.dailyUnits !== null && `・約 ${p.dailyUnits} 份`}
            </>
          ) : (
            '本月已沒有剩餘營業日'
          )}
        </p>
        {t.revenue > 0 && (
          <p className="mt-1 text-sm text-ink-2">
            今天已記錄營收 <Money value={t.revenue} />
          </p>
        )}
        <Button kind="secondary" size="sm" className="mt-3" onClick={onToggleToday}>
          今天有營業
        </Button>
      </Card>
    )
  const target = ceilMoney(t.target!)
  const reached = target === 0
  return (
    <section className="rounded-[var(--radius-card)] bg-brand p-4 text-white" aria-label="今日營運目標">
      <div className="flex items-center justify-between">
        <h2 className="text-[13px] font-semibold text-white/80">今日營運目標・{mdLabel(t.date)}</h2>
        <div className="flex items-center gap-1.5">
          {t.settled && <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[11px] font-semibold">已結帳</span>}
          {onEditToday && (
            <button
              onClick={onEditToday}
              aria-label="編輯今日營業額與貨款"
              className="flex h-8 items-center gap-1 rounded-[var(--radius-ctl)] bg-white/15 px-2.5 text-[13px] font-semibold active:bg-white/25"
            >
              <Pencil size={14} aria-hidden /> 編輯
            </button>
          )}
        </div>
      </div>
      {reached ? (
        <p className="mt-2 text-[22px] font-bold">本月{goalWord(p)}已達成，今天沒有最低目標</p>
      ) : (
        <div className="mt-1 grid grid-cols-2 gap-3">
          <div>
            <p className="text-sm text-white/75">需要營業額</p>
            <p className="num text-[34px] leading-tight font-bold">${fmt(target)}</p>
          </div>
          <div>
            <p className="text-sm text-white/75">需要銷售</p>
            <p className="num text-[34px] leading-tight font-bold">
              {t.units ?? '—'}
              <span className="ml-1 text-lg font-semibold">份</span>
            </p>
          </div>
        </div>
      )}
      <div className="mt-3">
        <ProgressBar value={reached ? 1 : t.revenue / target} label="今日達成率" color="#ffffff" track="bg-white/20" />
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
          <span>
            已完成 <span className="num font-semibold">${fmt(t.revenue)}</span>
            {!reached && <span className="ml-1.5 text-white/75">達成 {pct(t.rate)}</span>}
          </span>
          {!reached && (
            <span className="font-semibold">
              {t.gap > 0 ? `還差 $${fmt(t.gap)}${t.gapUnits !== null ? `・約 ${t.gapUnits} 份` : ''}` : `已達標，超出 $${fmt(t.over)}`}
            </span>
          )}
        </div>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-white/65">份數依平均售價估算。今日目標在今天開始時固定，結帳後才重新分攤到剩餘營業日。</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {t.settled ? (
          <button
            onClick={() => onSettle(false)}
            className="flex h-10 items-center gap-1.5 rounded-[var(--radius-ctl)] bg-white/15 px-3 text-sm font-semibold active:bg-white/25"
          >
            <Undo2 size={16} aria-hidden /> 取消結帳
          </button>
        ) : (
          <button
            onClick={() => onSettle(true)}
            className="flex h-10 items-center gap-1.5 rounded-[var(--radius-ctl)] bg-white px-3 text-sm font-semibold text-brand active:bg-white/90"
          >
            <CircleCheck size={16} aria-hidden /> 完成今日結帳
          </button>
        )}
        <button onClick={onToggleToday} className="flex h-10 items-center gap-1.5 rounded-[var(--radius-ctl)] px-3 text-sm text-white/85 active:bg-white/10">
          <CalendarOff size={16} aria-hidden /> 今天臨時公休
        </button>
      </div>
    </section>
  )
}

function RemainingCard({ plan: p }: { plan: Plan }) {
  const label = p.today?.open && !p.today.settled ? '（含今天）' : ''
  const up = (p.deltaDaily ?? 0) > 0
  return (
    <Card className="p-4" aria-label="剩餘營業日動態目標">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold">
        <CalendarCheck2 size={18} className="text-brand" aria-hidden /> 剩餘營業日動態目標
      </h2>
      {p.remainingDays === 0 ? (
        <p className="mt-2 text-sm text-ink-2">
          本月營業日已全部完成。
          {p.remaining > 0 && (
            <>
              距離{goalWord(p)}尚差 <Money value={ceilMoney(p.remaining)} className="font-semibold text-neg" />。
            </>
          )}
        </p>
      ) : (
        <dl className="mt-2 space-y-2 text-[15px]">
          <Row k={`剩餘營業天數${label}`} v={`${p.remainingDays} 天`} />
          <Row k={`剩餘${goalWord(p)}營收`} v={p.remaining === 0 ? <span className="text-pos">已達成</span> : <Money value={ceilMoney(p.remaining)} />} />
          <Row k="原始每日目標" v={<Units money={ceilMoney(p.baseDaily!)} units={p.baseUnits} />} />
          <Row k="重新分攤後每日目標" v={<Units money={ceilMoney(p.daily!)} units={p.dailyUnits} strong />} />
          {p.deltaDaily !== null && p.deltaDaily !== 0 && (
            <Row
              k={up ? '每日需要增加' : '每日可以減少'}
              v={
                <span className={`num font-semibold ${up ? 'text-neg' : 'text-pos'}`}>
                  ${fmt(Math.abs(p.deltaDaily))}
                  {p.deltaUnits !== null && p.deltaUnits !== 0 && `・${Math.abs(p.deltaUnits)} 份`}
                </span>
              }
            />
          )}
        </dl>
      )}
      {p.A > 0 && <p className="mt-3 border-t border-line pt-2 text-xs text-muted">本月有 ${fmt(p.A)} 額外費用未包含在成本模型，已加進目標。</p>}
    </Card>
  )
}

function Units({ money, units, strong }: { money: number; units: number | null; strong?: boolean }) {
  return (
    <span className={`num ${strong ? 'font-bold text-ink' : 'text-ink'}`}>
      ${fmt(money)}
      {units !== null && <span className="ml-1 text-sm font-normal text-muted">／{units} 份</span>}
    </span>
  )
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className="num truncate font-semibold text-ink">{value}</p>
      {hint && <p className="text-[11px] text-muted">{hint}</p>}
    </div>
  )
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-ink-2">{k}</dt>
      <dd className="text-right font-semibold">{v}</dd>
    </div>
  )
}

function BackfillButton({ from, onSave }: { from: string; onSave: (amount: number) => void }) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState<number | null>(null)
  const before = addDays(from, -1)
  return (
    <>
      <Button kind="secondary" className="mt-2 w-full" onClick={() => setOpen(true)}>
        補登 {mdShort(`${from.slice(0, 7)}-01`)}～{mdShort(before)} 的營業額
      </Button>
      {open && (
        <Sheet
          title="補登本月先前營收"
          onClose={() => setOpen(false)}
          footer={
            <Button
              className="w-full"
              disabled={!amount || amount <= 0}
              onClick={() => {
                if (amount && amount > 0) onSave(amount)
                setOpen(false)
              }}
            >
              補登並改用整個月計算
            </Button>
          }
        >
          <p className="text-sm leading-relaxed text-ink-2">
            填入 {mdShort(`${from.slice(0, 7)}-01`)}～{mdShort(before)} 的營業額合計。補登後本月改用整個月計算固定成本，每天的目標會重新分攤。
          </p>
          <label className="mt-3 flex items-center justify-between gap-3 rounded-[var(--radius-ctl)] border border-line bg-surface px-4 py-3">
            <span className="text-[15px]">先前營業額合計</span>
            <AmountInput className="w-32" label="先前營業額合計" value={amount} onChange={setAmount} />
          </label>
        </Sheet>
      )}
    </>
  )
}

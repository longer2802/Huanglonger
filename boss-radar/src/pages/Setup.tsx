// 首次使用：分步建立店家損益模型
import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, CircleCheck } from 'lucide-react'
import { fixedTotal, marginOf, simulate, businessDays, targetProfitOf, type DayOverrides, type Profile } from '../lib/breakeven'
import { fmt } from '../lib/format'
import { addDays, mdShort } from '../lib/date'
import { AmountInput, Button, Card, inputCls } from '../ui/kit'
import { DaysForm, ErrorNote, FixedForm, GoalForm, VariableForm } from '../ui/ModelForms'
import { clearSetupDraft, loadSetupDraft, saveSetupDraft } from '../lib/setupDraft'

const STEPS = [
  { title: '每月固定成本', sub: '不論賣多少，每個月都要付的錢' },
  { title: '變動成本', sub: '每賣一份就會花掉的錢' },
  { title: '營業日', sub: '算出這個月實際能做幾天生意' },
  { title: '營運目標', sub: '先打平，或設定想賺多少' },
  { title: '你的損益兩平', sub: '確認後就能開始使用' },
]

export function Setup({
  initial,
  shopName,
  month,
  overrides,
  askBackfill,
  today,
  onDone,
  onCancel,
}: {
  initial: Profile
  shopName: string
  month: string
  overrides?: DayOverrides
  /** 月中第一次設定、本月還沒有營收紀錄時，詢問是否補登先前營收 */
  askBackfill: boolean
  today: string
  onDone: (p: Profile, shopName: string, backfill: number | null) => void
  onCancel?: () => void
}) {
  // 有填到一半的草稿就接著填（切到別的 App 查資料再回來，網頁可能被系統重新載入）
  const [draft] = useState(() => loadSetupDraft(month))
  const [step, setStep] = useState(() => Math.min(Math.max(draft?.step ?? 0, 0), STEPS.length - 1))
  const [p, setP] = useState<Profile>(() => draft?.p ?? initial)
  const [name, setName] = useState(() => draft?.name ?? shopName)
  const [backfill, setBackfill] = useState<number | null>(() => draft?.backfill ?? null)
  useEffect(() => saveSetupDraft({ month, step, p, name, backfill }), [month, step, p, name, backfill])

  const mg = marginOf(p)
  const allDays = businessDays(p, month, overrides)
  const D = allDays.length
  const pastDays = allDays.filter((d) => d < today).length
  const monthStart = `${month}-01`
  const yesterday = addDays(today, -1)
  const sim = simulate({ ...p, fixed: fixedTotal(p), days: D, targetProfit: targetProfitOf(p) })
  const blocked = (step === 1 && !mg.ok) || (step === 2 && D === 0)
  const last = step === STEPS.length - 1

  return (
    <div className="pt-safe mx-auto flex min-h-dvh max-w-[520px] flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-bg/95 px-4 pt-3 pb-3 backdrop-blur">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-brand">建立損益模型</span>
          <span className="text-muted">
            第 {step + 1}／{STEPS.length} 步
          </span>
        </div>
        <div className="mt-2 grid grid-cols-5 gap-1" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s.title} className={`h-1 rounded-full ${i <= step ? 'bg-brand' : 'bg-line'}`} />
          ))}
        </div>
        <h1 className="mt-3 text-[22px] font-bold">{STEPS[step].title}</h1>
        <p className="text-sm text-ink-2">{STEPS[step].sub}</p>
      </header>

      <main className="flex-1 space-y-4 px-4 py-4 pb-32">
        {step === 0 && (
          <>
            <label className="block">
              <span className="mb-1 block px-1 text-[13px] font-medium text-ink-2">店名</span>
              <input className={inputCls} value={name} maxLength={40} placeholder="我的小店" onChange={(e) => setName(e.target.value)} />
            </label>
            <FixedForm p={p} onChange={setP} />
          </>
        )}
        {step === 1 && <VariableForm p={p} onChange={setP} />}
        {step === 2 && (
          <>
            <DaysForm p={p} onChange={setP} month={month} overrides={overrides} />
            {D === 0 && <ErrorNote text="本月沒有任何營業日，請至少選一天。" />}
            {D > 0 && askBackfill && pastDays > 0 && (
              <Card className="border-brand/40 p-4" aria-label="補登本月先前營收">
                <h2 className="text-[15px] font-semibold">月中才開始？補登 1 日到昨天的營業額</h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">
                  本月已經過了 {pastDays} 個營業日。填入 {mdShort(monthStart)}～{mdShort(yesterday)} 的營業額合計，倒數就會用整個月計算；今天的營收之後在首頁照常記。
                </p>
                <label className="mt-3 flex items-center justify-between gap-3 rounded-[var(--radius-ctl)] border border-line bg-surface px-4 py-3">
                  <span className="text-[15px]">本月到昨天的營業額</span>
                  <AmountInput className="w-32" label="本月到昨天的營業額" placeholder="不補登" value={backfill} onChange={setBackfill} />
                </label>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  不知道可以先空著，之後在首頁也能補登。不補登的話本月從今天起算，固定成本依剩餘營業日比例計入，不會把之前的日子當成零營收。
                </p>
              </Card>
            )}
          </>
        )}
        {step === 3 && <GoalForm p={p} onChange={setP} />}
        {step === 4 &&
          (sim.ok ? (
            <Card className="p-5">
              <p className="text-sm text-muted">本月損益兩平營收</p>
              <p className="num text-[32px] font-bold">${fmt(Math.ceil(sim.breakeven - 1e-6))}</p>
              <div className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4">
                <div>
                  <p className="text-sm text-muted">每天要做到</p>
                  <p className="num text-2xl font-bold text-brand">${fmt(Math.ceil((p.goal === 'profit' ? sim.targetDaily : sim.daily) - 1e-6))}</p>
                </div>
                <div>
                  <p className="text-sm text-muted">每天要賣</p>
                  <p className="num text-2xl font-bold text-brand">
                    {(p.goal === 'profit' ? sim.targetDailyUnits : sim.dailyUnits) ?? '—'} <span className="text-base font-semibold">份</span>
                  </p>
                </div>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                依每月固定成本 ${fmt(fixedTotal(p))}、貢獻毛利率 {(sim.m * 100).toFixed(1)}%、本月 {D} 個營業日計算
                {p.goal === 'profit' ? `，並加上每月目標利潤 $${fmt(p.targetProfit)}` : ''}。份數依平均售價估算，實際會因商品不同而有差異。
                {sim.price === null && ' 尚未填平均客單價，因此無法換算份數。'}
              </p>
              {askBackfill && pastDays > 0 && (
                <p className="mt-3 rounded-[var(--radius-ctl)] bg-bg px-3 py-2 text-sm text-ink-2">
                  {backfill && backfill > 0 ? `已補登 1 日到昨天營業額 $${fmt(backfill)}，本月以整個月計算。` : '未補登先前營收，本月從今天起算（可回上一步補登）。'}
                </p>
              )}
            </Card>
          ) : (
            <ErrorNote text={sim.reason} />
          ))}
      </main>

      <footer className="pb-safe fixed inset-x-0 bottom-0 border-t border-line bg-surface">
        <div className="mx-auto grid max-w-[520px] grid-cols-[auto_1fr] gap-2 px-4 pt-3">
          {step > 0 ? (
            <Button kind="secondary" icon={ChevronLeft} onClick={() => setStep(step - 1)}>
              上一步
            </Button>
          ) : onCancel ? (
            <Button
              kind="secondary"
              onClick={() => {
                clearSetupDraft()
                onCancel()
              }}
            >
              取消
            </Button>
          ) : (
            <span />
          )}
          {last ? (
            <Button icon={CircleCheck} disabled={!sim.ok} onClick={() => {
                clearSetupDraft()
                onDone(p, name.trim(), askBackfill && pastDays > 0 ? backfill : null)
              }}>
              完成，開始使用
            </Button>
          ) : (
            <Button disabled={blocked} onClick={() => setStep(step + 1)}>
              下一步 <ChevronRight size={20} aria-hidden />
            </Button>
          )}
        </div>
      </footer>
    </div>
  )
}

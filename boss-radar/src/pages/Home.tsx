// 首頁營運儀表板：今日營運 → 核心操作 → 本月營運 → 營運分析
import { Keyboard, Mic, PenLine, TrendingUp } from 'lucide-react'
import { SUB_MAP } from '../lib/categories'
import { monthLabel, todayStr } from '../lib/date'
import { dailySeries, forecast, monthRange, operatingProfit, outstanding, summarize, vendorStats } from '../lib/finance'
import { settingsFor, type AppData } from '../lib/store'
import { DailyBars, ProgressBar, RankBars } from '../ui/charts'
import { Badge, Button, Card, Metric, Money, SectionTitle } from '../ui/kit'

export function Home({
  data,
  onVoice,
  onText,
  onManual,
  goSettings,
}: {
  data: AppData
  onVoice: () => void
  onText: () => void
  onManual: () => void
  goSettings: () => void
}) {
  const today = todayStr()
  const month = today.slice(0, 7)
  const settings = settingsFor(data, month)
  const t = summarize(data.txns, today, today)
  const [from, to] = monthRange(month)
  const m = summarize(data.txns, from, today < to ? today : to)
  const ap = outstanding(data.txns, today)
  const fc = forecast(data, month, settings, today)
  const profit = operatingProfit(settings, m)
  const incomeDaily = dailySeries(data.txns, month, 'income')
  const lossDaily = dailySeries(data.txns, month, 'loss')
  const vendors = vendorStats(data, month).filter((v) => v.monthPurchase > 0).slice(0, 5)
  const spendRows = (() => {
    const rows = Object.entries(m.bySub)
      .filter(([k]) => SUB_MAP[k] && (SUB_MAP[k].cat === 'purchase' || SUB_MAP[k].cat === 'expense'))
      .map(([k, v]) => ({ label: SUB_MAP[k].label, value: v, note: SUB_MAP[k].cat === 'purchase' ? '進貨' : '支出' }))
      .sort((a, b) => b.value - a.value)
    if (rows.length <= 6) return rows
    const rest = rows.slice(5).reduce((a, r) => a + r.value, 0)
    return [...rows.slice(0, 5), { label: '其他', value: rest, note: `${rows.length - 5} 項` }]
  })()
  const dayN = Number(today.slice(8))

  return (
    <div className="space-y-6">
      {/* 第一層：今日營運 */}
      <section aria-label="今日營運">
        <SectionTitle title="今日營運" sub={`${Number(today.slice(5, 7))} 月 ${dayN} 日・依實際收付計算結餘`} />
        <Card className="p-4">
          <Metric label="今日營收" value={t.income} size="lg" hint={t.unreceivedInRange ? `其中未入帳 $${t.unreceivedInRange.toLocaleString('zh-TW')}` : undefined} />
          <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-line pt-4">
            <Metric label="今日進貨" value={t.purchase} tone="purchase" />
            <Metric label="今日額外支出" value={t.expense} tone="expense" />
            <Metric label="今日收支結餘" value={t.balance} tone="auto" />
            <Metric label="今日損耗" value={t.loss} tone="loss" />
          </div>
        </Card>
      </section>

      {/* 第二層：核心操作 */}
      <section aria-label="記帳" className="space-y-2">
        <Button size="lg" className="w-full" icon={Mic} onClick={onVoice}>
          一鍵語音記帳
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button kind="secondary" icon={Keyboard} onClick={onText}>
            文字快速記帳
          </Button>
          <Button kind="secondary" icon={PenLine} onClick={onManual}>
            手動記帳
          </Button>
        </div>
      </section>

      {/* 第三層：本月營運 */}
      <section aria-label="本月營運">
        <SectionTitle title="本月營運" sub={`${monthLabel(month)}・截至今日`} />
        <Card className="divide-y divide-line">
          <Row label="本月累計營收" value={m.income} hint={m.unreceivedInRange ? `未入帳 $${m.unreceivedInRange.toLocaleString('zh-TW')}` : undefined} />
          <Row label="本月累計進貨" value={m.purchase} />
          <Row label="本月額外支出" value={m.expense} />
          <Row label="未付廠商貨款" value={ap.payable} tone={ap.payable > 0 ? 'warn' : undefined} hint="所有月份累計，付清後才計入現金支出" />
          <Row label="本月收支結餘" value={m.balance} strong hint="實際入帳 − 實際付款；不等於淨利" />
          <Row label="本月損耗統計" value={m.loss} hint="已含在進貨成本內，不重複扣除" />
          {m.nonopIn + m.nonopOut > 0 && <Row label="非營業金流（淨額）" value={m.nonopIn - m.nonopOut} hint="老闆投入、私人提款、借還款，另計" />}
          <div className="px-4 py-3">
            <p className="text-sm text-ink-2">實際營業利潤</p>
            {profit.available ? (
              <>
                <Money value={profit.profit} className={`text-lg font-semibold ${profit.profit < 0 ? 'text-neg' : 'text-ink'}`} />
                <p className="text-xs text-muted">
                  營收 − 銷貨成本 <Money value={profit.cogs} />（期初＋進貨−期末）− 營業費用 <Money value={profit.opExpense} />
                </p>
              </>
            ) : (
              <p className="mt-0.5 text-sm text-muted">
                {profit.reason}。
                <button onClick={goSettings} className="font-medium text-brand underline underline-offset-2">
                  填寫庫存
                </button>
              </p>
            )}
          </div>
        </Card>
      </section>

      {/* 第四層：營運分析 */}
      <section aria-label="營運分析" className="space-y-3">
        <SectionTitle title="營運分析" />
        <Forecast fc={fc} goSettings={goSettings} avgTicket={settings.avgTicket} />
        <Card className="p-4">
          <h3 className="mb-3 text-[15px] font-semibold">每日營收趨勢</h3>
          <DailyBars values={incomeDaily} month={month} label="營收" lastDay={dayN} />
        </Card>
        <Card className="p-4">
          <h3 className="mb-3 text-[15px] font-semibold">支出分類比例</h3>
          <RankBars rows={spendRows} color="var(--color-c-expense)" empty="本月還沒有進貨或支出紀錄" />
        </Card>
        <Card className="p-4">
          <h3 className="mb-3 text-[15px] font-semibold">各家廠商進貨排行</h3>
          <RankBars
            rows={vendors.map((v) => ({ label: v.name, value: v.monthPurchase, note: v.unpaid ? `未付 $${v.unpaid.toLocaleString('zh-TW')}` : undefined }))}
            color="var(--color-c-purchase)"
            empty="本月還沒有廠商進貨紀錄"
          />
        </Card>
        <Card className="p-4">
          <h3 className="mb-1 text-[15px] font-semibold">商品損耗趨勢</h3>
          <p className="mb-3 text-xs text-muted">
            本月損耗 <Money value={m.loss} />
            {m.purchase > 0 && `・占進貨 ${((m.loss / m.purchase) * 100).toFixed(1)}%`}
          </p>
          <DailyBars values={lossDaily} month={month} label="損耗" lastDay={dayN} color="var(--color-c-loss)" />
        </Card>
      </section>
    </div>
  )
}

function Row({ label, value, hint, strong, tone }: { label: string; value: number; hint?: string; strong?: boolean; tone?: 'warn' }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <span className="min-w-0">
        <span className={`block text-[15px] ${strong ? 'font-semibold text-ink' : 'text-ink-2'}`}>{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <Money
        value={value}
        className={`shrink-0 ${strong ? 'text-xl font-bold' : 'text-[17px] font-semibold'} ${value < 0 ? 'text-neg' : tone === 'warn' ? 'text-warn' : 'text-ink'}`}
      />
    </div>
  )
}

function Forecast({ fc, goSettings, avgTicket }: { fc: ReturnType<typeof forecast>; goSettings: () => void; avgTicket: number }) {
  const status = {
    reached: { text: '已達損益兩平', tone: 'brand' as const },
    near: { text: '接近損益兩平', tone: 'warn' as const },
    behind: { text: '尚未達損益兩平', tone: 'neg' as const },
    unknown: { text: '資料不足', tone: 'muted' as const },
  }[fc.status]
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold">
          <TrendingUp size={18} className="text-brand" aria-hidden /> 月底營運預測
        </h3>
        <Badge tone={status.tone}>{status.text}</Badge>
      </div>
      {fc.fixedPlanned === 0 ? (
        <p className="mt-2 text-sm text-muted">
          填寫本月固定開銷預算（房租、人事、水電），才能預測月底結果。
          <button onClick={goSettings} className="ml-1 font-medium text-brand underline underline-offset-2">
            前往設定
          </button>
        </p>
      ) : fc.varRate === null ? (
        <p className="mt-2 text-sm text-muted">本月還沒有營收紀錄，記帳後會自動預測。</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
            <Metric label="預估月營收" value={fc.projIncome} hint={`已營業 ${fc.recordedDays} 天，日均 $${Math.round(fc.dailyIncome).toLocaleString('zh-TW')}`} />
            <Metric label="預估月底結餘" value={fc.projBalance} tone="auto" hint="已扣固定開銷預算" />
          </div>
          {fc.breakEven !== null && fc.progress !== null && (
            <div className="mt-4">
              <div className="mb-1.5 flex justify-between text-xs text-muted">
                <span>損益兩平營收 <Money value={fc.breakEven} /></span>
                <span>{Math.round(fc.progress * 100)}%</span>
              </div>
              <ProgressBar value={fc.progress} label="損益兩平進度" color={fc.status === 'reached' ? 'var(--color-brand-2)' : fc.status === 'near' ? 'var(--color-warn)' : 'var(--color-neg)'} />
              {fc.gap !== null && fc.gap > 0 ? (
                <p className="mt-2 text-sm text-ink-2">
                  還差 <Money value={fc.gap} className="font-semibold text-ink" /> 營收
                  {fc.ordersNeeded !== null && avgTicket > 0 && <>，約 {fc.ordersNeeded.toLocaleString('zh-TW')} 單</>}
                  {fc.requiredDaily !== null && (
                    <>
                      ；剩 {fc.daysLeft} 個營業日，每天需 <Money value={fc.requiredDaily} className="font-semibold text-ink" />
                    </>
                  )}
                </p>
              ) : (
                <p className="mt-2 text-sm text-ink-2">本月營收已超過損益兩平估算點。</p>
              )}
            </div>
          )}
          <p className="mt-3 text-xs leading-relaxed text-muted">
            估算方式：以本月進貨與變動雜支占營收比例（{fc.varRate !== null ? `${Math.round(fc.varRate * 100)}%` : '—'}）推算，固定開銷取預算與已記帳較大者，不含庫存變化。
          </p>
        </>
      )}
    </Card>
  )
}

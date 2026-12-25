import { useCallback, useEffect, useRef, useState } from 'react'
import { Calculator, CalendarDays, CalendarRange, Gauge, House, Keyboard, Mic, Settings as SettingsIcon, ShieldCheck } from 'lucide-react'
import { fixedTotal, monthPlan, targetProfitOf, type Profile } from './lib/breakeven'
import { parseLedger, summarizeDrafts } from './lib/ledger-parser'
import { addDays, monthOf, todayStr } from './lib/date'
import {
  CommitError, KEY_V2, commitDrafts, deleteTxn, emptyData, load, newId, overridesFor, profileFor, sampleData, save, setProfile,
  setSettled, toggleBusinessDay, updateTxn, vendorName, type AppData, type Txn,
} from './lib/store'
import { Capture } from './pages/Capture'
import { Home } from './pages/Home'
import { Records } from './pages/Records'
import { Review, type ReviewState } from './pages/Review'
import { Settings } from './pages/Settings'
import { Setup } from './pages/Setup'
import { Simulator } from './pages/Simulator'
import { blankDraft } from './lib/drafts'
import { loadSetupDraft } from './lib/setupDraft'
import { Button, Dialog, Money } from './ui/kit'
import { TodayEntries } from './ui/TodayEntries'
import { TxnSheet } from './ui/TxnSheet'

type Tab = 'home' | 'records' | 'sim' | 'settings'

const TABS: { key: Tab; label: string; icon: typeof House }[] = [
  { key: 'home', label: '營運首頁', icon: House },
  { key: 'records', label: '每日紀錄', icon: CalendarDays },
  { key: 'sim', label: '損益試算', icon: Calculator },
  { key: 'settings', label: '基本設定', icon: SettingsIcon },
]

export default function App() {
  const [data, setDataState] = useState<AppData>(() => load())
  const dataRef = useRef(data)
  const [tab, setTab] = useState<Tab>('home')
  const [toast, setToastState] = useState<string | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const [capture, setCapture] = useState<{ mode: 'voice' | 'text'; text: string } | null>(null)
  const [review, setReview] = useState<ReviewState | null>(null)
  const [editTxn, setEditTxn] = useState<Txn | null>(null)
  const [editToday, setEditToday] = useState(false)
  const [done, setDone] = useState<{ income: number; purchase: number; other: number; count: number } | null>(null)
  // 修改損益模型到一半被系統重新載入時，回來仍停在精靈裡
  const [wizard, setWizard] = useState(() => loadSetupDraft(monthOf(todayStr())) !== null)

  const toastMsg = (s: string) => {
    setToastState(s)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastState(null), 2600)
  }

  /** 更新資料並立即寫入本機 */
  const setData = (next: AppData | ((d: AppData) => AppData)) => {
    const v = typeof next === 'function' ? next(dataRef.current) : next
    dataRef.current = v
    setDataState(v)
    setSaveFailed(!save(v))
  }
  const update = (fn: (d: AppData) => AppData) => setData(fn)

  // 舊版資料在第一次開啟時轉換並寫入新格式；舊版原始資料保留不刪
  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY_V2) && dataRef.current.onboarded) save(dataRef.current)
    } catch {
      /* 私密模式等無法寫入時略過 */
    }
  }, [])

  const today = todayStr()
  const month = monthOf(today)
  const loadSample = useCallback(() => setData(sampleData()), [setData])

  if (!data.onboarded) {
    return <Welcome onSample={loadSample} onStart={() => setData({ ...emptyData(), onboarded: true })} />
  }

  if (!data.setupDone || wizard) {
    return (
      <Setup
        initial={profileFor(data, month)}
        shopName={data.shopName}
        month={month}
        overrides={overridesFor(data, month)}
        today={today}
        askBackfill={!data.setupDone && !data.txns.some((t) => t.cat === 'income' && monthOf(t.date) === month && t.date < today)}
        onCancel={data.setupDone ? () => setWizard(false) : undefined}
        onDone={(p, name, backfill) => {
          setData((d) => {
            let next: AppData = { ...setProfile(d, month, p), shopName: name, setupDone: true }
            if (backfill && backfill > 0) {
              const t: Txn = {
                id: newId(), date: addDays(today, -1), cat: 'income', sub: 'sales', name: '本月先前營收（補登）', amount: backfill,
                paid: true, paidDate: addDays(today, -1), source: 'manual', createdAt: Date.now(),
              }
              next = { ...next, txns: [...next.txns, t] }
            } else if (!backfill && !d.setupDone && !d.txns.some((t) => t.cat === 'income' && monthOf(t.date) === month && t.date < today)) {
              next = { ...next, startDate: today }
            }
            return next
          })
          setWizard(false)
          setTab('home')
          toastMsg('損益模型已建立')
        }}
      />
    )
  }

  const profile = profileFor(data, month)
  const plan = monthPlan({
    profile, month, txns: data.txns, overrides: overridesFor(data, month), today, settled: data.settled, startDate: data.startDate,
  })

  const startReview = (text: string, source: 'voice' | 'text') => {
    const r = parseLedger(text, { vendors: dataRef.current.vendors, rules: dataRef.current.rules })
    if (!r.items.length) {
      toastMsg('沒有辨識到金額，請再說一次或改用文字輸入')
      return
    }
    setCapture(null)
    setReview({ batchId: newId(), source, rawText: text, items: r.items, notes: r.notes })
  }

  const confirmReview = (s: ReviewState): string | null => {
    try {
      const next = commitDrafts(dataRef.current, s.items, s.batchId, s.source)
      if (next === dataRef.current) {
        setReview(null)
        return null // 已儲存過（重複點擊），不再寫入
      }
      if (!save(next)) return '手機儲存空間無法寫入'
      dataRef.current = next
      setDataState(next)
      setSaveFailed(false)
      setReview(null)
      const sum = summarizeDrafts(s.items)
      setDone({ income: sum.income, purchase: sum.purchase, other: sum.expense + sum.loss, count: s.items.length })
      return null
    } catch (e) {
      return e instanceof CommitError ? e.message : '儲存失敗'
    }
  }

  const saveProfile = (p: Profile) => setData((d) => setProfile(d, month, p))
  const toggleDay = (date: string) => {
    update((d) => toggleBusinessDay(d, date))
    toastMsg('營業日已調整，目標已重新分攤')
  }
  const settle = (date: string, on: boolean) => {
    update((d) => setSettled(d, date, on))
    toastMsg(on ? '今日已結帳，剩餘營業日目標已重新分攤' : '已取消今日結帳')
  }
  const manual = (date = today) => setReview({ batchId: newId(), source: 'manual', rawText: '', items: [blankDraft(null, date)], notes: [] })

  const simBase = {
    mode: profile.mode,
    price: profile.price,
    unitCost: profile.unitCost,
    costRate: profile.costRate,
    fixed: fixedTotal(profile),
    days: plan.D,
    targetProfit: targetProfitOf(profile),
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col">
      <header className="pt-safe sticky top-0 z-20 border-b border-line bg-bg/95 px-4 pb-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold tracking-wide text-brand">損益達標倒數器</p>
            <h1 className="truncate text-[20px] leading-tight font-bold">{data.shopName || '我的小店'}</h1>
            <p className="text-xs text-muted">{TABS.find((t) => t.key === tab)?.label}・損益兩平與每日目標</p>
          </div>
          <span className="shrink-0 text-sm text-ink-2">{today.slice(5).replace('-', '/')}</span>
        </div>
        {data.sample && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-[var(--radius-ctl)] bg-warn-soft px-3 py-2 text-sm">
            <span className="text-warn">目前是範例資料</span>
            <button
              className="rounded-lg bg-surface px-3 py-1.5 font-semibold text-ink shadow-sm active:bg-sunken"
              onClick={() => {
                setData({ ...emptyData(), onboarded: true })
                toastMsg('已清空範例，請建立你的損益模型')
              }}
            >
              清空範例，設定我的店
            </button>
          </div>
        )}
        {saveFailed && (
          <p role="alert" className="mt-2 rounded-lg bg-neg-soft px-3 py-1.5 text-sm text-neg">
            手機儲存空間無法寫入（可能是私密瀏覽模式），請記得匯出備份。
          </p>
        )}
      </header>

      <main className={`flex-1 px-4 pt-4 ${tab === 'home' ? 'pb-44' : 'pb-28'}`}>
        {tab === 'home' && (
          <Home
            plan={plan}
            onSettle={(on) => settle(today, on)}
            onToggleToday={() => toggleDay(today)}
            goSettings={() => setTab('settings')}
            onEditToday={() => setEditToday(true)}
            onBackfill={(amount) => {
              setData((d) => {
                const from = d.startDate
                if (!from || monthOf(from) !== month) return d
                const t: Txn = {
                  id: newId(), date: addDays(from, -1), cat: 'income', sub: 'sales', name: '本月先前營收（補登）', amount,
                  paid: true, paidDate: addDays(from, -1), source: 'manual', createdAt: Date.now(),
                }
                return { ...d, startDate: undefined, txns: [...d.txns, t] }
              })
              toastMsg('已補登，本月改用整個月計算')
            }}
          />
        )}
        {tab === 'records' && <Records data={data} today={today} onEdit={setEditTxn} onAdd={manual} onToggleDay={toggleDay} onSettle={settle} />}
        {tab === 'sim' && (
          <Simulator
            key={JSON.stringify(simBase)}
            base={simBase}
            profile={profile}
            extra={plan.ok ? plan.A : 0}
            onApply={(p) => {
              saveProfile(p)
              toastMsg('已套用到正式設定，目標已重新計算')
              return null
            }}
          />
        )}
        {tab === 'settings' && (
          <Settings
            data={data}
            month={month}
            update={update}
            saveProfile={saveProfile}
            replaceAll={(d) => setData(d)}
            openWizard={() => setWizard(true)}
            toast={toastMsg}
          />
        )}
      </main>

      {tab === 'home' && (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-bg/95 backdrop-blur">
          <div className="mx-auto flex max-w-[520px] gap-2 px-4 py-2.5">
            <Button size="lg" icon={Mic} className="flex-1" onClick={() => setCapture({ mode: 'voice', text: '' })}>
              記錄今日營運
            </Button>
            <Button size="lg" kind="secondary" icon={Keyboard} aria-label="用文字記錄" onClick={() => setCapture({ mode: 'text', text: '' })}>
              文字
            </Button>
          </div>
        </div>
      )}

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur" aria-label="主要導覽">
        <div className="mx-auto grid max-w-[520px] grid-cols-4">
          {TABS.map(({ key, label, icon: I }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${tab === key ? 'text-brand' : 'text-muted'}`}
              aria-current={tab === key ? 'page' : undefined}
            >
              <I size={22} strokeWidth={tab === key ? 2.2 : 1.8} aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </nav>

      {capture && <Capture mode={capture.mode} initialText={capture.text} onParsed={startReview} onClose={() => setCapture(null)} />}
      {review && (
        <Review
          state={review}
          profile={profile}
          onChange={setReview}
          onClose={() => setReview(null)}
          onRestart={() => {
            setCapture({ mode: 'text', text: review.rawText })
            setReview(null)
          }}
          onConfirm={confirmReview}
        />
      )}
      {editToday && (
        <TodayEntries
          data={data}
          today={today}
          onClose={() => setEditToday(false)}
          onEdit={setEditTxn}
          onAdd={() => {
            setEditToday(false)
            manual(today)
          }}
        />
      )}
      {done && (
        <Dialog title="✓ 今天輸入完成" confirmLabel="好" onConfirm={() => setDone(null)}>
          <dl className="space-y-2 rounded-[var(--radius-ctl)] bg-sunken px-4 py-3">
            <div className="flex justify-between"><dt className="text-ink-2">營業額</dt><dd><Money value={done.income} className="font-semibold text-pos" /></dd></div>
            <div className="flex justify-between"><dt className="text-ink-2">貨款（進貨）</dt><dd><Money value={done.purchase} className="font-semibold" /></dd></div>
            {done.other > 0 && <div className="flex justify-between"><dt className="text-ink-2">其他費用</dt><dd><Money value={done.other} className="font-semibold" /></dd></div>}
          </dl>
          <p className="mt-2 text-center text-sm text-muted">已記錄 {done.count} 筆，今日目標已更新。要修改請按今日目標卡片上的「編輯」。</p>
        </Dialog>
      )}
      {editTxn && (
        <TxnSheet
          title="修改紀錄"
          profile={profileFor(data, monthOf(editTxn.date))}
          value={{
            key: editTxn.id,
            date: editTxn.date,
            cat: editTxn.cat,
            sub: editTxn.sub,
            name: editTxn.name,
            vendor: vendorName(data, editTxn),
            amount: editTxn.amount,
            method: editTxn.method,
            paid: editTxn.paid,
            note: editTxn.note,
            inModel: editTxn.inModel,
          }}
          onClose={() => setEditTxn(null)}
          onDelete={() => {
            update((d) => deleteTxn(d, editTxn.id))
            setEditTxn(null)
            toastMsg('已刪除，目標已重新計算')
          }}
          onSave={(e) => {
            update((d) =>
              updateTxn(
                d,
                {
                  ...editTxn,
                  date: e.date,
                  cat: e.cat!,
                  sub: e.sub!,
                  name: e.name.trim() || editTxn.name,
                  amount: e.amount!,
                  note: e.note,
                  inModel: e.cat === 'expense' || e.cat === 'loss' ? e.inModel : undefined,
                },
                { remember: e.remember },
              ),
            )
            setEditTxn(null)
            toastMsg('已更新，目標已重新計算')
          }}
        />
      )}
      {toast && (
        <div
          role="status"
          className="fade-in fixed inset-x-0 bottom-40 z-[60] mx-auto w-fit max-w-[90%] rounded-full bg-ink px-5 py-2.5 text-center text-sm font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  )
}

function Welcome({ onSample, onStart }: { onSample: () => void; onStart: () => void }) {
  // 範例小店不再出現在歡迎頁；網址加 ?sample 仍可載入（展示與測試用）
  useEffect(() => {
    if (new URLSearchParams(location.search).has('sample')) onSample()
  }, [onSample])
  const features = [
    { icon: Gauge, title: '每天要賣幾份才打平', text: '輸入固定成本與售價，馬上算出每日營業額與銷售份數。' },
    { icon: CalendarRange, title: '目標每天自動重新分攤', text: '今天沒達標，差額平均加到剩下的營業日；超標就自動減壓。' },
    { icon: ShieldCheck, title: '資料只在你的手機', text: '免登入、不上傳，可隨時匯出備份。' },
  ]
  const questions = ['今天要賣幾份？', '要做多少營業額？', '這個月會賺還是賠？']
  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center px-6 py-10">
      <div className="flex items-center gap-4">
        <img src="/icon-v2.svg" alt="" className="h-16 w-16 shrink-0 rounded-2xl" />
        <h1 className="text-[28px] leading-tight font-bold text-brand">損益達標倒數器</h1>
      </div>
      <p className="mt-5 text-sm font-medium text-ink-2">損益兩平計算與每日動態營運目標</p>
      <div className="mt-5">
        <p className="text-[17px] font-semibold text-ink">打開就知道：</p>
        <ul className="mt-2 space-y-1.5">
          {questions.map((q) => (
            <li key={q} className="text-[22px] leading-snug font-bold text-ink">
              {q}
            </li>
          ))}
        </ul>
      </div>
      <ul className="mt-7 space-y-4">
        {features.map(({ icon: I, title, text }) => (
          <li key={title} className="flex gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <I size={20} aria-hidden />
            </span>
            <span>
              <span className="block font-semibold">{title}</span>
              <span className="block text-sm text-ink-2">{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <Button size="lg" className="w-full" onClick={onStart}>
          建立我的損益模型
        </Button>
      </div>
    </div>
  )
}

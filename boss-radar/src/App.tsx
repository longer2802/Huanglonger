import { useEffect, useRef, useState } from 'react'
import { AudioLines, House, ReceiptText, Settings as SettingsIcon, ShieldCheck, Store, Truck } from 'lucide-react'
import { parseLedger } from './lib/ledger-parser'
import { todayStr } from './lib/date'
import {
  CommitError, KEY_V2, commitDrafts, deleteTxn, emptyData, load, markPaid, newId, sampleData, save, updateTxn, upsertVendor, vendorName,
  type AppData, type Txn,
} from './lib/store'
import { Capture } from './pages/Capture'
import { Home } from './pages/Home'
import { Records } from './pages/Records'
import { Review, type ReviewState } from './pages/Review'
import { blankDraft } from './lib/drafts'
import { Settings } from './pages/Settings'
import { Vendors } from './pages/Vendors'
import { Button } from './ui/kit'
import { TxnSheet } from './ui/TxnSheet'

type Tab = 'home' | 'records' | 'vendors' | 'settings'

const TABS: { key: Tab; label: string; icon: typeof House }[] = [
  { key: 'home', label: '首頁', icon: House },
  { key: 'records', label: '明細', icon: ReceiptText },
  { key: 'vendors', label: '廠商', icon: Store },
  { key: 'settings', label: '設定', icon: SettingsIcon },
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

  // 舊版（V1）資料在第一次開啟時轉成 V2 並寫入；V1 原始資料保留不刪
  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY_V2) && dataRef.current.onboarded) save(dataRef.current)
    } catch {
      /* 私密模式等無法寫入時略過 */
    }
  }, [])

  if (!data.onboarded) {
    return (
      <Onboarding
        onSample={() => setData(sampleData())}
        onEmpty={() => {
          setData({ ...emptyData(), onboarded: true })
          setTab('settings')
        }}
      />
    )
  }

  const startReview = (text: string, source: 'voice' | 'text') => {
    const r = parseLedger(text, { vendors: dataRef.current.vendors, rules: dataRef.current.rules })
    if (!r.items.length) {
      toastMsg('沒有辨識到金額，請再說一次或改用手動記帳')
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
      setTab('home')
      toastMsg(`已記帳 ${s.items.length} 筆`)
      return null
    } catch (e) {
      return e instanceof CommitError ? e.message : '儲存失敗'
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col">
      <header className="pt-safe sticky top-0 z-20 border-b border-line bg-bg/95 px-4 pb-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-[20px] font-bold">{data.shopName || '我的小店'}</h1>
            <p className="text-xs text-muted">智慧營運管理助手</p>
          </div>
          <span className="shrink-0 text-sm text-ink-2">{todayStr().slice(5).replace('-', '/')}</span>
        </div>
        {data.sample && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-[var(--radius-ctl)] bg-warn-soft px-3 py-2 text-sm">
            <span className="text-warn">目前是範例資料</span>
            <button
              className="rounded-lg bg-surface px-3 py-1.5 font-semibold text-ink shadow-sm active:bg-sunken"
              onClick={() => {
                setData({ ...emptyData(), onboarded: true })
                setTab('settings')
                toastMsg('已清空範例，先設定本月固定開銷')
              }}
            >
              清空範例開始記我的店
            </button>
          </div>
        )}
        {saveFailed && (
          <p role="alert" className="mt-2 rounded-lg bg-neg-soft px-3 py-1.5 text-sm text-neg">
            手機儲存空間無法寫入（可能是私密瀏覽模式），請記得匯出備份。
          </p>
        )}
      </header>

      <main className="flex-1 px-4 pt-4 pb-28">
        {tab === 'home' && (
          <Home
            data={data}
            onVoice={() => setCapture({ mode: 'voice', text: '' })}
            onText={() => setCapture({ mode: 'text', text: '' })}
            onManual={() => setReview({ batchId: newId(), source: 'manual', rawText: '', items: [blankDraft()], notes: [] })}
            goSettings={() => setTab('settings')}
          />
        )}
        {tab === 'records' && (
          <Records
            data={data}
            onEdit={setEditTxn}
            onAdd={() => setReview({ batchId: newId(), source: 'manual', rawText: '', items: [blankDraft()], notes: [] })}
          />
        )}
        {tab === 'vendors' && (
          <Vendors
            data={data}
            onSaveVendor={(v) => {
              update((d) => upsertVendor(d, v))
              toastMsg('已儲存廠商資料')
            }}
            onPay={(ids) => {
              update((d) => markPaid(d, ids, todayStr()))
              toastMsg(`已付清 ${ids.length} 筆貨款`)
            }}
            onEditTxn={setEditTxn}
          />
        )}
        {tab === 'settings' && <Settings data={data} update={update} replaceAll={(d) => setData(d)} toast={toastMsg} />}
      </main>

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
          vendors={data.vendors}
          onChange={setReview}
          onClose={() => setReview(null)}
          onRestart={() => {
            setCapture({ mode: 'text', text: review.rawText })
            setReview(null)
          }}
          onConfirm={confirmReview}
        />
      )}
      {editTxn && (
        <TxnSheet
          title="修改交易"
          vendors={data.vendors}
          value={{
            key: editTxn.id, date: editTxn.date, cat: editTxn.cat, sub: editTxn.sub, name: editTxn.name,
            vendor: vendorName(data, editTxn), amount: editTxn.amount, method: editTxn.method, paid: editTxn.paid, note: editTxn.note,
          }}
          onClose={() => setEditTxn(null)}
          onDelete={() => {
            update((d) => deleteTxn(d, editTxn.id))
            setEditTxn(null)
            toastMsg('已刪除')
          }}
          onSave={(e) => {
            update((d) =>
              updateTxn(
                d,
                {
                  ...editTxn, date: e.date, cat: e.cat!, sub: e.sub!, name: e.name.trim() || editTxn.name, amount: e.amount!,
                  method: e.method, paid: e.paid, paidDate: e.paid ? (editTxn.paid ? editTxn.paidDate : todayStr()) : undefined, note: e.note,
                },
                { vendor: e.cat === 'purchase' ? e.vendor ?? '' : undefined, remember: e.remember },
              ),
            )
            setEditTxn(null)
            toastMsg('已更新')
          }}
        />
      )}
      {toast && (
        <div role="status" className="fade-in fixed inset-x-0 bottom-24 z-[60] mx-auto w-fit max-w-[90%] rounded-full bg-ink px-5 py-2.5 text-center text-sm font-medium text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  )
}

function Onboarding({ onSample, onEmpty }: { onSample: () => void; onEmpty: () => void }) {
  const features = [
    { icon: AudioLines, title: '一句話記完一整天', text: '營收、各家廠商貨款、雜支、損耗一次說完，自動拆帳分類。' },
    { icon: Truck, title: '廠商貨款不漏記', text: '每家廠商獨立明細，月結未付一目了然。' },
    { icon: ShieldCheck, title: '資料只在你的手機', text: '免登入、不上傳，可隨時匯出備份。' },
  ]
  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center px-6 py-10">
      <img src="/icon.svg" alt="" className="h-16 w-16 rounded-2xl" />
      <p className="mt-6 text-sm font-semibold text-brand">Boss Radar</p>
      <h1 className="mt-1 text-[28px] leading-tight font-bold">小微型商家的
        <br />
        智慧營運管理助手
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-2">老闆負責講，系統負責分類、計算、記帳與分析。</p>
      <ul className="mt-6 space-y-4">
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
      <div className="mt-8 space-y-2">
        <Button size="lg" className="w-full" onClick={onSample}>
          載入範例小店資料體驗
        </Button>
        <Button size="lg" kind="secondary" className="w-full" onClick={onEmpty}>
          清空範例開始記我的店
        </Button>
      </div>
    </div>
  )
}

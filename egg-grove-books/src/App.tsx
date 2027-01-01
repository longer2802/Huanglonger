import { useEffect, useState } from 'react'
import { CalendarRange, Coins, Settings, TriangleAlert, Wallet } from 'lucide-react'
import { MonthPage } from './pages/MonthPage'
import { YearPage } from './pages/YearPage'
import { CashPage } from './pages/CashPage'
import { SettingsPage } from './pages/SettingsPage'
import { APP_NAME, Mark } from './ui/common'
import { Toasts } from './ui/toast'
import { Button } from './ui/kit'
import { monthOf, type Month } from './lib/books'
import { retrySave, useData, useSaveError } from './lib/store'
import { UpdatePrompt } from './ui/UpdatePrompt'

const TABS = [
  { id: 'month', label: '本月收支', icon: Wallet },
  { id: 'year', label: '年度加總', icon: CalendarRange },
  { id: 'cash', label: '收銀台預備金', icon: Coins },
  { id: 'settings', label: '設定', icon: Settings },
] as const
type Tab = (typeof TABS)[number]['id']
const fromHash = (): Tab => { const h = location.hash.replace('#/', ''); return (TABS.some((t) => t.id === h) ? h : 'month') as Tab }

export function App() {
  const [tab, setTab] = useState<Tab>(fromHash)
  const [month, setMonth] = useState<Month>(() => monthOf())
  const [year, setYear] = useState(() => Number(monthOf().slice(0, 4)))
  const saveErr = useSaveError()
  const data = useData()
  useEffect(() => { document.title = data.profile?.name ? `${data.profile.name}・內帳` : APP_NAME }, [data.profile?.name])
  useEffect(() => { const f = () => setTab(fromHash()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  const go = (t: string) => { location.hash = `#/${t}`; window.scrollTo(0, 0) }
  const title = TABS.find((t) => t.id === tab)!.label

  return (
    <div className="mx-auto min-h-dvh max-w-[520px] pb-28">
      <header className="pt-safe sticky top-0 z-30 border-b border-line bg-bg/95 px-4 pb-3 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <Mark size={34} src={data.profile?.logo} />
          <div className="min-w-0">
            <h1 className="text-[17px] font-bold leading-tight">{title}</h1>
            <p className="truncate text-xs text-muted" data-testid="store-name">{data.profile?.name ? `${data.profile.name}・內帳` : APP_NAME}</p>
          </div>
        </div>
      </header>
      {saveErr && (
        <div role="alert" className="mx-4 mt-3 flex items-start gap-2 rounded-[var(--radius-ctl)] bg-neg-soft p-3 text-sm text-neg">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
          <span className="flex-1">{saveErr}</span>
          <Button size="sm" kind="secondary" onClick={retrySave}>重試</Button>
        </div>
      )}
      <main className="px-4 pt-4">
        {tab === 'month' && <MonthPage month={month} setMonth={setMonth} go={go} />}
        {tab === 'year' && <YearPage year={year} setYear={setYear} openMonth={(m) => { setMonth(m); go('month') }} />}
        {tab === 'cash' && <CashPage month={month} setMonth={setMonth} />}
        {tab === 'settings' && <SettingsPage />}
      </main>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur" aria-label="主要頁面">
        <div className="mx-auto grid max-w-[520px] grid-cols-4">
          {TABS.map((t) => {
            const I = t.icon
            const on = tab === t.id
            return (
              <button key={t.id} onClick={() => { if (t.id === 'year') setYear(Number(month.slice(0, 4))); go(t.id) }} aria-current={on ? 'page' : undefined} className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${on ? 'font-semibold text-brand' : 'text-muted'}`}>
                <I size={22} strokeWidth={on ? 2.2 : 1.8} aria-hidden />
                {t.label}
              </button>
            )
          })}
        </div>
      </nav>
      <Toasts />
      <UpdatePrompt />
    </div>
  )
}

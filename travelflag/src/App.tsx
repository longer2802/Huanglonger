import { lazy, Suspense, useEffect, useState } from 'react'
import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router'
import { BookOpen, Compass, Flag, Globe2, UserRound } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useApp, loadSettings } from './store/app'
import { syncService } from './data'
import { installVisibilityHandler, refreshNearby } from './services/location'
import { useSpace } from './lib/db'
import { SIM_ENABLED } from './services/sim'
import { wikiOf } from './services/guide'
import MapPage from './pages/MapPage'
import ArrivalSheet from './components/ArrivalSheet'
import { refreshData } from './hooks/useData'

const NearbyPage = lazy(() => import('./pages/NearbyPage'))
const PlantPage = lazy(() => import('./pages/PlantPage'))
const PassportPage = lazy(() => import('./pages/PassportPage'))
const MePage = lazy(() => import('./pages/MePage'))
const AttractionPage = lazy(() => import('./pages/AttractionPage'))
const DesignerPage = lazy(() => import('./pages/DesignerPage'))
const VisitPage = lazy(() => import('./pages/VisitPage'))
const PlaceNewPage = lazy(() => import('./pages/PlaceNewPage'))

const TABS = [
  { to: '/', label: '全球地圖', icon: Globe2 },
  { to: '/nearby', label: '附近景點', icon: Compass },
  { to: '/plant', label: '插旗', icon: Flag, main: true },
  { to: '/passport', label: '旅遊成就', icon: BookOpen },
  { to: '/me', label: '個人設定', icon: UserRound },
]

export default function App() {
  const toast = useApp((s) => s.toast)
  const simSpot = useApp((s) => s.simSpot)
  const position = useApp((s) => s.position)
  const guideLang = useApp((s) => s.settings.guideLang)
  const loc = useLocation()
  const [boot, setBoot] = useState(false)

  useEffect(() => {
    void (async () => {
      await loadSettings()
      setBoot(true)
      installVisibilityHandler()
      syncService.start(() => void loadSettings().then(refreshData))
    })()
  }, [])

  // 模擬模式：切到獨立資料空間，結束模擬時切回
  useEffect(() => {
    const user = useApp.getState().user
    useSpace(simSpot ? 'sim' : user ? `u_${user.uid}` : 'guest')
  }, [simSpot])

  // 位置改變 → 更新附近景點（內部會判斷移動距離，避免頻繁查詢）
  useEffect(() => {
    if (position) refreshNearby(false, wikiOf(guideLang))
  }, [position, guideLang])

  const hideNav = loc.pathname.startsWith('/designer')
  return (
    <div className="relative h-full">
      {simSpot && SIM_ENABLED && (
        <div className="sim-banner fixed inset-x-0 top-0 z-50 px-3 pb-1 text-center text-[12px] font-bold text-white" style={{ paddingTop: 'calc(var(--safe-t) + 4px)' }} role="status">
          開發者模擬模式：{simSpot}・紀錄存在獨立測試空間，不會寫入正式旅行紀錄
        </div>
      )}
      <Suspense fallback={<div className="grid h-full place-items-center text-muted">載入中…</div>}>
        {boot && (
          <Routes>
            <Route path="/" element={<MapPage />} />
            <Route path="/nearby" element={<NearbyPage />} />
            <Route path="/plant" element={<PlantPage />} />
            <Route path="/passport" element={<PassportPage />} />
            <Route path="/me" element={<MePage />} />
            <Route path="/attraction" element={<AttractionPage />} />
            <Route path="/designer" element={<DesignerPage />} />
            <Route path="/designer/:id" element={<DesignerPage />} />
            <Route path="/visit/:id" element={<VisitPage />} />
            <Route path="/place/new" element={<PlaceNewPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        )}
      </Suspense>
      {!hideNav && <BottomNav />}
      <ArrivalSheet />
      <AnimatePresence>
        {toast && <Toast key={toast.id} text={toast.text} kind={toast.kind} />}
      </AnimatePresence>
    </div>
  )
}

function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-black/5 bg-white/95 backdrop-blur" style={{ paddingBottom: 'var(--safe-b)' }} aria-label="主要導覽">
      <ul className="mx-auto flex h-16 max-w-xl items-end justify-around px-1">
        {TABS.map((t) => (
          <li key={t.to} className="flex-1">
            <NavLink
              to={t.to}
              end={t.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 pb-2 text-[11px] font-semibold ${t.main ? '' : isActive ? 'text-ocean' : 'text-muted'}`
              }
            >
              {({ isActive }) =>
                t.main ? (
                  <>
                    <span className={`-mt-5 grid h-14 w-14 place-items-center rounded-full bg-sunset text-white shadow-lg shadow-sunset/40 ring-4 ring-white ${isActive ? 'scale-105' : ''}`}>
                      <t.icon size={26} strokeWidth={2.4} aria-hidden />
                    </span>
                    <span className={isActive ? 'text-sunset' : 'text-ocean'}>{t.label}</span>
                  </>
                ) : (
                  <>
                    <t.icon size={22} strokeWidth={isActive ? 2.4 : 1.9} aria-hidden />
                    <span>{t.label}</span>
                  </>
                )
              }
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function Toast({ text, kind }: { text: string; kind: 'info' | 'error' | 'ok' }) {
  const set = useApp((s) => s.set)
  useEffect(() => {
    const t = setTimeout(() => set({ toast: null }), kind === 'error' ? 5000 : 2800)
    return () => clearTimeout(t)
  }, [kind, set])
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      role={kind === 'error' ? 'alert' : 'status'}
      className={`fixed inset-x-4 z-[60] mx-auto max-w-md rounded-2xl px-4 py-3 text-center text-sm font-semibold text-white shadow-xl ${kind === 'error' ? 'bg-red-700' : kind === 'ok' ? 'bg-forest' : 'bg-ocean'}`}
      style={{ bottom: 'calc(var(--nav-h) + 16px)' }}
    >
      {text}
    </motion.div>
  )
}

function NotFound() {
  const nav = useNavigate()
  return (
    <div className="page grid place-items-center text-center">
      <div>
        <p className="text-lg font-bold text-ocean">找不到這個頁面</p>
        <button className="btn btn-primary mt-4" onClick={() => nav('/')}>
          回到世界地圖
        </button>
      </div>
    </div>
  )
}

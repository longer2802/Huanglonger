import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { AppProvider } from './app/store'
import { Toasts } from './components/ui'
import { UpdatePrompt } from './components/UpdatePrompt'
import { HomePage } from './pages/Home'
import { RemotePage } from './pages/Remote'
import { DisplayPage } from './pages/Display'
import { StatusPage } from './pages/Status'
import { NowPage } from './pages/Now'

const SettingsPage = lazy(() => import('./pages/Settings').then((m) => ({ default: m.SettingsPage })))
const VoicePage = lazy(() => import('./pages/Voice').then((m) => ({ default: m.VoicePage })))
const HistoryPage = lazy(() => import('./pages/History').then((m) => ({ default: m.HistoryPage })))

export function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <Suspense fallback={<div className="p-6 text-leaf">載入中…</div>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/remote" element={<RemotePage />} />
            <Route path="/display" element={<DisplayPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/voice" element={<VoicePage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/status" element={<StatusPage />} />
            <Route path="/now" element={<NowPage />} />
            <Route path="*" element={<HomePage />} />
          </Routes>
        </Suspense>
        <Toasts />
        <UpdatePrompt />
      </AppProvider>
    </BrowserRouter>
  )
}

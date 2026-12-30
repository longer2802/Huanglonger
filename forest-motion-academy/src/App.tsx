import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import Home from './pages/Home'
import { UpdatePrompt } from './components/UpdatePrompt'

const Setup = lazy(() => import('./pages/Setup'))
const Play = lazy(() => import('./pages/Play'))
const WrongBook = lazy(() => import('./pages/WrongBook'))
const Forest = lazy(() => import('./pages/Forest'))
const CustomBank = lazy(() => import('./pages/CustomBank'))
const Settings = lazy(() => import('./pages/Settings'))
const Help = lazy(() => import('./pages/Help'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Players = lazy(() => import('./pages/Players'))

export default function App() {
  return (
    <>
      <Suspense fallback={<div className="grid h-full place-items-center text-lg font-bold text-forest">載入中…</div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/setup" element={<Setup />} />
          <Route path="/play" element={<Play />} />
          <Route path="/wrong" element={<WrongBook />} />
          <Route path="/forest" element={<Forest />} />
          <Route path="/custom" element={<CustomBank />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/players" element={<Players />} />
          <Route path="/help" element={<Help />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </Suspense>
      <UpdatePrompt />
    </>
  )
}

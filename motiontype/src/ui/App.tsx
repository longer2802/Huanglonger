import { lazy, Suspense, useEffect, useState } from 'react'
import { Home } from './Home'
import { Toasts } from './kit'
import { useRoute } from './router'

// 編輯器、作品頁較大，用到才載入（首頁保持輕量）
const Editor = lazy(() => import('./Editor'))
const Works = lazy(() => import('./Works'))
const Present = lazy(() => import('./Present'))

export function App() {
  const route = useRoute()
  const [update, setUpdate] = useState<ServiceWorker | null>(null)
  useEffect(() => {
    const f = (e: Event) => setUpdate((e as CustomEvent).detail)
    window.addEventListener('mt-update', f)
    return () => window.removeEventListener('mt-update', f)
  }, [])
  return (
    <>
      <Suspense fallback={<Loading />}>
        {route.name === 'home' && <Home />}
        {route.name === 'editor' && <Editor id={route.id} />}
        {route.name === 'works' && <Works />}
        {route.name === 'present' && <Present id={route.id} />}
      </Suspense>
      <Toasts />
      {update && (
        <div className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-[70] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-white shadow-xl">
          <span className="text-[14px]">字動森有新版本</span>
          <button className="min-h-11 rounded-xl bg-accent px-4 text-[14px] font-semibold text-ink" onClick={() => update.postMessage('skip-waiting')}>
            立即更新
          </button>
        </div>
      )}
    </>
  )
}

function Loading() {
  return (
    <div className="app-h flex items-center justify-center bg-bg text-sub" role="status">
      載入中…
    </div>
  )
}

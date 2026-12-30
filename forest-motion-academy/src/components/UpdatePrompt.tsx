import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** PWA：新版本通知與離線提示 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW()
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  // 「可離線使用」只是提示：幾秒後自動消失，遊戲中不顯示，避免擋住按鈕
  useEffect(() => {
    if (!offlineReady) return
    const t = setTimeout(() => setOfflineReady(false), 4000)
    return () => clearTimeout(t)
  }, [offlineReady, setOfflineReady])
  const inGame = location.pathname.startsWith('/play')
  if (!needRefresh && (!offlineReady || inGame) && online) return null
  return (
    <div className={`fixed inset-x-3 z-50 ${inGame ? 'top-3' : 'bottom-3'} mx-auto max-w-md rounded-2xl bg-forest-deep p-4 text-cream shadow-xl`} role="status">
      {!online && <p className="font-bold">目前離線中。已下載過的內容仍可使用；人體辨識模型需要先在連網時完成一次下載。</p>}
      {offlineReady && online && !inGame && (
        <div className="flex items-center gap-3">
          <p className="flex-1 font-bold">程式已可離線使用（人體辨識模型會在第一次開鏡頭時下載）。</p>
          <button className="rounded-xl bg-cream px-3 py-2 font-bold text-forest-deep" onClick={() => setOfflineReady(false)}>
            知道了
          </button>
        </div>
      )}
      {needRefresh && (
        <div className="flex items-center gap-3">
          <p className="flex-1 font-bold">有新版本可以更新。</p>
          <button className="rounded-xl bg-sun px-3 py-2 font-bold text-forest-deep" onClick={() => updateServiceWorker(true)}>
            立即更新
          </button>
          <button className="rounded-xl bg-white/20 px-3 py-2 font-bold" onClick={() => setNeedRefresh(false)}>
            稍後
          </button>
        </div>
      )}
    </div>
  )
}

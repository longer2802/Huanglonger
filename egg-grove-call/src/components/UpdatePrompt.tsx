import { useRegisterSW } from 'virtual:pwa-register/react'

/** 有新版本時提示更新（看板長時間開著也會收到） */
export function UpdatePrompt() {
  const { needRefresh: [need], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_u, r) { if (r) setInterval(() => void r.update(), 30 * 60_000) },
  })
  if (!need) return null
  return (
    <div role="status" className="fixed inset-x-3 bottom-3 z-[70] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink p-3 text-white shadow-xl">
      <span className="flex-1 text-[15px] font-bold">有新版本可以更新</span>
      <button className="btn btn-yolk !min-h-10" onClick={() => void updateServiceWorker(true)}>立即更新</button>
    </div>
  )
}

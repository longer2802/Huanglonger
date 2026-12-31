import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from './kit'

export function UpdatePrompt() {
  const { needRefresh: [need, setNeed], updateServiceWorker } = useRegisterSW()
  if (!need) return null
  return (
    <div className="fixed inset-x-4 bottom-20 z-[65] mx-auto flex max-w-[488px] items-center gap-3 rounded-[var(--radius-card)] bg-ink p-3 text-sm text-white shadow-lg">
      <span className="flex-1">有新版本可以更新</span>
      <Button size="sm" kind="secondary" onClick={() => setNeed(false)}>稍後</Button>
      <Button size="sm" onClick={() => updateServiceWorker(true)}>更新</Button>
    </div>
  )
}

import { toast } from './ui/kit'

/** 註冊 Service Worker（離線編輯）；有新版時提示重新整理 */
export function registerSW() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js')
      const notify = (w: ServiceWorker | null) => {
        if (!w) return
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) {
            window.dispatchEvent(new CustomEvent('mt-update', { detail: w }))
          }
        })
      }
      if (reg.waiting && navigator.serviceWorker.controller) window.dispatchEvent(new CustomEvent('mt-update', { detail: reg.waiting }))
      reg.addEventListener('updatefound', () => notify(reg.installing))
      let reloading = false
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloading) return
        reloading = true
        location.reload()
      })
    } catch {
      toast('離線功能無法啟用，仍可正常使用')
    }
  })
}

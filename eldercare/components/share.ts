import { toast } from './ui'

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    toast('已複製，可以貼到 LINE 了')
    return true
  } catch {
    // 舊版瀏覽器：用隱藏文字框複製
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    toast(ok ? '已複製，可以貼到 LINE 了' : '無法自動複製，請長按文字手動複製')
    return ok
  }
}

export const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function'

export async function shareText(title: string, text: string) {
  if (!canShare()) return copyText(text)
  try {
    await navigator.share({ title, text })
  } catch (e) {
    if ((e as Error).name !== 'AbortError') await copyText(text)
  }
}

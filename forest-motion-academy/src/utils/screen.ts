/** 全螢幕與螢幕常亮（依瀏覽器能力提供，不支援時不顯示或改用沉浸式版面） */
export function fullscreenSupported() {
  const d = document as Document & { webkitFullscreenEnabled?: boolean }
  return !!(document.fullscreenEnabled || d.webkitFullscreenEnabled)
}

export function isFullscreen() {
  const d = document as Document & { webkitFullscreenElement?: Element }
  return !!(document.fullscreenElement || d.webkitFullscreenElement)
}

export async function toggleFullscreen() {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }
  const d = document as Document & { webkitExitFullscreen?: () => Promise<void> }
  try {
    if (isFullscreen()) await (document.exitFullscreen?.() ?? d.webkitExitFullscreen?.())
    else await (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.())
  } catch {
    /* 使用者拒絕或不支援 */
  }
}

let lock: WakeLockSentinel | null = null
export function wakeLockSupported() {
  return 'wakeLock' in navigator
}
export async function keepAwake(on: boolean) {
  try {
    if (on && wakeLockSupported()) {
      lock = await navigator.wakeLock.request('screen')
    } else if (!on && lock) {
      await lock.release()
      lock = null
    }
  } catch {
    lock = null
  }
}

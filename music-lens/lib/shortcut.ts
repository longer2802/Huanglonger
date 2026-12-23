// iPhone 捷徑串接：App 裡的按鈕用 x-callback-url 叫出「捷徑」，
// 捷徑用內建「辨識音樂」（Shazam）辨識後，iOS 會打開 x-success 網址並附上捷徑輸出（result 參數）。
export const SHORTCUT_NAME = '聽歌懂歌'
export const SETUP_KEY = 'music-lens:shortcut-ready'

export function isIOS(ua = typeof navigator === 'undefined' ? '' : navigator.userAgent, touch = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints): boolean {
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touch > 1)
}
export const isAndroid = (ua = typeof navigator === 'undefined' ? '' : navigator.userAgent) => /Android/i.test(ua)

/** extra：附加在 x-success 網址後的參數，例如 '&resync=1'（播放器的「重新跟曲」） */
export function shortcutRunUrl(origin: string, name = SHORTCUT_NAME, extra = ''): string {
  const e = encodeURIComponent
  return (
    'shortcuts://x-callback-url/run-shortcut?name=' +
    e(name) +
    '&x-success=' +
    e(`${origin}/?from=shortcut${extra}`) +
    '&x-cancel=' +
    e(`${origin}/?from=shortcut-cancel`) +
    '&x-error=' +
    e(`${origin}/?from=shortcut-error`)
  )
}

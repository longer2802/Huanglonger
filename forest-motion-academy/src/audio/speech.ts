import { useSettings } from '../stores/settings'

/**
 * 語音朗讀（Web Speech API）。優先使用 zh-TW 語音，英文用 en-US。
 * 找不到語音、被瀏覽器封鎖或朗讀卡住時，最長等待時間到就結束，遊戲不會卡住。
 */
let voices: SpeechSynthesisVoice[] = []

export function speechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
}

function loadVoices() {
  if (!speechSupported()) return
  voices = speechSynthesis.getVoices()
}
if (speechSupported()) {
  loadVoices()
  speechSynthesis.addEventListener?.('voiceschanged', loadVoices)
}

export function pickVoice(lang: 'zh' | 'en'): SpeechSynthesisVoice | null {
  if (!voices.length) loadVoices()
  const pref = lang === 'zh' ? ['zh-TW', 'zh_TW', 'cmn-Hant-TW', 'zh-HK', 'zh-CN', 'zh'] : ['en-US', 'en_US', 'en-GB', 'en']
  for (const p of pref) {
    const v = voices.find((x) => x.lang === p) ?? voices.find((x) => x.lang.startsWith(p))
    if (v) return v
  }
  return null
}

export function hasVoice(lang: 'zh' | 'en') {
  return speechSupported() && (pickVoice(lang) !== null || voices.length === 0)
}

export function stopSpeech() {
  if (speechSupported()) speechSynthesis.cancel()
}

export interface Segment {
  text: string
  lang: 'zh' | 'en'
}

/** 朗讀一段或多段文字；回傳的 Promise 一定會結束（正常結束、錯誤或逾時） */
export function speak(segments: Segment[] | string, maxMs?: number): Promise<void> {
  const segs = typeof segments === 'string' ? [{ text: segments, lang: 'zh' as const }] : segments
  const st = useSettings.getState()
  if (!st.voice || !speechSupported()) return Promise.resolve()
  stopSpeech()
  const total = segs.reduce((a, s) => a + s.text.length, 0)
  const limit = maxMs ?? Math.min(20000, 2000 + (total * 280) / st.rate)
  return new Promise<void>((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(() => {
      stopSpeech()
      finish()
    }, limit)
    segs.forEach((s, i) => {
      const u = new SpeechSynthesisUtterance(s.text)
      const v = pickVoice(s.lang)
      if (v) u.voice = v
      u.lang = s.lang === 'zh' ? (v?.lang ?? 'zh-TW') : (v?.lang ?? 'en-US')
      u.rate = st.rate * (s.lang === 'en' ? 0.9 : 1)
      u.volume = st.volume
      if (i === segs.length - 1) {
        u.onend = finish
        u.onerror = finish
      }
      speechSynthesis.speak(u)
    })
  })
}

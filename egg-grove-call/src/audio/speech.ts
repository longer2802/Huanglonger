// Web Speech API：優先 zh-TW 語音，播放時有逾時保護（部分瀏覽器不會觸發 onend）
export function speechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
}

export function voices(): SpeechSynthesisVoice[] {
  if (!speechSupported()) return []
  const v = speechSynthesis.getVoices()
  const rank = (x: SpeechSynthesisVoice) => (x.lang === 'zh-TW' ? 0 : /zh[-_]HK/i.test(x.lang) ? 1 : /^zh/i.test(x.lang) ? 2 : 9)
  return [...v].filter((x) => rank(x) < 9).sort((a, b) => rank(a) - rank(b))
}

export function onVoicesChanged(cb: () => void) {
  if (!speechSupported()) return () => {}
  speechSynthesis.addEventListener('voiceschanged', cb)
  return () => speechSynthesis.removeEventListener('voiceschanged', cb)
}

export interface SpeakOpts { voiceURI?: string; rate?: number; pitch?: number; volume?: number }

type TestHook = { __egcFakeSpeech?: boolean; __egcSpoken?: string[] }

export function speak(text: string, o: SpeakOpts = {}): Promise<void> {
  // 自動化測試用：無頭瀏覽器沒有真的語音引擎
  const w = window as unknown as TestHook
  if (w.__egcFakeSpeech) { (w.__egcSpoken ??= []).push(text); return new Promise((r) => setTimeout(r, 250)) }
  if (!speechSupported()) return Promise.reject(new Error('speech-unsupported'))
  return new Promise((resolve, reject) => {
    const u = new SpeechSynthesisUtterance(text)
    const vs = voices()
    const v = vs.find((x) => x.voiceURI === o.voiceURI) ?? vs[0]
    if (v) u.voice = v
    u.lang = v?.lang ?? 'zh-TW'
    u.rate = o.rate ?? 1; u.pitch = o.pitch ?? 1; u.volume = o.volume ?? 1
    const rate = Math.max(0.3, o.rate ?? 1)
    const limit = 2500 + (text.length * 320) / rate
    let done = false
    const end = (err?: Error) => { if (done) return; done = true; clearTimeout(t); if (err) reject(err); else resolve() }
    const t = setTimeout(() => end(), limit)
    u.onend = () => end()
    u.onerror = (e) => end(e.error === 'interrupted' || e.error === 'canceled' ? undefined : new Error(`speech-${e.error}`))
    speechSynthesis.cancel()
    speechSynthesis.speak(u)
  })
}

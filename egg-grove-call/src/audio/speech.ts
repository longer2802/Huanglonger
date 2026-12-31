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

// Safari 會把還沒播完的 utterance 回收掉（onend 不觸發、聲音被截斷），所以要留住參考
const keep = new Set<SpeechSynthesisUtterance>()
const primes = new Set<SpeechSynthesisUtterance>()
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * iPhone／iPad Safari：第一次 speechSynthesis.speak() 必須「同步」發生在使用者點擊裡，
 * 中間不能先 await（例如 AudioContext.resume），否則之後的語音都會被靜默擋掉，只剩 Web Audio 的叮咚聲。
 * 所有會發出聲音的按鈕，第一行就呼叫這個函式。
 */
export function primeSpeech() {
  if (!speechSupported()) return
  try {
    speechSynthesis.resume()
    const u = new SpeechSynthesisUtterance('　')
    u.volume = 0
    u.lang = 'zh-TW'
    keep.add(u); primes.add(u)
    u.onend = u.onerror = () => { keep.delete(u); primes.delete(u) }
    speechSynthesis.speak(u)
  } catch { /* 不支援 */ }
}

export async function speak(text: string, o: SpeakOpts = {}): Promise<void> {
  // 自動化測試用：無頭瀏覽器沒有真的語音引擎
  const w = window as unknown as TestHook
  if (w.__egcFakeSpeech) { (w.__egcSpoken ??= []).push(text); return new Promise((r) => setTimeout(r, 250)) }
  if (!speechSupported()) throw new Error('speech-unsupported')
  // WebKit：cancel() 後立刻 speak() 會把新的一句一起丟掉，所以有東西在播才取消，並稍等一下
  // 只有解鎖用的空白句在排隊時不要取消（取消會讓 iPhone 的解鎖失效），直接排在後面
  const others = [...keep].some((x) => !primes.has(x))
  if (others && (speechSynthesis.speaking || speechSynthesis.pending)) { speechSynthesis.cancel(); await sleep(150) }
  speechSynthesis.resume()
  return new Promise((resolve, reject) => {
    const u = new SpeechSynthesisUtterance(text)
    const vs = voices()
    const v = (o.voiceURI ? vs.find((x) => x.voiceURI === o.voiceURI) : undefined) ?? vs.find((x) => x.lang === 'zh-TW') ?? vs[0]
    if (v) u.voice = v
    u.lang = v?.lang ?? 'zh-TW'
    u.rate = o.rate ?? 1; u.pitch = o.pitch ?? 1; u.volume = o.volume ?? 1
    const rate = Math.max(0.3, o.rate ?? 1)
    const limit = 4000 + (text.length * 320) / rate
    let done = false, started = false
    const end = (err?: Error) => {
      if (done) return
      done = true; clearTimeout(t); clearTimeout(st); keep.delete(u)
      if (err) reject(err); else resolve()
    }
    const t = setTimeout(() => end(), limit)
    // 3 秒內都沒開始講：多半是瀏覽器擋住了自動播放語音，回報失敗而不是假裝播完
    const st = setTimeout(() => { if (!started) { speechSynthesis.cancel(); end(new Error('speech-blocked')) } }, 3000)
    u.onstart = () => { started = true }
    u.onend = () => end()
    u.onerror = (e) => end(e.error === 'interrupted' || e.error === 'canceled' ? undefined : new Error(`speech-${e.error}`))
    keep.add(u)
    speechSynthesis.speak(u)
  })
}

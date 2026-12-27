import type { Lang } from '../lib/types'

/**
 * 語音導覽播放器（Web Speech API）。
 * iPhone Safari 注意事項：
 * - 必須由使用者點擊觸發第一次 speak()
 * - getVoices() 一開始可能是空陣列，要等 voiceschanged
 * - 長句容易中斷 → 每段再切成 ≤ 180 字的小句逐一播放
 * - pause()/resume() 不可靠 → 暫停時直接 cancel，繼續時從目前小句重新念
 * - 不提供精確秒數，只顯示段落進度
 */
export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window

export function chunk(text: string, max = 180): string[] {
  const out: string[] = []
  const sentences = text.match(/[^。！？!?.;；]+[。！？!?.;；」』）)]*|[^。！？!?.;；]+$/g) ?? [text]
  let buf = ''
  for (const s of sentences) {
    if (s.length > max) {
      if (buf) out.push(buf)
      buf = ''
      // 超長句：以逗號切
      for (const part of s.match(new RegExp(`[^，,、]{1,${max}}[，,、]?`, 'g')) ?? [s]) out.push(part)
      continue
    }
    if ((buf + s).length > max && buf) {
      out.push(buf)
      buf = ''
    }
    buf += s
  }
  if (buf.trim()) out.push(buf)
  return out.map((x) => x.trim()).filter(Boolean)
}

let voicesCache: SpeechSynthesisVoice[] = []
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!speechSupported()) return Promise.resolve([])
  const now = speechSynthesis.getVoices()
  if (now.length) return Promise.resolve((voicesCache = now))
  return new Promise((res) => {
    const done = () => res((voicesCache = speechSynthesis.getVoices()))
    speechSynthesis.addEventListener('voiceschanged', done, { once: true })
    setTimeout(done, 1500)
  })
}

export function voicesFor(lang: Lang, all = voicesCache): SpeechSynthesisVoice[] {
  const [l, region] = lang.split('-')
  const exact = all.filter((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase())
  const zhTW = lang === 'zh-TW' ? all.filter((v) => /zh[-_](TW|HK|Hant)/i.test(v.lang)) : []
  const loose = all.filter((v) => v.lang.toLowerCase().startsWith(l.toLowerCase()))
  const list = [...exact, ...zhTW, ...loose]
  void region
  return [...new Map(list.map((v) => [v.voiceURI, v])).values()]
}

export interface PlayerState {
  status: 'idle' | 'playing' | 'paused' | 'error'
  segment: number
  chunk: number
  chunks: number
  error?: string
}

export class SpeechPlayer {
  private segments: string[][] = []
  private seg = 0
  private ch = 0
  private token = 0
  private listeners = new Set<(s: PlayerState) => void>()
  state: PlayerState = { status: 'idle', segment: 0, chunk: 0, chunks: 0 }
  lang: Lang = 'zh-TW'
  rate = 1
  voiceURI?: string

  load(segments: string[], lang: Lang) {
    this.stop()
    this.segments = segments.map((s) => chunk(s))
    this.lang = lang
    this.seg = 0
    this.ch = 0
    this.emit({ status: 'idle', segment: 0, chunk: 0, chunks: this.segments[0]?.length ?? 0 })
  }

  subscribe(f: (s: PlayerState) => void) {
    this.listeners.add(f)
    return () => void this.listeners.delete(f)
  }

  private emit(patch: Partial<PlayerState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((f) => f(this.state))
  }

  /** 從目前位置播放（必須在點擊事件裡呼叫第一次） */
  play(from?: number) {
    if (!speechSupported()) return this.emit({ status: 'error', error: '這個瀏覽器不支援語音朗讀，請使用文字閱讀' })
    if (from !== undefined) {
      this.seg = Math.max(0, Math.min(this.segments.length - 1, from))
      this.ch = 0
    }
    speechSynthesis.cancel()
    const my = ++this.token
    this.speakChunk(my)
  }

  private speakChunk(my: number): void {
    const chunks = this.segments[this.seg]
    if (!chunks) return this.emit({ status: 'idle', segment: 0, chunk: 0 })
    if (this.ch >= chunks.length) {
      if (this.seg + 1 >= this.segments.length) {
        this.seg = 0
        this.ch = 0
        return this.emit({ status: 'idle', segment: 0, chunk: 0, chunks: this.segments[0]?.length ?? 0 })
      }
      this.seg++
      this.ch = 0
      return this.speakChunk(my)
    }
    const u = new SpeechSynthesisUtterance(chunks[this.ch])
    u.lang = this.lang
    u.rate = this.rate
    const v = voicesCache.find((x) => x.voiceURI === this.voiceURI) ?? voicesFor(this.lang)[0]
    if (v) u.voice = v
    u.onend = () => {
      if (my !== this.token) return
      this.ch++
      this.speakChunk(my)
    }
    u.onerror = (e) => {
      if (my !== this.token || e.error === 'interrupted' || e.error === 'canceled') return
      this.emit({ status: 'error', error: e.error === 'language-unavailable' || e.error === 'voice-unavailable' ? '裝置沒有這個語言的語音，請到系統設定下載語音或切換導覽語言' : '語音播放中斷，可以按播放再試一次' })
    }
    this.emit({ status: 'playing', segment: this.seg, chunk: this.ch, chunks: chunks.length, error: undefined })
    speechSynthesis.speak(u)
  }

  /** 暫停：iOS 的 pause/resume 不可靠，所以停止並記住位置，繼續時從這一句重念 */
  pause() {
    if (this.state.status !== 'playing') return
    this.token++
    speechSynthesis.cancel()
    this.emit({ status: 'paused' })
  }

  resume() {
    if (this.state.status === 'paused') this.play()
  }

  stop() {
    this.token++
    if (speechSupported()) speechSynthesis.cancel()
    this.seg = 0
    this.ch = 0
    this.emit({ status: 'idle', segment: 0, chunk: 0 })
  }

  next() {
    if (this.seg + 1 < this.segments.length) this.jump(this.seg + 1)
  }
  prev() {
    this.jump(Math.max(0, this.state.chunk > 0 ? this.seg : this.seg - 1))
  }
  jump(i: number) {
    const playing = this.state.status === 'playing'
    this.seg = i
    this.ch = 0
    if (playing) this.play()
    else this.emit({ segment: i, chunk: 0, chunks: this.segments[i]?.length ?? 0 })
  }
  setRate(r: number) {
    this.rate = Math.min(1.5, Math.max(0.75, r))
    if (this.state.status === 'playing') this.play()
  }
}

export const player = new SpeechPlayer()

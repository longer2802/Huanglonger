// 瀏覽器語音辨識（Web Speech API）。不支援時回傳 supported=false，由文字輸入備援
import { useCallback, useEffect, useRef, useState } from 'react'

interface RecResult {
  isFinal: boolean
  0: { transcript: string }
}
interface RecEvent {
  resultIndex: number
  results: ArrayLike<RecResult>
}
interface Rec {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: RecEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecCtor = new () => Rec

export function speechCtor(): RecCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function platformNote(): string | null {
  if (typeof navigator === 'undefined') return null
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document)
  const standalone = (navigator as unknown as { standalone?: boolean }).standalone || matchMedia('(display-mode: standalone)').matches
  if (ios && standalone) return 'iPhone 主畫面模式下語音辨識可能無法啟動，可改用鍵盤上的麥克風或在 Safari 開啟。'
  if (ios) return 'iPhone 需在「設定 > Siri」開啟聽寫功能才能使用語音辨識。'
  return null
}

const ERRORS: Record<string, string> = {
  'not-allowed': '麥克風權限被拒絕，請在瀏覽器設定允許使用麥克風。',
  'service-not-allowed': '這個瀏覽器不允許語音辨識，請改用鍵盤麥克風或文字輸入。',
  network: '語音辨識需要網路連線，請確認網路後再試。',
  'no-speech': '沒有聽到聲音，請再說一次。',
  'audio-capture': '找不到麥克風。',
  'language-not-supported': '此裝置不支援中文語音辨識。',
}

export function useSpeech(onText: (finalText: string, interim: string) => void) {
  const Ctor = speechCtor()
  const rec = useRef<Rec | null>(null)
  const finalRef = useRef('')
  const cb = useRef(onText)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    cb.current = onText
  })

  const start = useCallback(
    (base = '') => {
      if (!Ctor) return
      setError(null)
      finalRef.current = base
      const r = new Ctor()
      r.lang = 'zh-TW'
      r.continuous = true
      r.interimResults = true
      r.onresult = (e) => {
        let interim = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i]
          if (res.isFinal) finalRef.current += res[0].transcript
          else interim += res[0].transcript
        }
        cb.current(finalRef.current, interim)
      }
      r.onerror = (e) => {
        if (e.error !== 'aborted') setError(ERRORS[e.error] ?? `語音辨識發生錯誤（${e.error}）`)
      }
      r.onend = () => {
        setListening(false)
        cb.current(finalRef.current, '')
      }
      rec.current = r
      try {
        r.start()
        setListening(true)
      } catch {
        setError('語音辨識無法啟動，請改用文字輸入。')
      }
    },
    [Ctor],
  )

  const stop = useCallback(() => rec.current?.stop(), [])

  useEffect(() => () => rec.current?.abort(), [])

  return { supported: !!Ctor, listening, error, start, stop }
}

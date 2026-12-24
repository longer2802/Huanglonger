'use client'
import { useEffect, useRef, useState } from 'react'
import { Layers, Mic, Music2, Search, Smartphone } from 'lucide-react'
import Guide, { ShortcutSteps } from './Guide'
import { isAndroid, isIOS, SETUP_KEY, shortcutRunUrl } from '@/lib/shortcut'
import { demo, fromRecognition, type Current } from '@/lib/open'
import { canRecord, recordClip, sendForRecognition, type ServerStatus } from '@/lib/recorder'
import { clockFromRecognition } from '@/lib/sync'
import { Btn, Card, Note, Sheet } from './ui'

const PRIVACY_KEY = 'music-lens:mic-notice'

export default function Listen({ status, onOpen, goSearch, toast }: { status: ServerStatus | null; onOpen: (c: Current) => void; goSearch: () => void; toast: (m: string) => void }) {
  const [guide, setGuide] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'notice' | 'recording' | 'sending' | 'matching'>('idle')
  const [left, setLeft] = useState(0)
  const [seconds, setSeconds] = useState(8)
  const [error, setError] = useState('')
  const abort = useRef<AbortController | null>(null)
  const available = status?.recognition === 'available'
  // 伺服器辨識未開放時：iPhone 改用捷徑（Shazam），Android 引導用分享
  const [device, setDevice] = useState<'ios' | 'android' | 'other'>('other')
  const [shortcutReady, setShortcutReady] = useState(false)
  const [setup, setSetup] = useState(false)
  useEffect(() => {
    setDevice(isIOS() ? 'ios' : isAndroid() ? 'android' : 'other')
    setShortcutReady(!!localStorage.getItem(SETUP_KEY))
  }, [])
  const mode: 'server' | 'shortcut' | 'share' | 'off' = available ? 'server' : device === 'ios' ? 'shortcut' : device === 'android' ? 'share' : 'off'
  const runShortcut = () => {
    localStorage.setItem(SETUP_KEY, '1')
    setShortcutReady(true)
    setSetup(false)
    const url = shortcutRunUrl(window.location.origin)
    ;(window as Window & { __lastShortcutUrl?: string }).__lastShortcutUrl = url // 供自動化測試檢查
    window.location.href = url
  }
  const onMic = () => {
    if (mode === 'shortcut') return shortcutReady ? runShortcut() : setSetup(true)
    if (mode === 'share') return setGuide(true)
    return start()
  }

  const start = async () => {
    setError('')
    if (!canRecord()) return setError('這個瀏覽器不支援錄音，請改用手動搜尋。')
    if (!localStorage.getItem(PRIVACY_KEY)) return setPhase('notice')
    abort.current = new AbortController()
    try {
      setPhase('recording')
      const { blob, captureStart } = await recordClip(seconds, setLeft, abort.current.signal)
      setPhase('sending')
      const r = await sendForRecognition(blob)
      if (!r.result) {
        setPhase('idle')
        return setError(r.message ?? '沒有辨識到歌曲。')
      }
      setPhase('matching')
      const c = await fromRecognition(r.result)
      if (r.result.timecodeSec != null && c.synced) c.startClock = clockFromRecognition(r.result.timecodeSec, captureStart, performance.now())
      setPhase('idle')
      onOpen(c)
    } catch (e) {
      setPhase('idle')
      const name = (e as Error).name
      if (name === 'AbortError') return
      setError(name === 'NotAllowedError' ? '沒有麥克風權限。請到瀏覽器設定允許麥克風，或改用手動搜尋。' : '錄音失敗，請改用手動搜尋。')
    }
  }

  const busy = phase === 'recording' || phase === 'sending' || phase === 'matching'
  const label = phase === 'recording' ? `聆聽中… ${left}` : phase === 'sending' ? '辨識中…' : phase === 'matching' ? '尋找歌詞…' : '點一下開始聽歌'

  return (
    <div className="px-5 safe-top">
      <header className="flex items-start justify-between gap-3 pt-4 pb-2">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight">聽歌懂歌</h1>
          <p className="text-dim text-[14px]">聽到歌，馬上看懂歌詞</p>
        </div>
        <button
          type="button"
          onClick={() => (device === 'ios' ? setSetup(true) : setGuide(true))}
          aria-label="捷徑設定教學"
          className="mt-1 flex shrink-0 flex-col items-center gap-1 rounded-2xl px-2 py-1.5 text-teal active:scale-95"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-gradient-to-br from-teal to-teal2 text-bg shadow-sm">
            <Layers size={22} />
          </span>
          <span className="text-[11px] font-medium">捷徑設定</span>
        </button>
      </header>

      <section className="flex flex-col items-center py-5">
        <button
          type="button"
          onClick={busy ? () => abort.current?.abort() : onMic}
          disabled={mode === 'off' && !busy}
          aria-label={mode === 'server' ? (busy ? '停止聆聽' : '開始聽歌辨識') : mode === 'shortcut' ? '用 Shazam 辨識' : mode === 'share' ? '用手機內建辨識' : '音樂辨識未開放'}
          className={`relative w-40 h-40 rounded-full flex items-center justify-center transition ${mode !== 'off' ? 'bg-teal/15 text-teal active:scale-95' : 'bg-panel text-faint'}`}
        >
          {phase === 'recording' && <span className="absolute inset-0 rounded-full border-2 border-teal animate-ping opacity-40" />}
          <span className={`w-28 h-28 rounded-full flex items-center justify-center ${mode !== 'off' ? 'bg-teal text-bg' : 'bg-panel2'}`}>
            <Mic size={56} />
          </span>
        </button>
        <p className="mt-4 text-[16px] font-medium" aria-live="polite">
          {mode === 'server' ? label : mode === 'shortcut' ? (shortcutReady ? '點一下用 Shazam 辨識' : '點一下設定 Shazam 辨識') : mode === 'share' ? '點一下看怎麼用內建辨識' : '音樂辨識目前未開放'}
        </p>
        {mode === 'shortcut' && shortcutReady && (
          <button type="button" onClick={() => setSetup(true)} className="mt-1 text-[13px] text-dim underline underline-offset-4">
            捷徑設定說明
          </button>
        )}
        {available && !busy && (
          <div className="mt-3 flex items-center gap-2 text-[13px] text-dim" role="radiogroup" aria-label="錄音長度">
            錄音長度
            {[5, 8, 12].map((s) => (
              <button key={s} type="button" role="radio" aria-checked={seconds === s} onClick={() => setSeconds(s)} className={`px-3 min-h-9 rounded-full ${seconds === s ? 'bg-teal/20 text-teal' : 'bg-panel2'}`}>
                {s} 秒
              </button>
            ))}
          </div>
        )}
        {error && <p className="mt-4 text-[14px] text-bad text-center">{error}</p>}
      </section>

      {mode === 'off' && (
      <Card className="mb-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-teal/15 text-teal flex items-center justify-center">
            <Smartphone size={24} />
          </div>
          <div className="flex-1">
            <p className="font-medium">用手機內建辨識</p>
            <p className="text-[13px] text-dim">iPhone 捷徑（Shazam）或 Android 分享，免費不限次數</p>
          </div>
          <Btn variant="soft" onClick={() => setGuide(true)}>
            看教學
          </Btn>
        </div>
      </Card>
      )}

      {mode === 'off' && (
        <Card className="mb-4">
          <p className="text-[14px] text-ink/90 leading-relaxed">{status?.message ?? '正在確認辨識服務…'}</p>
          <Note>為了維持零成本，音樂辨識預設關閉。你仍然可以搜尋歌名、匯入 LRC 檔，或先試試示範歌曲。</Note>
          <Btn variant="primary" className="w-full mt-3" onClick={goSearch}>
            <Search size={18} />
            手動搜尋歌曲
          </Btn>
        </Card>
      )}

      <Card>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-teal/15 text-teal flex items-center justify-center">
            <Music2 size={24} />
          </div>
          <div className="flex-1">
            <p className="font-medium">先看看效果</p>
            <p className="text-[13px] text-dim">用原創示範歌曲體驗雙語動態歌詞</p>
          </div>
          <Btn variant="soft" onClick={() => onOpen(demo())}>
            開啟
          </Btn>
        </div>
      </Card>

      {available && status?.remaining && <p className="mt-4 text-center text-[12px] text-faint">今日剩餘免費辨識 {status.remaining.today} 次</p>}

      {setup && (
        <Sheet title="設定 Shazam 辨識（只要一次）" onClose={() => setSetup(false)}>
          <div className="text-[14px] leading-relaxed">
            <ShortcutSteps toast={toast} />
          </div>
          <Btn variant="primary" className="w-full mt-4" onClick={runShortcut}>
            我設定好了，開始辨識
          </Btn>
          <Btn variant="ghost" className="w-full mt-1" onClick={() => setSetup(false)}>
            稍後再說
          </Btn>
        </Sheet>
      )}

      {guide && (
        <Sheet title="用手機內建辨識帶入歌曲" onClose={() => setGuide(false)}>
          <Guide toast={toast} />
          <Btn variant="soft" className="w-full mt-4" onClick={() => setGuide(false)}>
            完成
          </Btn>
        </Sheet>
      )}

      {phase === 'notice' && (
        <Sheet title="開始聽歌前" onClose={() => setPhase('idle')}>
          <div className="space-y-3 text-[14px] leading-relaxed">
            <p>按下後會錄下 {seconds} 秒周圍的聲音，傳到本 App 的伺服器，再轉交音樂辨識服務 AudD 比對歌曲。</p>
            <ul className="list-disc pl-5 text-dim text-[13px] space-y-1">
              <li>錄音只用來辨識，本 App 不保存音訊。</li>
              <li>AudD 如何處理音訊，依其隱私權政策（audd.io）。</li>
              <li>錄完會立刻關閉麥克風。</li>
            </ul>
            <div className="flex gap-2 pt-1">
              <Btn variant="soft" className="flex-1" onClick={() => setPhase('idle')}>
                取消
              </Btn>
              <Btn
                variant="primary"
                className="flex-1"
                onClick={() => {
                  localStorage.setItem(PRIVACY_KEY, '1')
                  setPhase('idle')
                  void start()
                }}
              >
                我了解，開始
              </Btn>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  )
}

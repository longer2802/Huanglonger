// 一句話記帳：語音或文字輸入
import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, Info, Keyboard, Mic, Sparkles, Square } from 'lucide-react'
import { platformNote, useSpeech } from '../lib/speech'
import { Button } from '../ui/kit'

const EXAMPLES = [
  '今天現金營收9850，LINE Pay 3000，雞蛋廠商1800，肉品廠商2200，蔬菜1200，買清潔用品350，停車費80，設備維修250，另外報廢蛋餅皮150',
  '營收一萬八，雞蛋一千八、豬肉兩千二月結，瓦斯九百',
  '昨天外送平台兩千六，包材三千五還沒付，清潔用品兩筆各五百',
]

export function Capture({
  mode,
  initialText = '',
  onParsed,
  onClose,
}: {
  mode: 'voice' | 'text'
  initialText?: string
  onParsed: (text: string, source: 'voice' | 'text') => void
  onClose: () => void
}) {
  const [text, setText] = useState(initialText)
  const [interim, setInterim] = useState('')
  const [usedVoice, setUsedVoice] = useState(false)
  const sp = useSpeech((final, inter) => {
    setText(final)
    setInterim(inter)
  })
  const started = useRef(false)
  const note = platformNote()

  useEffect(() => {
    if (mode === 'voice' && sp.supported && !started.current) {
      started.current = true
      setUsedVoice(true)
      sp.start(initialText ? initialText + '，' : '')
    }
  }, [mode, sp, initialText])

  const full = (text + interim).trim()

  return (
    <div className="fade-in fixed inset-0 z-40 flex flex-col bg-bg">
      <header className="pt-safe border-b border-line bg-surface px-2 pb-2">
        <div className="mx-auto flex max-w-[520px] items-center gap-1">
          <button onClick={onClose} className="flex h-10 items-center gap-0.5 rounded-lg px-2 text-brand" aria-label="返回">
            <ChevronLeft size={22} /> 返回
          </button>
          <h1 className="flex-1 text-center text-[17px] font-semibold">一句話記帳</h1>
          <span className="w-16" />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[520px] flex-1 overflow-y-auto px-4 py-4">
        <p className="text-sm text-ink-2">一次講完今天的營收、各家廠商貨款、雜支和損耗，系統會自動拆成多筆並分類。</p>

        {sp.supported ? (
          <div className="mt-4 flex flex-col items-center rounded-[var(--radius-card)] border border-line bg-surface px-4 py-5">
            <button
              onClick={() => {
                if (sp.listening) sp.stop()
                else {
                  setUsedVoice(true)
                  sp.start(text ? text + '，' : '')
                }
              }}
              className={`flex h-20 w-20 items-center justify-center rounded-full ${sp.listening ? 'bg-neg text-white' : 'bg-brand text-white'}`}
              aria-label={sp.listening ? '停止錄音' : '開始語音輸入'}
            >
              {sp.listening ? <Square size={28} fill="currentColor" /> : <Mic size={32} />}
            </button>
            <p className="mt-3 flex items-center gap-2 text-[15px] font-medium">
              {sp.listening && <span className="rec-dot inline-block h-2.5 w-2.5 rounded-full bg-neg" aria-hidden />}
              {sp.listening ? '正在聆聽…說完請按停止' : text ? '可以繼續補充，或直接整理成帳目' : '按一下開始說話'}
            </p>
            {sp.error && <p className="mt-2 text-center text-sm text-neg">{sp.error}</p>}
          </div>
        ) : (
          <div className="mt-4 flex gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm text-ink-2">
            <Keyboard size={20} className="mt-0.5 shrink-0 text-brand" aria-hidden />
            <p>這個瀏覽器不支援網頁語音辨識。請點下方輸入框，使用手機鍵盤上的麥克風口述，或直接打字、貼上。</p>
          </div>
        )}
        {note && (
          <p className="mt-2 flex gap-1.5 px-1 text-xs text-muted">
            <Info size={14} className="mt-px shrink-0" aria-hidden />
            {note}
          </p>
        )}

        <label className="mt-4 block">
          <span className="mb-1 block text-[13px] font-medium text-ink-2">口述內容（可直接修改或貼上）</span>
          <textarea
            value={text + (interim ? interim : '')}
            onChange={(e) => {
              setText(e.target.value)
              setInterim('')
            }}
            rows={6}
            placeholder="例如：今天現金營收九千八，LINE Pay 三千，雞蛋廠商一千八，肉品兩千二月結，清潔用品三百五"
            className="w-full rounded-[var(--radius-ctl)] border border-line bg-surface p-3 leading-relaxed text-ink outline-none focus:border-brand"
            aria-label="口述內容"
          />
        </label>

        {!full && (
          <div className="mt-3">
            <p className="mb-1.5 px-1 text-xs font-semibold text-muted">試試範例</p>
            <div className="space-y-2">
              {EXAMPLES.map((ex) => (
                <button key={ex} onClick={() => setText(ex)} className="w-full rounded-[var(--radius-ctl)] border border-line bg-surface p-3 text-left text-sm text-ink-2 active:bg-sunken">
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}
      </main>

      <footer className="pb-safe border-t border-line bg-surface px-4 pt-3">
        <div className="mx-auto max-w-[520px]">
          <Button
            size="lg"
            className="w-full"
            icon={Sparkles}
            disabled={!full || sp.listening}
            onClick={() => onParsed(full, usedVoice ? 'voice' : 'text')}
          >
            整理成帳目
          </Button>
        </div>
      </footer>
    </div>
  )
}

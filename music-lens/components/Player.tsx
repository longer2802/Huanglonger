'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Heart, Languages, Loader2, Pause, Play, RefreshCw, Timer } from 'lucide-react'
import { type Song, upsertSong } from '@/lib/db'
import { detectLang, LANG_LABEL } from '@/lib/lang'
import { findLineIndex, findWordIndex, formatTime, parseClock } from '@/lib/lrc'
import { norm } from '@/lib/match'
import { MODELS, modelsFor } from '@/lib/models'
import type { Current } from '@/lib/open'
import { recordClip, sendForRecognition } from '@/lib/recorder'
import { coverUrl, mbSearchRecording } from '@/lib/services'
import { type ClockState, clockFromRecognition, newClock, pause, play, positionAt, seek } from '@/lib/sync'
import { LOCAL_INFLIGHT_KEY, MODE_KEY, onWorker, toTraditional, translateLines, translateMode, translateViaServer } from '@/lib/translator'
import { Btn, Note, Sheet } from './ui'

const CONSENT_KEY = 'music-lens:model-consent'
const DISPLAY_KEY = 'music-lens:display' // 'zh'（中文為主，預設）或 'orig'
const AUTO_KEY = 'music-lens:auto-translate' // '0' 表示關閉自動翻譯
const keepLyrics = (license: Current['license']) => license === 'demo' || license === 'imported'

export default function Player({ current, onClose, canRecognize, toast }: { current: Current; onClose: () => void; canRecognize: boolean; toast: (m: string) => void }) {
  const { lines, synced } = current
  const [song, setSong] = useState<Song>(current.song)
  const [clock, setClock] = useState<ClockState>(() => current.startClock ?? newClock(0, false, performance.now()))
  const [now, setNow] = useState(() => performance.now())
  const [trans, setTrans] = useState<string[] | null>(() => (lines.some((l) => l.translation) ? lines.map((l) => l.translation ?? '') : null))
  const [display, setDisplay] = useState<string[] | null>(null)
  const [tState, setTState] = useState<'idle' | 'consent' | 'loading' | 'running' | 'error'>('idle')
  const [tError, setTError] = useState('')
  const [dl, setDl] = useState<{ loaded: number; total: number } | null>(null)
  const [device, setDevice] = useState('')
  const [resync, setResync] = useState(false)
  const [listening, setListening] = useState<number | null>(null)
  const [manual, setManual] = useState('')
  const lastTouch = useRef(0)
  const [zhFirst, setZhFirst] = useState(true)
  const [away, setAway] = useState(false)
  const autoDone = useRef(false)
  const lineRefs = useRef<(HTMLElement | null)[]>([])
  const scroller = useRef<HTMLDivElement>(null)

  const lang = useMemo(() => detectLang(lines.map((l) => l.text)), [lines])
  const lastTime = synced && lines.length ? lines[lines.length - 1].time : 0
  const duration = song.durationSec && song.durationSec > 0 ? song.durationSec : lastTime + 10
  const offset = song.offsetSec || 0

  // 本機時鐘：只在播放中更新畫面（約每 80ms），不呼叫任何 API
  useEffect(() => {
    if (!clock.playing) return
    let raf = 0
    let last = 0
    const loop = (t: number) => {
      if (t - last > 80) {
        last = t
        setNow(t)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [clock.playing])

  const pos = positionAt(clock, now, duration)
  useEffect(() => {
    if (clock.playing && pos >= duration) setClock((c) => pause(c, performance.now()))
  }, [pos, duration, clock.playing])

  const lyricPos = pos - offset
  const idx = synced ? findLineIndex(lines, lyricPos) : -1

  useEffect(() => {
    if (idx < 0 || Date.now() - lastTouch.current < 3000) return
    setAway(false)
    lineRefs.current[idx]?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [idx])

  // 從 MusicBrainz 補上專輯封面（每秒最多 1 次請求；失敗就不顯示封面）
  useEffect(() => {
    if (song.releaseMbid || song.source === 'demo' || song.source === 'import' || !navigator.onLine) return
    const ac = new AbortController()
    mbSearchRecording(song.title, song.artist, ac.signal)
      .then((recs) => {
        const r = recs.find((x) => norm(x.title) === norm(song.title)) ?? recs[0]
        const rel = r?.releases?.[0]?.id
        if (r && rel) setSong((s) => ({ ...s, mbid: r.id, releaseMbid: rel }))
      })
      .catch(() => {})
    return () => ac.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const persist = useCallback(
    async (next: Song, withTrans = trans) => {
      setSong(next)
      if (!next.favorite) return
      const keep = keepLyrics(current.license)
      await upsertSong({
        ...next,
        lyrics: keep ? lines.map((l, i) => ({ ...l, text: display?.[i] ?? l.text, translation: withTrans?.[i] || l.translation })) : undefined,
        lyricsLicense: current.license,
        hasWordTiming: current.hasWordTiming,
      })
    },
    [current.license, current.hasWordTiming, lines, trans, display],
  )

  const toggleFav = async () => {
    const next = { ...song, favorite: !song.favorite }
    setSong(next)
    const keep = keepLyrics(current.license)
    await upsertSong({
      ...next,
      lyrics: keep ? lines.map((l, i) => ({ ...l, text: display?.[i] ?? l.text, translation: trans?.[i] || l.translation })) : undefined,
      lyricsLicense: current.license,
      hasWordTiming: current.hasWordTiming,
    })
    toast(next.favorite ? (keep ? '已收藏（含歌詞，可離線查看）' : '已收藏（只保存歌曲資訊，歌詞需連網取得）') : '已取消收藏')
  }

  const setOffset = (v: number) => {
    const o = Math.round(v * 10) / 10
    void persist({ ...song, offsetSec: o })
  }

  const togglePlay = () => setClock((c) => (c.playing ? pause(c, performance.now()) : play(c, performance.now())))
  const seekTo = (p: number, autoplay = clock.playing) => {
    const t = performance.now()
    setNow(t)
    setClock((c) => {
      const s = seek(c, Math.max(0, Math.min(p, duration)), t)
      return autoplay ? play(s, t) : s
    })
  }
  const tapLine = (i: number) => {
    if (!synced) return
    seekTo(lines[i].time + offset, true)
  }

  // 翻譯
  const models = modelsFor(lang)
  const sizeMB = models.reduce((a, m) => a + (MODELS[m]?.sizeMB ?? 0), 0)
  const startTranslate = useCallback(() => {
    setTState('loading')
    setTError('')
    const local = translateMode() === 'local'
    const finish = (out: string[]) => {
      setTState('idle')
      setDl(null)
      if (song.favorite && keepLyrics(current.license)) void persist(song, out)
    }
    if (!local) {
      // 預設：伺服器翻譯（手機不用下載模型、不吃記憶體）
      setTState('running')
      translateViaServer(lang, lines.map((l) => l.text), (partial) => setTrans(lines.map((_, i) => partial[i] ?? '')))
        .promise.then(finish)
        .catch(() => {
          setTState('error')
          setTError('翻譯服務暫時無法使用，請稍後再按「重新翻譯」。')
        })
      return
    }
    localStorage.setItem(CONSENT_KEY, '1')
    localStorage.setItem(LOCAL_INFLIGHT_KEY, '1') // 若翻譯途中網頁當掉，下次開啟會自動改回伺服器翻譯
    const files = new Map<string, { loaded: number; total: number }>()
    const off = onWorker((m) => {
      if (m.type === 'progress' && m.file) {
        files.set(m.model + m.file, { loaded: m.loaded ?? 0, total: m.total ?? 0 })
        let loaded = 0
        let total = 0
        files.forEach((f) => {
          loaded += f.loaded
          total += f.total
        })
        setDl({ loaded, total })
      } else if (m.type === 'loaded') {
        setDevice(m.device)
        setTState('running')
      }
    })
    const job = translateLines(models, lines.map((l) => l.text), (partial) => {
      setTrans(lines.map((_, i) => partial[i] ?? ''))
    })
    job.promise
      .then(finish)
      .catch((e: Error) => {
        setTState('error')
        setTError(e.message.includes('memory') ? '手機記憶體不足，無法載入翻譯模型。' : '翻譯模型載入失敗，請確認網路後再試。')
      })
      .finally(() => {
        localStorage.removeItem(LOCAL_INFLIGHT_KEY)
        off()
      })
  }, [models, lines, song, current.license, persist, lang])

  // 預設：開啟歌曲就自動翻成中文（第一次會先詢問是否下載模型）
  useEffect(() => {
    setZhFirst(localStorage.getItem(DISPLAY_KEY) !== 'orig')
    if (autoDone.current) return
    autoDone.current = true
    const needs = (lang === 'en' || lang === 'ja' || lang === 'ko') && !lines.filter((l) => l.text).every((l) => l.translation)
    if (localStorage.getItem(LOCAL_INFLIGHT_KEY)) {
      // 上次在手機上翻譯時網頁當掉 → 改回伺服器翻譯
      localStorage.removeItem(LOCAL_INFLIGHT_KEY)
      localStorage.setItem(MODE_KEY, 'server')
      toast('上次在手機上翻譯時記憶體不足，已改用伺服器翻譯')
    }
    if (!needs || localStorage.getItem(AUTO_KEY) === '0') return
    if (translateMode() === 'server' || localStorage.getItem(CONSENT_KEY)) startTranslate()
    else setTState('consent')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const toggleZh = () => {
    const next = !zhFirst
    setZhFirst(next)
    localStorage.setItem(DISPLAY_KEY, next ? 'zh' : 'orig')
  }
  const backToNow = () => {
    lastTouch.current = 0
    setAway(false)
    if (idx >= 0) lineRefs.current[idx]?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  const onTranslate = () => {
    if (translateMode() === 'server' || localStorage.getItem(CONSENT_KEY)) startTranslate()
    else setTState('consent')
  }
  const toTw = async () => {
    const out = await toTraditional(lines.map((l) => l.text))
    setDisplay(out)
  }

  // 重新同步
  const relisten = async () => {
    try {
      setListening(8)
      const { blob, captureStart } = await recordClip(8, (l) => setListening(l))
      setListening(0)
      const r = await sendForRecognition(blob)
      setListening(null)
      const res = r.result
      if (!res) return toast(r.message ?? '沒有辨識到歌曲')
      if (norm(res.title) !== norm(song.title)) return toast(`辨識到的是「${res.title}」，和目前歌曲不同`)
      if (res.timecodeSec == null) return toast('辨識服務沒有提供播放位置，請手動點選歌詞同步')
      setClock(clockFromRecognition(res.timecodeSec, captureStart, performance.now()))
      setResync(false)
      toast('已重新同步')
    } catch (e) {
      setListening(null)
      toast((e as Error).name === 'NotAllowedError' ? '沒有麥克風權限' : '重新同步失敗')
    }
  }
  const applyManual = () => {
    const s = parseClock(manual)
    if (!Number.isFinite(s)) return toast('請輸入像 1:23 這樣的時間')
    seekTo(s, true)
    setResync(false)
  }

  const word = current.hasWordTiming && idx >= 0 ? findWordIndex(lines[idx].words, lyricPos) : -1
  const showTrans = (i: number) => trans?.[i] || lines[i].translation

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-bg" role="dialog" aria-label="歌詞播放器">
      <header className="safe-top px-3 pb-2 flex items-center gap-2 border-b border-line">
        <button type="button" aria-label="關閉歌詞" onClick={onClose} className="p-2 -ml-1 text-dim">
          <ChevronDown size={26} />
        </button>
        {song.releaseMbid && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={coverUrl(song.releaseMbid)} alt="" className="w-10 h-10 rounded-md object-cover bg-panel2" onError={(e) => (e.currentTarget.style.display = 'none')} />
        )}
        <div className="flex-1 min-w-0">
          <h1 className="font-semibold truncate">{song.title}</h1>
          <p className="text-[13px] text-dim truncate">{song.artist}</p>
        </div>
        {(trans || lines.some((l) => l.translation)) && (
          <button type="button" onClick={toggleZh} aria-pressed={zhFirst} aria-label={zhFirst ? '目前中文為主，改成原文為主' : '目前原文為主，改成中文為主'} className="px-2.5 min-h-9 rounded-full bg-panel2 text-[13px] text-dim">
            {zhFirst ? '中文為主' : '原文為主'}
          </button>
        )}
        <button type="button" aria-label={song.favorite ? '取消收藏' : '加入收藏'} aria-pressed={song.favorite} onClick={toggleFav} className="p-2 text-teal">
          <Heart size={24} fill={song.favorite ? 'currentColor' : 'none'} />
        </button>
      </header>

      <div
        ref={scroller}
        className="flex-1 overflow-y-auto no-scrollbar px-5"
        onTouchStart={() => {
          lastTouch.current = Date.now()
          if (synced && clock.playing) setAway(true)
        }}
        onWheel={() => {
          lastTouch.current = Date.now()
          if (synced && clock.playing) setAway(true)
        }}
        aria-label="歌詞"
      >
        {current.message && <p className="mt-16 text-center text-dim">{current.message}</p>}
        {!synced && lines.length > 0 && <p className="mt-4 text-[13px] text-warn text-center">這份歌詞沒有時間軸，只能一般顯示，無法自動同步。</p>}
        <ol className={synced ? 'py-[38vh]' : 'py-6'}>
          {lines.map((l, i) => {
            const active = i === idx
            const passed = synced && i < idx
            const text = display?.[i] ?? l.text
            return (
              <li
                key={l.id}
                ref={(el) => {
                  lineRefs.current[i] = el
                }}
                onClick={() => tapLine(i)}
                data-active={active || undefined}
                className={`py-2.5 transition-all duration-300 ${synced ? 'cursor-pointer' : ''} ${active ? 'opacity-100 border-l-4 border-teal pl-3 -ml-4' : passed ? 'opacity-40' : synced ? 'opacity-55' : 'opacity-90'}`}
              >
                {zhFirst && showTrans(i) ? (
                  <>
                    <p className={`leading-snug ${active ? 'text-[24px] font-bold text-ink' : 'text-[19px] font-semibold text-ink/90'}`}>{showTrans(i)}</p>
                    {text && <p className={`mt-1 leading-snug ${active ? 'text-[15px] text-teal' : 'text-[14px] text-dim'}`}>{text}</p>}
                  </>
                ) : (
                  <>
                    {text ? (
                      <p className={`leading-snug ${active ? 'text-[24px] font-bold text-ink' : 'text-[19px] font-semibold text-ink/90'}`}>
                        {active && word >= 0 && l.words
                          ? l.words.map((w, wi) => (
                              <span key={wi} className={wi <= word ? 'text-teal' : ''}>
                                {w.text}
                              </span>
                            ))
                          : text}
                      </p>
                    ) : (
                      <p className="text-faint text-[19px]">♪</p>
                    )}
                    {showTrans(i) && <p className={`mt-1 leading-snug ${active ? 'text-[17px] text-teal' : 'text-[15px] text-dim'}`}>{showTrans(i)}</p>}
                  </>
                )}
              </li>
            )
          })}
        </ol>
        {current.sourceLabel && (
          <p className="pb-6 text-center text-[12px] text-faint">
            歌詞來源：{current.sourceLabel}
            {current.license === 'lrclib' && '・著作權屬原權利人，本 App 不保存'}
            {trans && '・翻譯：OPUS-MT 機器翻譯，僅供參考'}
          </p>
        )}
      </div>

      {away && synced && idx >= 0 && (
        <div className="relative">
          <button type="button" onClick={backToNow} className="absolute -top-14 left-1/2 -translate-x-1/2 rounded-full bg-teal text-bg px-4 min-h-10 text-[14px] font-semibold shadow-lg">
            回到目前這句
          </button>
        </div>
      )}
      <footer className="border-t border-line bg-panel px-4 pt-3 safe-bottom">
        {tState === 'loading' && (
          <p className="text-[13px] text-dim mb-2 flex items-center gap-2" role="status">
            <Loader2 size={14} className="animate-spin" />
            {dl && dl.total ? `下載翻譯模型 ${Math.round((dl.loaded / dl.total) * 100)}%（${(dl.loaded / 1e6).toFixed(0)}／${(dl.total / 1e6).toFixed(0)} MB）` : '載入翻譯模型中…'}
          </p>
        )}
        {tState === 'running' && (
          <p className="text-[13px] text-dim mb-2 flex items-center gap-2" role="status">
            <Loader2 size={14} className="animate-spin" />
            翻譯成中文中…（第一次約需 10～30 秒）
          </p>
        )}
        {tState === 'error' && <p className="text-[13px] text-bad mb-2">{tError}</p>}

        {synced && (
          <>
            <div className="flex items-center gap-3 text-[12px] text-dim tabular-nums">
              <span className="w-10">{formatTime(pos)}</span>
              <input
                type="range"
                aria-label="播放位置"
                min={0}
                max={Math.max(1, Math.ceil(duration))}
                step={0.1}
                value={Math.min(pos, duration)}
                onChange={(e) => seekTo(Number(e.target.value))}
                className="flex-1"
              />
              <span className="w-10 text-right">{formatTime(duration)}</span>
            </div>
            <div className="flex items-center justify-between mt-2" aria-label="時間校正">
              <button type="button" onClick={() => setOffset(offset - 1)} className="min-w-11 min-h-11 text-[14px] text-dim" aria-label="歌詞提前 1 秒">
                −1s
              </button>
              <button type="button" onClick={() => setOffset(offset - 0.5)} className="min-w-11 min-h-11 text-[14px] text-dim" aria-label="歌詞提前 0.5 秒">
                −0.5
              </button>
              <button type="button" onClick={togglePlay} aria-label={clock.playing ? '暫停' : '播放'} className="w-14 h-14 rounded-full bg-teal text-bg flex items-center justify-center">
                {clock.playing ? <Pause size={26} fill="currentColor" /> : <Play size={26} fill="currentColor" className="ml-1" />}
              </button>
              <button type="button" onClick={() => setOffset(offset + 0.5)} className="min-w-11 min-h-11 text-[14px] text-dim" aria-label="歌詞延後 0.5 秒">
                +0.5
              </button>
              <button type="button" onClick={() => setOffset(offset + 1)} className="min-w-11 min-h-11 text-[14px] text-dim" aria-label="歌詞延後 1 秒">
                +1s
              </button>
            </div>
            <p className="text-center text-[12px] text-faint" aria-live="polite">
              {offset === 0 ? '時間校正 0 秒' : `時間校正 ${offset > 0 ? '+' : ''}${offset.toFixed(1)} 秒（${offset > 0 ? '歌詞延後' : '歌詞提前'}，已記住）`}
              {!clock.playing && pos === 0 && '・歌曲開始時按播放，或點你聽到的那一句'}
            </p>
          </>
        )}
        <div className="flex gap-2 py-2">
          {lines.length > 0 && (lang === 'en' || lang === 'ja' || lang === 'ko') && !lines.filter((l) => l.text).every((l) => l.translation) && (
            <Btn variant="soft" className="flex-1" onClick={onTranslate} disabled={tState === 'loading' || tState === 'running'}>
              <Languages size={18} />
              {trans ? '重新翻譯' : `翻譯${LANG_LABEL[lang]}`}
            </Btn>
          )}
          {lines.length > 0 && lang === 'zh' && !display && (
            <Btn variant="soft" className="flex-1" onClick={toTw}>
              <Languages size={18} />
              轉成繁體字
            </Btn>
          )}
          {synced && (
            <Btn variant="soft" className="flex-1" onClick={() => setResync(true)}>
              <RefreshCw size={18} />
              重新同步
            </Btn>
          )}
        </div>
        {lang === 'other' && lines.length > 0 && <Note>目前本機翻譯只支援英文、日文、韓文歌詞。</Note>}
      </footer>

      {tState === 'consent' && (
        <Sheet title="下載本機翻譯模型" onClose={() => setTState('idle')}>
          <div className="space-y-3 text-[14px] leading-relaxed text-ink/90">
            <p>
              翻譯在你的手機上執行，不會把歌詞傳給任何翻譯服務。第一次使用需要從 Hugging Face 下載模型，約 <b>{sizeMB} MB</b>，下載後會存在瀏覽器裡，下次不用再下載。
            </p>
            <ul className="list-disc pl-5 text-dim text-[13px] space-y-1">
              {models.map((m) => (
                <li key={m}>
                  {MODELS[m].note}（約 {MODELS[m].sizeMB} MB，{MODELS[m].license}）
                </li>
              ))}
            </ul>
            <Note tone="warn">建議連上 Wi-Fi 再下載。機器翻譯可能不準確，僅供理解參考。可以在「設定」刪除模型。</Note>
            <div className="flex gap-2 pt-1">
              <Btn variant="soft" className="flex-1" onClick={() => setTState('idle')}>
                取消
              </Btn>
              <Btn variant="primary" className="flex-1" onClick={startTranslate}>
                下載並翻譯
              </Btn>
            </div>
          </div>
        </Sheet>
      )}

      {resync && (
        <Sheet title="重新同步歌詞" onClose={() => setResync(false)}>
          <div className="space-y-4">
            <p className="text-[14px] text-ink/90">最快的方法：直接點一下你現在聽到的那一句歌詞。</p>
            {canRecognize && (
              <Btn variant="primary" className="w-full" onClick={relisten} disabled={listening !== null}>
                {listening !== null ? (listening > 0 ? `聆聽中… ${listening}` : '辨識中…') : '再聽一次，自動對準位置'}
              </Btn>
            )}
            <div>
              <label htmlFor="manual-time" className="text-[13px] text-dim flex items-center gap-1">
                <Timer size={14} /> 或輸入歌曲目前播放到的時間
              </label>
              <div className="flex gap-2 mt-1">
                <input
                  id="manual-time"
                  inputMode="decimal"
                  placeholder="例如 1:23"
                  value={manual}
                  onChange={(e) => setManual(e.target.value)}
                  className="flex-1 min-h-11 rounded-xl bg-panel2 border border-line px-3 text-ink"
                />
                <Btn variant="soft" onClick={applyManual}>
                  對準
                </Btn>
              </div>
            </div>
            <Btn variant="ghost" className="w-full" onClick={() => setOffset(0)}>
              時間校正歸零
            </Btn>
          </div>
        </Sheet>
      )}
    </div>
  )
}

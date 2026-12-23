'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AudioLines, ChevronDown, Heart, Languages, Loader2, Mic, Music2, Pause, Play, RefreshCw, Timer, X } from 'lucide-react'
import { type Song, upsertSong } from '@/lib/db'
import { detectLang, LANG_LABEL } from '@/lib/lang'
import { findLineIndex, findWordIndex, formatTime, parseClock } from '@/lib/lrc'
import { norm } from '@/lib/match'
import { MODELS, modelsFor } from '@/lib/models'
import type { Current } from '@/lib/open'
import { recordClip, sendForRecognition } from '@/lib/recorder'
import { coverUrl, mbSearchRecording } from '@/lib/services'
import { isIOS, SETUP_KEY, shortcutRunUrl } from '@/lib/shortcut'
import { type ClockState, clockFromRecognition, newClock, pause, play, positionAt, seek } from '@/lib/sync'
import { applyCache, needsTranslation, nextBatch } from '@/lib/ktv'
import { detectSections, nextSection, whereAmI, type Section } from '@/lib/structure'
import { dropTrans, loadTrans, saveTrans, transKey } from '@/lib/transCache'
import { LOCAL_INFLIGHT_KEY, MODE_KEY, onWorker, translateBatchServer, translateLines, translateMode } from '@/lib/translator'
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
  // 每句的中文：undefined = 還沒翻、'' = 翻不好不顯示；一行對一行，不影響時間軸
  const [trans, setTrans] = useState<(string | undefined)[]>(() => lines.map((l) => l.translation || undefined))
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
  const [canRejoin, setCanRejoin] = useState(false)
  const [info, setInfo] = useState(current.syncInfo)
  useEffect(() => setCanRejoin(isIOS()), [])
  // 對準成功的卡片 3 秒後自動收起；有問題的卡片（黃色）保留，讓使用者看得到原因
  useEffect(() => {
    if (info?.kind !== 'matched') return
    const t = setTimeout(() => setInfo(undefined), 3000)
    return () => clearTimeout(t)
  }, [info])
  const lineRefs = useRef<(HTMLElement | null)[]>([])
  const scroller = useRef<HTMLDivElement>(null)
  const idxRef = useRef(-1)
  const runRef = useRef(0)
  const firstScroll = useRef(true)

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

  idxRef.current = idx

  // 讓目前這句停在畫面中間偏上（約 38% 高度）
  const scrollToLine = useCallback((i: number, smooth: boolean) => {
    const sc = scroller.current
    const el = i >= 0 ? lineRefs.current[i] : null
    if (!sc) return
    // 以整個畫面高度計算（上方有說明卡片時也不會被往下推）
    const scTop = sc.getBoundingClientRect().top
    const top = el ? el.offsetTop + el.offsetHeight / 2 - (window.innerHeight * 0.38 - scTop) : 0
    sc.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' })
  }, [])

  useEffect(() => {
    if (!synced) return
    if (firstScroll.current) {
      firstScroll.current = false
      scrollToLine(idx, false) // 一打開就直接跳到正在唱的那句，不等翻譯
      return
    }
    if (Date.now() - lastTouch.current < 3000) return
    setAway(false)
    scrollToLine(idx, true)
  }, [idx, synced, scrollToLine])

  // 翻譯陸續出現會改變行高：沒在看別處時，讓目前這句維持在原位置
  const transCount = trans.filter((t) => t !== undefined).length
  useEffect(() => {
    if (!synced || idx < 0 || away || Date.now() - lastTouch.current < 3000) return
    scrollToLine(idx, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transCount, zhFirst])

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
    async (next: Song, withTrans: (string | undefined)[] = trans) => {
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
  const tKey = transKey(song.title, song.artist, lang)
  const canTranslate = lang === 'en' || lang === 'ja' || lang === 'ko'

  // 背景翻譯：從目前唱到的那句開始，每批翻好就更新畫面並存在手機；不會擋住同步
  const startTranslate = useCallback(
    async (fresh = false) => {
      const run = ++runRef.current
      const texts = lines.map((l) => l.text)
      let cur: (string | undefined)[] = lines.map((l) => l.translation || undefined)
      if (fresh) await dropTrans(tKey)
      else cur = applyCache(texts, cur, await loadTrans(tKey))
      if (run !== runRef.current) return
      setTrans(cur.slice())
      setTError('')
      const local = translateMode() === 'local'
      let off = () => {}
      let modelReady = !local
      if (local) {
        localStorage.setItem(CONSENT_KEY, '1')
        localStorage.setItem(LOCAL_INFLIGHT_KEY, '1') // 若翻譯途中網頁當掉，下次開啟會自動改回伺服器翻譯
        const files = new Map<string, { loaded: number; total: number }>()
        off = onWorker((m) => {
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
            modelReady = true
            setDevice(m.device)
            setTState('running')
          }
        })
      }
      let size = 6 // 第一批小一點，讓目前這句的中文最快出現
      try {
        while (run === runRef.current) {
          const batch = nextBatch(texts, cur, idxRef.current, size)
          if (!batch.length) break
          setTState(modelReady ? 'running' : 'loading')
          const src = batch.map((i) => texts[i])
          const out = local ? await translateLines(models, src, () => {}).promise : await translateBatchServer(lang, src)
          if (run !== runRef.current) return
          const add: Record<string, string> = {}
          batch.forEach((li, k) => {
            add[texts[li]] = out[k] ?? ''
          })
          // 一行對一行填回；重複的句子（例如副歌）直接共用同一個翻譯
          texts.forEach((t, i) => {
            if (cur[i] === undefined && Object.prototype.hasOwnProperty.call(add, t)) cur[i] = add[t]
          })
          setTrans(cur.slice())
          void saveTrans(tKey, add)
          size = 16
        }
        if (run !== runRef.current) return
        setTState('idle')
        setDl(null)
        if (song.favorite && keepLyrics(current.license)) void persist(song, cur)
      } catch (e) {
        if (run !== runRef.current) return
        setTState('error')
        setTError(local ? ((e as Error).message.includes('memory') ? '手機記憶體不足，無法載入翻譯模型。' : '翻譯模型載入失敗，請確認網路後再試。') : '翻譯服務暫時無法使用，請稍後再按「繼續翻譯」。')
      } finally {
        if (local) {
          localStorage.removeItem(LOCAL_INFLIGHT_KEY)
          off()
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [models, lines, song, current.license, persist, lang, tKey],
  )
  useEffect(() => () => void runRef.current++, [])

  // 預設：開啟歌曲就自動翻成中文（第一次會先詢問是否下載模型）
  useEffect(() => {
    setZhFirst(localStorage.getItem(DISPLAY_KEY) !== 'orig')
    if (autoDone.current) return
    autoDone.current = true
    const needs = canTranslate && lines.some((l) => needsTranslation(l.text) && !l.translation)
    if (localStorage.getItem(LOCAL_INFLIGHT_KEY)) {
      // 上次在手機上翻譯時網頁當掉 → 改回伺服器翻譯
      localStorage.removeItem(LOCAL_INFLIGHT_KEY)
      localStorage.setItem(MODE_KEY, 'server')
      toast('上次在手機上翻譯時記憶體不足，已改用伺服器翻譯')
    }
    if (!needs) return
    if (localStorage.getItem(AUTO_KEY) !== '0' && (translateMode() === 'server' || localStorage.getItem(CONSENT_KEY))) void startTranslate()
    else {
      // 不自動翻譯時，仍直接顯示之前翻好、存在手機裡的中文
      void loadTrans(tKey).then((m) => setTrans((t) => applyCache(lines.map((l) => l.text), t, m)))
      if (localStorage.getItem(AUTO_KEY) !== '0') setTState('consent')
    }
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
    scrollToLine(idx, true)
  }

  const missing = canTranslate && lines.some((l, i) => needsTranslation(l.text) && trans[i] === undefined)
  const hasTrans = trans.some((t) => t)
  const onTranslate = (fresh: boolean) => {
    if (translateMode() === 'server' || localStorage.getItem(CONSENT_KEY)) void startTranslate(fresh)
    else setTState('consent')
  }
  // 中文歌詞一律顯示繁體（台灣用字），在手機上直接轉換，不經過伺服器
  useEffect(() => {
    if (lang !== 'zh' || !lines.length) return
    let alive = true
    import('opencc-js/cn2t')
      .then((OpenCC) => {
        const conv = OpenCC.Converter({ from: 'cn', to: 'tw' })
        const out = lines.map((l) => conv(l.text))
        if (alive && out.some((t, i) => t !== lines[i].text)) setDisplay(out)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [lang, lines])

  // 主歌／副歌：看哪幾句重複出現自動判斷
  const sections = useMemo<Section[]>(() => (synced ? detectSections(lines) : []), [lines, synced])
  const here = idx >= 0 ? whereAmI(sections, idx) : null
  const jump = (kind: Section['kind']) => {
    const r = nextSection(sections, kind, idx, lyricPos)
    if (r) tapLine(r.section.start)
  }
  const hasVerse = sections.some((x) => x.kind === 'verse')
  const hasChorus = sections.some((x) => x.kind === 'chorus')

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
  // 重新跟曲：再叫一次 Shazam 捷徑，回來時用新的歌詞片段重新對準（翻譯已存在手機，會直接顯示）
  const rejoin = () => {
    if (!localStorage.getItem(SETUP_KEY)) return toast('請先到「聽歌」分頁設定 Shazam 捷徑（只要一次）')
    const url = shortcutRunUrl(window.location.origin, undefined, '&resync=1')
    ;(window as Window & { __lastShortcutUrl?: string }).__lastShortcutUrl = url // 供自動化測試檢查
    window.location.href = url
  }
  const applyManual = () => {
    const s = parseClock(manual)
    if (!Number.isFinite(s)) return toast('請輸入像 1:23 這樣的時間')
    seekTo(s, true)
    setResync(false)
  }

  const word = current.hasWordTiming && idx >= 0 ? findWordIndex(lines[idx].words, lyricPos) : -1
  const showTrans = (i: number) => trans[i] || lines[i].translation || ''
  const busy = tState === 'loading' || tState === 'running'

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
        {hasTrans && (
          <button type="button" onClick={toggleZh} aria-pressed={zhFirst} aria-label={zhFirst ? '目前中文為主，改成原文為主' : '目前原文為主，改成中文為主'} className="px-2.5 min-h-9 rounded-full bg-panel2 text-[13px] text-dim">
            {zhFirst ? '中文為主' : '原文為主'}
          </button>
        )}
        <button type="button" aria-label={song.favorite ? '取消收藏' : '加入收藏'} aria-pressed={song.favorite} onClick={toggleFav} className="p-2 text-teal">
          <Heart size={24} fill={song.favorite ? 'currentColor' : 'none'} />
        </button>
      </header>

      {info && (
        <div
          role="status"
          aria-label="Shazam 對準結果"
          className={`mx-3 mt-2 rounded-xl border px-3 py-2.5 text-[13px] leading-relaxed flex gap-2 ${info.kind === 'matched' ? 'border-teal/40 bg-teal/10' : 'border-warn/40 bg-warn/10'}`}
        >
          <div className="flex-1 min-w-0">
            <p className={`font-semibold text-[14px] ${info.kind === 'matched' ? 'text-teal' : 'text-warn'}`}>
              {info.kind === 'matched'
                ? `${info.resync ? '已重新跟曲' : '已自動對準'}：第 ${(info.lineIndex ?? 0) + 1} 句（${formatTime(info.lineTime ?? 0)}）`
                : info.kind === 'nomatch'
                  ? '聽到的歌詞在這份歌詞裡找不到'
                  : 'Shazam 沒有傳回歌詞片段'}
            </p>
            {info.snippet && (
              <div className="text-ink/85">
                Shazam 聽到：
                {info.snippet
                  .split(/\r?\n/)
                  .filter(Boolean)
                  .slice(-3)
                  .map((l, k) => (
                    <p key={k} className="truncate pl-2">
                      「{l}」
                    </p>
                  ))}
              </div>
            )}
            {info.kind === 'matched' && <p className="text-dim truncate">對到：「{lines[info.lineIndex ?? 0]?.text}」，已從這句開始同步</p>}
            {info.kind === 'nomatch' && <p className="text-dim">可能是不同版本的歌詞。請直接點你聽到的那一句對準。</p>}
            {info.badShortcut && (
              <p className="text-ink/85 mt-1">
                捷徑設定要調整：文字框裡的「標題」「藝人」「歌詞片段」是直接打字的，要改成<b>點藍色「辨識音樂」→ 從清單選該項目</b>（選完藍色標籤本身會變成「標題」等字樣）。
              </p>
            )}
            {info.kind === 'nosnippet' && !info.badShortcut && (
              <p className="text-dim">
                只辨識出歌名{info.heard ? `（${info.heard}）` : ''}，所以不知道唱到哪一句。請點你聽到的那一句對準；若想自動對準，捷徑最後要輸出「文字」：第一行「標題 by 藝人」、第二行「歌詞片段」（設定 → 使用教學）。
              </p>
            )}
          </div>
          <button type="button" aria-label="關閉對準說明" onClick={() => setInfo(undefined)} className="p-1 -m-1 text-dim self-start">
            <X size={16} />
          </button>
        </div>
      )}
      <div
        ref={scroller}
        className="relative flex-1 overflow-y-auto no-scrollbar px-5"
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
        {!synced && lines.length > 0 && (
          <div className="mt-4 rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-[13px] leading-relaxed" role="note">
            <p className="font-semibold text-warn text-[15px]">這首歌沒有同步歌詞</p>
            <p className="text-ink/80 mt-1">這份歌詞沒有時間軸，只能一般顯示，不會跟著歌聲捲動。若有附時間軸的 LRC 檔，可到「搜尋」分頁匯入，匯入後就能同步，也能點你聽到的那一句對準。</p>
          </div>
        )}
        <ol className={synced ? 'pt-[36vh] pb-[60vh]' : 'py-6'}>
          {lines.map((l, i) => {
            const active = i === idx
            const passed = synced && idx >= 0 && i < idx
            const text = display?.[i] ?? l.text
            const zh = showTrans(i)
            const pendingZh = !zh && busy && trans[i] === undefined && needsTranslation(l.text)
            // 原文：目前這句若有逐字時間就逐字變色，否則整句高亮
            const orig = (big: boolean) =>
              text ? (
                <p className={`leading-snug ${big ? (active ? 'text-[25px] font-bold text-ink' : 'text-[19px] font-semibold text-ink/90') : active ? 'mt-1 text-[16px] font-medium text-teal' : 'mt-1 text-[14px] text-dim'}`} lang={lang === 'other' ? undefined : lang}>
                  {active && word >= 0 && l.words && (!display || display[i] === l.text)
                    ? l.words.map((w, wi) => (
                        <span key={wi} className={`transition-colors duration-150 ${wi <= word ? 'text-teal' : big ? 'text-ink/55' : 'text-dim'}`}>
                          {w.text}
                        </span>
                      ))
                    : text}
                </p>
              ) : (
                <p className="text-faint text-[19px]">♪</p>
              )
            const zhLine = (big: boolean) =>
              zh ? (
                <p lang="zh-Hant-TW" className={`leading-snug ${big ? (active ? 'text-[25px] font-bold text-ink' : 'text-[19px] font-semibold text-ink/90') : active ? 'mt-1 text-[18px] font-semibold text-teal' : 'mt-1 text-[15px] text-dim'}`}>
                  {zh}
                </p>
              ) : pendingZh ? (
                <p className="mt-1 text-[14px] text-faint animate-pulse" data-pending>
                  翻譯中…
                </p>
              ) : null
            return (
              <li
                key={l.id}
                ref={(el) => {
                  lineRefs.current[i] = el
                }}
                onClick={() => tapLine(i)}
                data-active={active || undefined}
                aria-current={active ? 'true' : undefined}
                className={`my-1 rounded-2xl px-3 -mx-3 py-2.5 origin-left transition-all duration-300 ease-out ${synced ? 'cursor-pointer' : ''} ${
                  active ? 'opacity-100 bg-teal/10 scale-[1.02]' : passed ? 'opacity-35' : synced ? 'opacity-75' : 'opacity-90'
                }`}
              >
                {zhFirst && zh ? (
                  <>
                    {zhLine(true)}
                    {orig(false)}
                  </>
                ) : (
                  <>
                    {orig(true)}
                    {zhLine(false)}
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
            {hasTrans && '・翻譯：OPUS-MT 機器翻譯，僅供參考，只存在這支手機'}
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
            背景翻譯中文中（{trans.filter((t, i) => t !== undefined && needsTranslation(lines[i].text)).length}／{lines.filter((l) => needsTranslation(l.text)).length} 句），歌詞照常同步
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
            {sections.length > 0 ? (
              <div className="flex items-center justify-between gap-3 mt-2" aria-label="跳到主歌或副歌">
                <button
                  type="button"
                  onClick={() => jump('verse')}
                  disabled={!hasVerse}
                  aria-label="跳到主歌"
                  className={`flex-1 min-h-12 rounded-xl border text-[15px] font-medium flex items-center justify-center gap-1.5 disabled:opacity-40 ${here?.kind === 'verse' ? 'border-teal text-teal bg-teal/10' : 'border-line text-ink/90'}`}
                >
                  <Mic size={17} />
                  主歌{here?.kind === 'verse' ? ` ${here.n}／${here.total}` : ''}
                </button>
                <button type="button" onClick={togglePlay} aria-label={clock.playing ? '暫停' : '播放'} className="w-14 h-14 shrink-0 rounded-full bg-teal text-bg flex items-center justify-center">
                  {clock.playing ? <Pause size={26} fill="currentColor" /> : <Play size={26} fill="currentColor" className="ml-1" />}
                </button>
                <button
                  type="button"
                  onClick={() => jump('chorus')}
                  disabled={!hasChorus}
                  aria-label="跳到副歌"
                  className={`flex-1 min-h-12 rounded-xl border text-[15px] font-medium flex items-center justify-center gap-1.5 disabled:opacity-40 ${here?.kind === 'chorus' ? 'border-teal text-teal bg-teal/10' : 'border-line text-ink/90'}`}
                >
                  <Music2 size={17} />
                  副歌{here?.kind === 'chorus' ? ` ${here.n}／${here.total}` : ''}
                </button>
              </div>
            ) : (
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
            )}
            <p className="text-center text-[12px] text-faint" aria-live="polite">
              {sections.length > 0 && offset === 0
                ? '段落不對？按主歌／副歌直接跳，再按跳下一段'
                : offset === 0
                  ? '時間校正 0 秒'
                  : `時間校正 ${offset > 0 ? '+' : ''}${offset.toFixed(1)} 秒（${offset > 0 ? '歌詞延後' : '歌詞提前'}，已記住）`}
              {!clock.playing && pos === 0 && sections.length === 0 && '・歌曲開始時按播放，或點你聽到的那一句'}
            </p>
          </>
        )}
        <div className="flex gap-2 py-2">
          {lines.length > 0 && canTranslate && !busy && missing && (
            <Btn variant="soft" className="flex-1" onClick={() => onTranslate(false)}>
              <Languages size={18} />
              {hasTrans ? '繼續翻譯' : `翻譯${LANG_LABEL[lang]}`}
            </Btn>
          )}
          {synced && canRejoin && (
            <Btn variant="primary" className="flex-1" onClick={rejoin}>
              <AudioLines size={18} />
              重新跟曲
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
              <Btn variant="primary" className="flex-1" onClick={() => void startTranslate()}>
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
            {canRejoin && !canRecognize && (
              <Btn variant="primary" className="w-full" onClick={rejoin}>
                <AudioLines size={18} />
                用 Shazam 重新跟曲
              </Btn>
            )}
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
            {sections.length > 0 && (
              <div>
                <p className="text-[13px] text-dim">微調時間（歌詞比歌聲快或慢時）</p>
                <div className="flex items-center justify-between mt-1" aria-label="時間校正">
                  {([[-1, '歌詞提前 1 秒', '−1s'], [-0.5, '歌詞提前 0.5 秒', '−0.5'], [0.5, '歌詞延後 0.5 秒', '+0.5'], [1, '歌詞延後 1 秒', '+1s']] as const).map(([d, label, t]) => (
                    <button key={label} type="button" onClick={() => setOffset(offset + d)} className="min-w-14 min-h-11 rounded-lg bg-panel2 text-[14px] text-ink/90" aria-label={label}>
                      {t}
                    </button>
                  ))}
                </div>
                <p className="text-center text-[12px] text-faint mt-1">{offset === 0 ? '時間校正 0 秒' : `時間校正 ${offset > 0 ? '+' : ''}${offset.toFixed(1)} 秒（已記住）`}</p>
              </div>
            )}
            <Btn variant="ghost" className="w-full" onClick={() => setOffset(0)}>
              時間校正歸零
            </Btn>
            {canTranslate && hasTrans && !busy && (
              <Btn
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setResync(false)
                  onTranslate(true)
                }}
              >
                <Languages size={16} />
                翻譯不好？重新翻譯整首
              </Btn>
            )}
          </div>
        </Sheet>
      )}
    </div>
  )
}

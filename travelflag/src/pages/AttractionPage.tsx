import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft, ExternalLink, Flag, Heart, House, Loader2, Pause, Play, SkipBack, SkipForward, Square, Volume2 } from 'lucide-react'
import { useApp } from '../store/app'
import AttractionPhoto from '../components/AttractionPhoto'
import PlaceInfo from '../components/PlaceInfo'
import { KIND_LABEL } from '../services/attractions'
import { buildGuide, fetchArticle, LENGTHS, wikiOf, type Article, type Guide, type GuideLength } from '../services/guide'
import { loadVoices, player, speechSupported, voicesFor, type PlayerState } from '../services/speech'
import { addHistory, deletePlace, isFavorite, toggleFavorite } from '../lib/repo'
import { distance, formatDistance } from '../lib/geo'
import { GUIDE_LANGS, type Attraction, type Lang } from '../lib/types'

function useSelected(): Attraction | null {
  const sel = useApp((s) => s.selected)
  return useMemo(() => {
    if (sel) return sel
    try {
      const raw = sessionStorage.getItem('tf:selected')
      return raw ? (JSON.parse(raw) as Attraction) : null
    } catch {
      return null
    }
  }, [sel])
}

export default function AttractionPage() {
  const a = useSelected()
  const nav = useNavigate()
  const settings = useApp((s) => s.settings)
  const setSettings = useApp((s) => s.setSettings)
  const pos = useApp((s) => s.position)
  const [lang, setLang] = useState<Lang>(settings.guideLang)
  const [length, setLength] = useState<GuideLength>(settings.guideLength)
  const [article, setArticle] = useState<Article | null | undefined>(undefined)
  const [err, setErr] = useState<string | null>(null)
  const [fav, setFav] = useState(false)
  const [ps, setPs] = useState<PlayerState>(player.state)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])

  const wiki = wikiOf(lang)
  const title = a?.titles[wiki]
  const dist = a && pos ? distance(pos.lat, pos.lon, a.lat, a.lon) : a?.distance
  // 導覽開場的距離只在文章載入時取一次，避免 GPS 更新打斷播放
  const distRef = useRef(dist)
  distRef.current ??= dist

  useEffect(() => player.subscribe(setPs), [])
  useEffect(() => () => player.stop(), [])
  useEffect(() => {
    void loadVoices().then(setVoices)
  }, [])
  useEffect(() => {
    if (a) void isFavorite(a.id).then(setFav)
  }, [a])

  useEffect(() => {
    if (!a) return
    player.stop()
    setErr(null)
    if (!title) {
      setArticle(null)
      return
    }
    setArticle(undefined)
    const ctl = new AbortController()
    fetchArticle(wiki, title, ctl.signal)
      .then(setArticle)
      .catch((e: Error) => e.name !== 'AbortError' && setErr(e.message))
    return () => ctl.abort()
  }, [a, wiki, title])

  const guide: Guide | null = useMemo(() => (article ? buildGuide(article, lang, length, { distance: distRef.current }) : null), [article, lang, length])

  useEffect(() => {
    if (guide) player.load(guide.segments.map((s) => s.text), lang)
  }, [guide, lang])

  if (!a) {
    return (
      <main className="page text-center">
        <p className="mt-20 font-bold text-ocean">沒有選擇景點</p>
        <button className="btn btn-primary mt-4" onClick={() => nav('/nearby')}>
          去附近探索
        </button>
      </main>
    )
  }

  const langVoices = voicesFor(lang, voices)
  const hasVoice = langVoices.length > 0
  const play = () => {
    if (!guide) return
    player.rate = settings.rate
    player.voiceURI = settings.voiceURI && langVoices.some((v) => v.voiceURI === settings.voiceURI) ? settings.voiceURI : undefined
    if (ps.status === 'paused') player.resume()
    else player.play()
    void addHistory({ attractionId: a.id, title: guide.title, lang, length })
  }

  return (
    <main className="page">
      <button className="btn btn-ghost -ml-2 h-10 min-h-0 px-3" onClick={() => nav(-1)}>
        <ArrowLeft size={18} /> 返回
      </button>
      {a.custom ? (
        a.thumbnail ? (
          <img src={a.thumbnail} alt={a.title} className="mt-3 max-h-80 w-full rounded-2xl object-cover" />
        ) : (
          <div className="mt-3 flex h-28 items-center justify-center rounded-2xl bg-ocean/[.06] text-sm text-muted">{a.kinds.includes('home') ? '我的家還沒有照片' : '這個自建地標還沒有照片'}</div>
        )
      ) : (
        <AttractionPhoto a={a} />
      )}
      <h1 className="mt-3 text-2xl font-black text-ocean">{a.title}</h1>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-muted">
        {a.kinds.includes('home') ? (
          <span className="chip !bg-sunset !text-white">
            <House size={12} /> 我的家
          </span>
        ) : (
          a.custom && <span className="chip bg-sunset/15 text-ocean">自建地標</span>
        )}
        {a.kinds.filter((k) => k !== 'home').map((k) => (
          <span key={k} className="chip">
            {KIND_LABEL[k]}
          </span>
        ))}
        {dist !== undefined && <span>距離約 {formatDistance(dist)}</span>}
      </div>
      {a.description && <p className="mt-2 text-sm text-muted">{a.description}</p>}

      <PlaceInfo a={a} />

      <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
        <button className="btn btn-primary" onClick={() => nav('/plant?from=attraction')}>
          <Flag size={18} /> 在這裡插旗
        </button>
        <button
          className={`btn ${fav ? 'btn-ocean' : 'btn-ghost'}`}
          aria-pressed={fav}
          aria-label={fav ? '取消收藏' : '收藏景點'}
          onClick={async () => setFav(await toggleFavorite({ attractionId: a.id, title: a.title, latitude: a.lat, longitude: a.lon, lang: a.source.lang, sourceUrl: a.source.url }))}
        >
          <Heart size={18} fill={fav ? 'currentColor' : 'none'} />
        </button>
      </div>

      {a.custom ? (
        <section className="card mt-5 p-4 text-sm text-muted">
          <p>這是你自己建立的地標，沒有維基百科條目，所以沒有語音導覽。</p>
          {a.custom.countryName && <p className="mt-1">地點：{[a.custom.countryName, a.custom.city].filter(Boolean).join('・')}</p>}
          <button
            className="btn btn-ghost mt-3 h-10 min-h-0 text-red-700"
            onClick={async () => {
              if (!window.confirm(`刪除地標「${a.title}」？已經插旗的紀錄會保留。`)) return
              await deletePlace(a.custom!.placeId)
              nav('/nearby', { replace: true })
            }}
          >
            刪除這個地標
          </button>
        </section>
      ) : (
      <section className="card mt-5 p-4" aria-label="語音導覽">
        <div className="flex items-center gap-2 font-bold text-ocean">
          <Volume2 size={18} /> 語音導覽
        </div>
        <p className="mt-3 mb-1 text-xs font-bold text-muted">導覽語言</p>
        <div className="seg" role="group" aria-label="導覽語言">
          {GUIDE_LANGS.map((l) => (
            <button
              key={l.code}
              aria-pressed={lang === l.code}
              onClick={() => {
                setLang(l.code)
                setSettings({ guideLang: l.code })
              }}
            >
              {l.label}
              {!a.titles[l.wiki] && <span className="ml-0.5 text-[10px] text-muted">（無）</span>}
            </button>
          ))}
        </div>
        <p className="mt-3 mb-1 text-xs font-bold text-muted">導覽長度</p>
        <div className="seg" role="group" aria-label="導覽長度">
          {LENGTHS.map((l) => (
            <button
              key={l.key}
              aria-pressed={length === l.key}
              onClick={() => {
                setLength(l.key)
                setSettings({ guideLength: l.key })
              }}
            >
              {l.label}
            </button>
          ))}
        </div>

        {article === null && (
          <div className="mt-4 rounded-xl bg-sunset/10 p-3 text-sm text-ocean" role="status">
            這個景點沒有{GUIDE_LANGS.find((l) => l.code === lang)!.label}版維基百科條目，所以無法提供這個語言的導覽。
            {Object.keys(a.titles).length > 0 && <> 可改選：{GUIDE_LANGS.filter((l) => a.titles[l.wiki]).map((l) => l.label).join('、')}。</>}
            {a.source?.url && (
              <p className="mt-2">
                也可以用 Google 翻譯開啟原文（機器翻譯，可能不精確，本 App 不會朗讀翻譯結果）：{' '}
                <a className="font-bold underline" href={`https://translate.google.com/translate?sl=auto&tl=${lang.split('-')[0]}&u=${encodeURIComponent(a.source.url)}`} target="_blank" rel="noreferrer">開啟翻譯</a>
              </p>
            )}
          </div>
        )}
        {article === undefined && !err && (
          <p className="mt-4 flex items-center gap-2 text-sm text-muted">
            <Loader2 className="animate-spin" size={16} /> 正在讀取維基百科文章…
          </p>
        )}
        {err && (
          <div className="mt-4 text-sm" role="alert">
            <p className="font-bold text-ocean">文章讀取失敗</p>
            <p className="text-muted">{err}</p>
          </div>
        )}

        {guide && (
          <>
            <p className="mt-4 text-xs text-muted">
              約 {Math.max(1, Math.round(guide.estSeconds / 60))} 分鐘・{guide.segments.length} 段
              {guide.estSeconds < LENGTHS.find((l) => l.key === length)!.seconds * 0.6 && '（原文內容較少，導覽比所選長度短）'}
            </p>
            {!speechSupported() && <p className="mt-2 text-sm text-sunset">這個瀏覽器不支援語音朗讀，請閱讀下方文字。</p>}
            {speechSupported() && !hasVoice && voices.length > 0 && (
              <p className="mt-2 rounded-xl bg-sunset/10 p-2 text-sm text-ocean">裝置上沒有{GUIDE_LANGS.find((l) => l.code === lang)!.label}語音，可以到系統設定下載語音，或先閱讀文字。</p>
            )}
            <div className="mt-3 flex items-center justify-center gap-3">
              <button className="grid h-11 w-11 place-items-center rounded-full bg-black/5 text-ocean" onClick={() => player.prev()} aria-label="上一段">
                <SkipBack size={20} />
              </button>
              {ps.status === 'playing' ? (
                <button className="grid h-14 w-14 place-items-center rounded-full bg-sunset text-white shadow-lg" onClick={() => player.pause()} aria-label="暫停">
                  <Pause size={26} />
                </button>
              ) : (
                <button className="grid h-14 w-14 place-items-center rounded-full bg-sunset text-white shadow-lg disabled:opacity-40" onClick={play} disabled={!speechSupported()} aria-label={ps.status === 'paused' ? '繼續播放' : '播放導覽'}>
                  <Play size={26} className="ml-0.5" />
                </button>
              )}
              <button className="grid h-11 w-11 place-items-center rounded-full bg-black/5 text-ocean" onClick={() => player.next()} aria-label="下一段">
                <SkipForward size={20} />
              </button>
              <button className="grid h-11 w-11 place-items-center rounded-full bg-black/5 text-ocean" onClick={() => player.stop()} aria-label="停止">
                <Square size={18} />
              </button>
            </div>
            <p className="mt-2 text-center text-xs text-muted" aria-live="polite">
              {ps.status === 'playing' ? `播放中：第 ${ps.segment + 1} / ${guide.segments.length} 段` : ps.status === 'paused' ? `已暫停在第 ${ps.segment + 1} 段` : '按播放開始導覽'}
              {ps.error && <span className="block text-sunset">{ps.error}</span>}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="text-xs font-bold text-muted">
                語速 {settings.rate.toFixed(2)}×
                <input
                  type="range"
                  min={0.75}
                  max={1.5}
                  step={0.05}
                  value={settings.rate}
                  onChange={(e) => {
                    const r = Number(e.target.value)
                    setSettings({ rate: r })
                    player.setRate(r)
                  }}
                  className="w-full accent-sunset"
                />
              </label>
              <label className="text-xs font-bold text-muted">
                語音
                <select
                  className="mt-0.5 h-9 w-full rounded-lg border border-black/10 bg-white px-1 text-sm text-ink"
                  value={settings.voiceURI ?? ''}
                  onChange={(e) => {
                    setSettings({ voiceURI: e.target.value || undefined })
                    player.voiceURI = e.target.value || undefined
                  }}
                >
                  <option value="">自動選擇</option>
                  {langVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <article className="prose-guide mt-5 text-[15px] text-ink" lang={lang}>
              {guide.segments.map((s, i) => (
                <section key={i} className="mb-3">
                  <h3 className="mb-1 text-sm font-bold text-forest">{s.heading}</h3>
                  <p>
                    <button className={`text-left ${ps.segment === i && ps.status === 'playing' ? 'now' : ''}`} onClick={() => player.jump(i)} title="從這段開始播放">
                      {s.text}
                    </button>
                  </p>
                </section>
              ))}
            </article>
            <footer className="mt-4 rounded-xl bg-black/[.03] p-3 text-[12px] leading-relaxed text-muted">
              <p>
                資料來源：
                <a href={guide.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-forest underline">
                  {guide.source}「{guide.title}」 <ExternalLink size={11} className="inline" />
                </a>
              </p>
              <p>
                授權：
                <a href={guide.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline">
                  {guide.license}
                </a>
                ・讀取時間 {new Date(guide.retrievedAt).toLocaleString('zh-TW')}
              </p>
              <p>{guide.modification}</p>
              <p>開場的距離資訊由 App 依定位計算。內容以原文為準，可能有錯誤或已過時。</p>
            </footer>
          </>
        )}
      </section>
      )}
    </main>
  )
}

import type React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { normalizeDisplayText, pick, themeVars } from '../lib/screenText'
import { useRotate } from '../app/useRotate'
import { Eye, EyeOff, Maximize, Megaphone, Settings as Gear, Volume2, Wifi, WifiOff } from 'lucide-react'
import { useApp, useNow, useValue } from '../app/store'
import { usePacks, usePublishBoard, useToday, useWakeLock } from '../app/hooks'
import { Gate } from '../components/Gate'
import { Mark, HomeButton } from '../components/ui'
import { toast } from '../components/toastBus'
import { announce } from '../audio/announce'
import { audioState, chime, unlockAudio, type AudioState } from '../audio/engine'
import { primeSpeech, speak, speechSupported, voices } from '../audio/speech'
import { QueueRunner, type RunnerState } from '../lib/runner'
import { showNo, speechText } from '../lib/numerals'
import { hhmm, hoursStatus } from '../lib/time'
import type { AdSlide, StoreSettings } from '../lib/types'

export function DisplayPage() {
  return <Gate allow={['display', 'admin', 'staff']} kind="display"><Display /></Gate>
}

function compat(settings: StoreSettings) {
  const list: { ok: boolean; text: string }[] = []
  const ac = typeof window !== 'undefined' && ('AudioContext' in window || 'webkitAudioContext' in window)
  list.push({ ok: ac, text: ac ? '可以播放提示音與錄音' : '不支援 Web Audio：無法播放提示音與錄音' })
  const sp = speechSupported()
  const zh = voices().length
  list.push({ ok: sp && (zh > 0 || settings.voice.mode === 'recorded'), text: !sp ? '不支援系統語音' : zh ? `系統中文語音 ${zh} 個` : '找不到中文語音（可改用真人錄音）' })
  const wl = 'wakeLock' in navigator
  list.push({ ok: wl, text: wl ? '可以保持螢幕常亮' : '不支援螢幕常亮：請到裝置設定關閉自動休眠' })
  return list
}

function Display() {
  const { be, svc, settings, user, deviceId, connected, counter } = useApp()
  const { board, events, primaryAlive, primary, date } = useToday()
  const { all: packs } = usePacks()
  const [started, setStarted] = useState(false)
  const startedAt = useRef(0)
  const [audio, setAudio] = useState<AudioState>(audioState())
  const [rs, setRs] = useState<RunnerState | null>(null)
  const [wantPrimary, setWantPrimary] = useState(() => localStorage.getItem('egc-display-secondary') !== '1')
  const [hideBar, setHideBar] = useState(() => localStorage.getItem('egc-hide-bar') === '1')
  const [barVisible, setBarVisible] = useState(true)
  const wake = useWakeLock(started)
  const now = useNow()
  const refs = useRef({ settings, packs, audio, wantPrimary })
  refs.current = { settings, packs, audio, wantPrimary }
  const isPrimary = !!rs?.isPrimary

  // 播報佇列
  useEffect(() => {
    if (!started || !user) return
    const r = new QueueRunner({
      db: be.db, svc, deviceId, uid: user.uid,
      staleMs: () => refs.current.settings.staleSec * 1000,
      wantPrimary: () => refs.current.wantPrimary,
      canPlay: () => (refs.current.audio === 'unlocked' && audioState() === 'unlocked' ? { ok: true } : { ok: false, reason: refs.current.audio === 'unsupported' ? 'audio-unsupported' : 'audio-locked' }),
      announce: async (ev) => {
        const r = await announce(ev.number, refs.current.settings.voice, refs.current.packs)
        if (r.usedFallback) toast.info('錄音不完整，這次改用系統語音')
        return { ok: r.ok, reason: r.reason }
      },
      onChange: setRs,
    })
    r.start()
    return () => r.stop()
  }, [started, user, be, svc, deviceId])

  // 裝置在線狀態（斷線時伺服器自動標成離線）
  useEffect(() => {
    if (!started || !user) return
    const path = svc.paths.device(deviceId)
    const name = localStorage.getItem('egc-device-name') || '顯示看板'
    const beat = () => void be.db.update(path, {
      uid: user.uid, name, online: true, lastSeen: be.db.now(), audio, speech: speechSupported() ? (voices().length ? 'ok' : 'missing') : 'unsupported',
      speaking: !!rs?.playing, shownNumber: board.current ?? null, deviceId,
    }).catch(() => {})
    beat()
    be.db.onDisconnectUpdate(path, { online: false })
    const i = setInterval(beat, 10_000)
    return () => clearInterval(i)
  }, [started, user, be, svc, deviceId, audio, rs?.playing, board.current])

  usePublishBoard(started && isPrimary, board.current, board.waiting)

  const start = async () => {
    const st = await unlockAudio()
    setAudio(st)
    startedAt.current = be.db.now()
    setStarted(true)
    if (st !== 'unlocked') toast.err('瀏覽器沒有允許播放聲音，請再按一次「啟用語音」')
  }
  const retryAudio = async () => { const st = await unlockAudio(); setAudio(st); if (st === 'unlocked') toast.ok('語音已啟用') }

  // 操作列：滑鼠／觸控後顯示 5 秒
  useEffect(() => {
    if (!started) return
    let t: ReturnType<typeof setTimeout>
    const show = () => { setBarVisible(true); clearTimeout(t); t = setTimeout(() => setBarVisible(false), 5000) }
    show()
    window.addEventListener('pointermove', show); window.addEventListener('pointerdown', show)
    return () => { clearTimeout(t); window.removeEventListener('pointermove', show); window.removeEventListener('pointerdown', show) }
  }, [started])

  // 號碼動畫
  const [anim, setAnim] = useState(0)
  const playingKey = rs?.playing?.eventId ?? (board.speaking ? 'x' : null)
  useEffect(() => { if (playingKey) setAnim((a) => a + 1) }, [playingKey])

  // 其他號碼：最多 8 個一頁，輪播
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil(board.waiting.length / 6))
  useEffect(() => { const i = setInterval(() => setPage((p) => (p + 1) % pages), 6000); return () => clearInterval(i) }, [pages])
  const shownWaiting = board.waiting.slice((page % pages) * 6, (page % pages) * 6 + 6)

  // 看板文字、配色與輪播訊息（店家在設定頁自訂）
  const dt = useMemo(() => normalizeDisplayText(settings.displayText), [settings.displayText])
  const dvars = useMemo(() => themeVars(dt.theme, board.current ?? 0), [dt.theme, board.current])
  const dmsg = useRotate(dt.messages, dt.rotateSec)

  // 廣告輪播：一段時間沒有新叫號才顯示
  const ads = useValue<Record<string, AdSlide>>(svc.paths.ads)
  const slides = useMemo(() => Object.values(ads ?? {}).sort((a, b) => a.order - b.order), [ads])
  const lastCall = events.at(-1)?.createdAt ?? 0
  const idle = settings.ads.enabled && slides.length > 0 && !board.speaking && !board.queued && now - Math.max(lastCall, startedAt.current) > settings.ads.idleSec * 1000
  const [slide, setSlide] = useState(0)
  useEffect(() => {
    if (!idle) return
    const i = setInterval(() => setSlide((s) => (s + 1) % slides.length), Math.max(3, settings.ads.slideSec) * 1000)
    return () => clearInterval(i)
  }, [idle, slides.length, settings.ads.slideSec])

  if (!started) {
    const c = compat(settings)
    return (
      <main className="grid min-h-dvh place-items-center bg-cream p-6">
        <div className="w-full max-w-xl text-center">
          <Mark size={72} src={settings.logoDataUrl} />
          <h1 className="mt-4 text-3xl font-black text-forest">{settings.storeName}・取餐看板</h1>
          <p className="mt-1 text-leaf">{settings.slogan}</p>
          <button className="btn btn-primary mt-8 h-24 w-full text-3xl" onClick={start} autoFocus>
            <Megaphone size={36} aria-hidden />開始營業／啟用語音
          </button>
          <p className="mt-3 text-sm text-ink/70">瀏覽器規定要先按一下才能發出聲音。</p>
          <label className="mt-5 inline-flex items-center gap-2 text-[15px] font-bold">
            <input type="checkbox" className="h-5 w-5 accent-forest" checked={wantPrimary} onChange={(e) => { setWantPrimary(e.target.checked); localStorage.setItem('egc-display-secondary', e.target.checked ? '0' : '1') }} />
            這台負責語音播報（店內只要一台；其他看板取消勾選只同步畫面）
          </label>
          <ul className="mx-auto mt-6 max-w-md space-y-1.5 text-left text-[15px]">
            {c.map((x) => <li key={x.text} className={x.ok ? 'text-forest' : 'font-bold text-danger'}>{x.ok ? '✓' : '！'} {x.text}</li>)}
          </ul>
          {c.some((x) => !x.ok) && <p className="mx-auto mt-3 max-w-md rounded-xl bg-[#FDF1D6] p-3 text-left text-sm font-bold text-[#7A5414]">電視內建瀏覽器常常不支援語音。建議改用筆電或迷你電腦，透過 HDMI 接到電視，用 Chrome 開這個網址。</p>}
          <Link to="/" className="mt-6 inline-block text-sm text-leaf underline">回首頁</Link>
        </div>
      </main>
    )
  }

  const open = hoursStatus(now, settings.hours)
  const T = dt
  const cur = board.current
  const audioBad = isPrimary && audio !== 'unlocked'
  return (
    <main className={`relative flex h-dvh flex-col overflow-hidden bg-cream text-ink ${anim ? 'glow' : ''}`} key={`bg${anim}`} data-testid="display" style={dvars as React.CSSProperties}>
      <header className="flex items-center justify-between gap-4 px-[3vw] pt-[2.2vh]">
        <div className="flex min-w-0 items-center gap-3">
          <Mark size={56} src={settings.logoDataUrl} />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[clamp(20px,2.4vw,44px)] font-black text-forest">{settings.storeName}</div>
            <div className="num text-[clamp(13px,1.2vw,24px)] font-bold tracking-wider text-leaf">{settings.brand}</div>
          </div>
        </div>
        {T.showSlogan && <div className="hidden text-[clamp(14px,1.4vw,28px)] font-bold text-leaf md:block">{settings.slogan}</div>}
        {T.showClock ? <div className="num text-[clamp(22px,2.6vw,52px)] font-extrabold text-forest">{hhmm(now)}</div> : <div />}
      </header>

      {!connected && (
        <div role="alert" className="mx-[3vw] mt-2 flex items-center gap-2 rounded-xl bg-[#FBE9E5] px-4 py-2 text-[clamp(14px,1.3vw,24px)] font-bold text-danger">
          <WifiOff aria-hidden />網路中斷，正在自動重新連線…（顯示最後一次同步的號碼）
        </div>
      )}
      {audioBad && (
        <button className="mx-[3vw] mt-2 flex items-center justify-center gap-2 rounded-xl bg-orange px-4 py-3 text-[clamp(16px,1.6vw,28px)] font-black text-white" onClick={retryAudio}>
          <Volume2 aria-hidden />聲音尚未啟用，點這裡啟用語音
        </button>
      )}

      <section className="relative flex min-h-0 flex-1 flex-col items-center justify-center" aria-live="polite">
        {idle ? (
          <img src={slides[slide % slides.length]?.dataUrl} alt={slides[slide % slides.length]?.title ?? '宣傳'} className="max-h-full max-w-[94vw] rounded-3xl object-contain" />
        ) : (
          <>
            <div className="text-center font-black leading-tight text-leaf" style={{ fontSize: `clamp(20px, ${(4.2 * T.labelSize) / 100}vh, ${(80 * T.labelSize) / 100}px)` }} data-testid="display-label">{cur ? pick(T.callLabels, cur) : counter?.open === false ? T.closedLabel : T.idleLabel}</div>
            <div key={`n${anim}`} className={`num font-extrabold leading-none text-forest ${anim ? 'pop' : ''}`} style={{ fontSize: cur && cur >= 100 ? `min(${(42 * Math.min(T.numberSize, 100)) / 100}vh, ${(44 * Math.min(T.numberSize, 100)) / 100}vw)` : `min(${(52 * T.numberSize) / 100}vh, ${Math.min(90, (68 * T.numberSize) / 100)}vw)` }} data-testid="current-number">
              {cur ? showNo(cur) : '--'}
            </div>
            {dmsg && !board.speaking && <div key={dmsg} className="fade-in mt-[1vh] max-w-[90vw] rounded-2xl bg-mist px-[2vw] py-[0.6vh] text-center font-black text-forest" style={{ fontSize: `clamp(16px, ${(3 * T.messageSize) / 100}vh, ${(56 * T.messageSize) / 100}px)` }} data-testid="display-message">{dmsg}</div>}
            {board.speaking && <div className="mt-[1vh] flex items-center gap-2 text-[clamp(16px,2.4vh,40px)] font-bold text-orange"><Volume2 className="pulse" aria-hidden />正在播報</div>}
          </>
        )}
      </section>

      <footer className="px-[3vw] pb-[2.5vh]">
        <div className="flex items-center gap-[1.5vw] rounded-3xl px-[2vw] py-[1.6vh]" style={{ minHeight: '13vh', background: 'var(--egc-panel, rgba(255,255,255,.8))' }}>
          <div className="shrink-0 text-[clamp(18px,3.2vh,52px)] font-black text-leaf">{idle && cur ? <>{pick(T.callLabels, cur)} <span className="num text-forest">{showNo(cur)}</span>・</> : null}{T.waitingLabel}</div>
          <ul className="flex min-w-0 flex-1 flex-wrap gap-[1vw]" data-testid="waiting">
            {shownWaiting.length === 0 && <li className="text-[clamp(14px,2vh,32px)] text-ink/40">目前沒有</li>}
            {shownWaiting.map((n) => <li key={n} className="num rounded-2xl bg-mist px-[1.6vw] py-[0.4vh] font-extrabold leading-tight text-forest" style={{ fontSize: `clamp(28px, min(${(10 * T.waitingSize) / 100}vh, ${(6.6 * T.waitingSize) / 100}vw), ${(180 * T.waitingSize) / 100}px)` }}>{showNo(n)}</li>)}
          </ul>
          {pages > 1 && <div className="num shrink-0 text-[clamp(12px,1.6vh,26px)] text-ink/50">{(page % pages) + 1}/{pages}</div>}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[clamp(11px,1.4vh,20px)] font-bold text-ink/55">
          <span className="inline-flex items-center gap-1">{connected ? <Wifi size={14} aria-hidden /> : <WifiOff size={14} aria-hidden />}{connected ? (be.mode === 'local' ? '本機 Demo（只同步同一瀏覽器的分頁）' : '已連線') : '離線'}</span>
          <span data-testid="role-chip">{isPrimary ? '主要播報裝置' : primaryAlive ? `同步畫面（由 ${primary?.deviceId === deviceId ? '這台' : '另一台'} 播報）` : '尚無主要播報裝置'}</span>
          <span>{open.label}</span>
          {wake === 'unsupported' && <span>此裝置無法自動保持螢幕常亮，請關閉自動休眠</span>}
          <span>{date}</span>
        </div>
      </footer>

      {!hideBar && barVisible && (
        <nav aria-label="看板操作" className="absolute inset-x-3 top-3 flex flex-wrap justify-end gap-2 rounded-2xl bg-white/95 p-2 shadow-lg sm:left-auto">
          <button className="btn btn-ghost !min-h-10 !px-3 whitespace-nowrap text-sm" onClick={() => void document.documentElement.requestFullscreen?.().catch(() => toast.err('這個瀏覽器不支援全螢幕'))}><Maximize size={18} aria-hidden />全螢幕</button>
          <button className="btn btn-ghost !min-h-10 !px-3 whitespace-nowrap text-sm" onClick={() => { primeSpeech(); void speak(speechText(settings.voice.template, 58), settings.voice).then(() => toast.ok('語音測試完成'), () => toast.err('語音測試失敗：iPhone 請確認沒有開啟靜音模式，並再按一次')) }}><Megaphone size={18} aria-hidden />語音測試</button>
          <button className="btn btn-ghost !min-h-10 !px-3 whitespace-nowrap text-sm" onClick={() => void chime(settings.voice.volume)}><Volume2 size={18} aria-hidden />音量測試</button>
          <button className="btn btn-ghost !min-h-10 !px-3 whitespace-nowrap text-sm" onClick={() => { setHideBar(true); localStorage.setItem('egc-hide-bar', '1') }}><EyeOff size={18} aria-hidden />隱藏操作列</button>
          <Link to="/settings" className="btn btn-ghost !min-h-10 !px-3 whitespace-nowrap text-sm"><Gear size={18} aria-hidden />設定</Link>
          <HomeButton className="!min-h-10 !text-sm" />
        </nav>
      )}
      {hideBar && <button aria-label="顯示操作列" className="absolute right-2 top-2 rounded-full p-2 text-ink/20" onClick={() => { setHideBar(false); localStorage.setItem('egc-hide-bar', '0') }}><Eye size={18} /></button>}
    </main>
  )
}

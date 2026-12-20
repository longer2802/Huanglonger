import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { computeRadar, fixedTotal, fmt, money, type Entry, type MonthSettings, type Radar } from './lib/calc'
import { parseEntry, ymd } from './lib/parse'
import {
  emptyData, entriesIn, fromCSV, fromJSON, load, monthKey, newId, sampleData, save, settingsFor, toCSV, toJSON,
  type AppData,
} from './lib/store'

type Tab = 'home' | 'records' | 'settings'

const todayStr = () => ymd(new Date())
const WEEK = '日一二三四五六'
const mdLabel = (date: string) => {
  const d = new Date(date + 'T00:00:00')
  return `${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）`
}
const monthLabel = (m: string) => `${m.slice(0, 4)} 年 ${Number(m.slice(5))} 月`
const shiftMonth = (m: string, delta: number) => {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + delta, 1)
  return ymd(d).slice(0, 7)
}

export default function App() {
  const [data, setDataState] = useState<AppData>(() => load())
  const dataRef = useRef(data)
  const [tab, setTab] = useState<Tab>('home')
  const [toast, setToast] = useState<string | null>(null)
  const [party, setParty] = useState(0)
  const [celebrate, setCelebrate] = useState<number | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)

  /** 更新資料並立即寫入本機儲存 */
  const setData = (next: AppData | ((d: AppData) => AppData)) => {
    const v = typeof next === 'function' ? next(dataRef.current) : next
    dataRef.current = v
    setDataState(v)
    setSaveFailed(!save(v))
  }

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2400)
    return () => clearTimeout(t)
  }, [toast])

  const curMonth = todayStr().slice(0, 7)

  if (!data.onboarded) {
    return (
      <Onboarding
        onSample={() => {
          setData(sampleData())
          setTab('home')
        }}
        onEmpty={() => {
          setData({ ...emptyData(), onboarded: true })
          setTab('settings')
        }}
      />
    )
  }

  const update = (fn: (d: AppData) => AppData) => setData(fn)

  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-ink/95 px-4 pt-[max(env(safe-area-inset-top),10px)] pb-2 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-widest text-warn">小老闆的月底雷達</p>
            <h1 className="truncate text-lg font-black">{data.shopName || '我的小店'}</h1>
          </div>
          <span className="shrink-0 rounded-full border border-line px-3 py-1 text-sm font-bold text-mute">
            {monthLabel(curMonth)}
          </span>
        </div>
        {data.sample && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-warn/15 px-3 py-2 text-sm">
            <span className="font-bold text-warn">目前是範例資料</span>
            <button
              className="rounded-lg bg-warn px-3 py-1.5 font-black text-ink active:scale-95"
              onClick={() => {
                setData({ ...emptyData(), onboarded: true })
                setTab('settings')
                setToast('已清空範例，先填本月固定開銷')
              }}
            >
              清空範例開始記我的店
            </button>
          </div>
        )}
        {saveFailed && (
          <p className="mt-2 rounded-lg bg-loss/20 px-3 py-1.5 text-sm font-bold text-loss">
            手機儲存空間無法寫入（可能是私密瀏覽模式），請記得匯出備份。
          </p>
        )}
      </header>

      <main className="flex-1 px-4 pt-4 pb-28">
        {tab === 'home' && (
          <Home
            data={data}
            month={curMonth}
            onSave={(entry, mode) => {
              const before = computeRadar(settingsFor(data, curMonth), entriesIn(data, curMonth))
              const next = upsertEntry(data, entry, mode)
              const m = monthKey(entry.date)
              const after = computeRadar(settingsFor(next, m), entriesIn(next, m))
              setData(next)
              if (m === curMonth && before.status !== 'green' && after.status === 'green') {
                setParty((p) => p + 1)
                setCelebrate(after.surplus)
              } else {
                setToast(`已記下 ${mdLabel(entry.date)}`)
              }
            }}
            goSettings={() => setTab('settings')}
          />
        )}
        {tab === 'records' && <Records data={data} update={update} toast={setToast} />}
        {tab === 'settings' && (
          <Settings
            data={data}
            month={curMonth}
            update={update}
            toast={setToast}
            replaceAll={(d) => setData(d)}
            done={() => setTab('home')}
          />
        )}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto grid max-w-[480px] grid-cols-3">
          {(
            [
              ['home', '雷達', '◎'],
              ['records', '每日紀錄', '☰'],
              ['settings', '本月設定', '⚙'],
            ] as const
          ).map(([k, label, icon]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`flex h-16 flex-col items-center justify-center gap-0.5 text-sm font-bold ${
                tab === k ? 'text-warn' : 'text-mute'
              }`}
              aria-current={tab === k ? 'page' : undefined}
            >
              <span className="text-xl leading-none" aria-hidden>
                {icon}
              </span>
              {label}
            </button>
          ))}
        </div>
      </nav>

      {toast && (
        <div className="pop fixed inset-x-0 bottom-24 z-50 mx-auto w-fit max-w-[90%] rounded-full bg-white px-5 py-2.5 text-center font-bold text-ink shadow-xl">
          {toast}
        </div>
      )}
      {party > 0 && <Confetti key={party} />}
      {celebrate !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6" onClick={() => setCelebrate(null)}>
          <div className="pop w-full max-w-sm rounded-3xl border-2 border-gain bg-panel p-6 text-center">
            <p className="text-5xl" aria-hidden>
              🎉
            </p>
            <h2 className="mt-2 text-2xl font-black text-gain">本月打平了！</h2>
            <p className="mt-2 text-lg">
              從現在起賺的都是淨利
              {celebrate > 0 && (
                <>
                  ，已淨賺 <b className="num text-gain">{money(celebrate)}</b>
                </>
              )}
            </p>
            <button className="mt-5 h-12 w-full rounded-2xl bg-gain text-lg font-black text-ink">繼續衝！</button>
          </div>
        </div>
      )}
    </div>
  )
}

function upsertEntry(d: AppData, e: Entry, mode: 'add' | 'replace'): AppData {
  const same = d.entries.filter((x) => x.date === e.date)
  if (!same.length) return { ...d, entries: [...d.entries, e] }
  const base = same[0]
  const merged: Entry =
    mode === 'add'
      ? { ...base, revenue: base.revenue + e.revenue, purchase: base.purchase + e.purchase }
      : { ...base, revenue: e.revenue, purchase: e.purchase }
  return {
    ...d,
    entries: [...d.entries.filter((x) => x.date !== e.date), merged],
  }
}

// ---------------- 首頁 ----------------
const STATUS = {
  red: { color: 'var(--color-loss)', name: '衝刺期', light: 'bg-loss' },
  yellow: { color: 'var(--color-warn)', name: '快打平', light: 'bg-warn' },
  green: { color: 'var(--color-gain)', name: '已打平', light: 'bg-gain' },
} as const

function Home({
  data,
  month,
  onSave,
  goSettings,
}: {
  data: AppData
  month: string
  onSave: (e: Entry, mode: 'add' | 'replace') => void
  goSettings: () => void
}) {
  const settings = settingsFor(data, month)
  const r = useMemo(() => computeRadar(settings, entriesIn(data, month)), [data, month, settings])
  const noFixed = r.fixed === 0
  return (
    <div className="space-y-4">
      {noFixed ? (
        <Card>
          <p className="text-lg font-black">先花 1 分鐘設定本月固定開銷</p>
          <p className="mt-1 text-mute">填好房租、水電、薪資，雷達才知道你要賺多少才打平。</p>
          <button onClick={goSettings} className="mt-3 h-12 w-full rounded-2xl bg-warn text-lg font-black text-ink">
            去設定
          </button>
        </Card>
      ) : (
        <RadarCard r={r} settings={settings} />
      )}
      <QuickEntry data={data} onSave={onSave} />
    </div>
  )
}

function RadarCard({ r, settings }: { r: Radar; settings: MonthSettings }) {
  const st = STATUS[r.status]
  const pct = Math.min(1, r.progress)
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const t = requestAnimationFrame(() => setShown(pct))
    return () => cancelAnimationFrame(t)
  }, [pct])

  let headline: ReactNode
  if (r.status === 'green') {
    headline = (
      <>
        本月已打平！目前已淨賺 <Big color="gain">{money(r.surplus)}</Big>
      </>
    )
  } else if (r.status === 'yellow') {
    headline = (
      <>
        快打平了！再衝最後 <Big color="warn">{money(r.revenueGap)}</Big> 就開始淨賺
      </>
    )
  } else {
    headline = (
      <>
        目前還在回本路上，離打平還差 <Big color="loss">{money(r.revenueGap)}</Big>
      </>
    )
  }

  return (
    <section
      className="rounded-3xl border-2 bg-panel p-4"
      style={{ borderColor: st.color }}
      aria-label="本月損益雷達"
      data-status={r.status}
    >
      <div className="flex items-center gap-3">
        <div className="flex gap-1.5 rounded-full bg-ink px-2.5 py-2" role="img" aria-label={`燈號：${st.name}`}>
          {(['red', 'yellow', 'green'] as const).map((k) => (
            <span
              key={k}
              className={`h-4 w-4 rounded-full ${k === r.status ? `${STATUS[k].light} ring` : 'bg-line'}`}
              style={k === r.status ? ({ '--ring': STATUS[k].color } as CSSProperties) : undefined}
            />
          ))}
        </div>
        <span className="rounded-full px-3 py-1 text-sm font-black text-ink" style={{ background: st.color }}>
          {st.name}
        </span>
        <span className="ml-auto text-sm text-mute">第 {r.recordedDays} 個營業日</span>
      </div>

      <p className="mt-3 text-xl leading-snug font-black" data-testid="headline">
        {headline}
      </p>

      {/* 打平倒數進度條 */}
      <div className="mt-4">
        <div className="mb-1 flex items-end justify-between text-sm">
          <span className="font-bold text-mute">打平進度</span>
          <span className="num text-lg font-black" style={{ color: st.color }}>
            {Math.round(r.progress * 100)}%
          </span>
        </div>
        <div
          className="relative h-7 overflow-hidden rounded-full bg-ink"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(pct * 100)}
        >
          <div
            className="h-full rounded-full transition-[width] duration-1000 ease-out"
            style={{ width: `${shown * 100}%`, background: st.color }}
          />
          <span className="absolute inset-y-0 left-[80%] w-0.5 bg-white/30" aria-hidden />
        </div>
        <div className="mt-1 flex justify-between text-xs text-mute">
          <span>毛利 {money(Math.max(0, r.gross))}</span>
          <span>固定開銷 {money(r.fixed)}</span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {r.status === 'green' ? (
          <>
            <Stat label="已超過打平" value={money(r.surplus)} tone="gain" />
            <Stat
              label="打平日"
              value={r.brokeEvenOnDay ? `第 ${r.brokeEvenOnDay} 天` : '—'}
              sub={r.daysEarly ? `比預計提早 ${r.daysEarly} 天` : undefined}
              tone="gain"
            />
            <Stat label="剩餘營業日" value={`${r.daysLeft} 天`} />
            <Stat label="目前日均營收" value={money(r.dailyAvg)} tone="rev" />
          </>
        ) : (
          <>
            <Stat label="還要再賣" value={money(r.revenueGap)} tone="loss" />
            <Stat
              label="還差幾單"
              value={r.ordersNeeded === null ? '—' : `${fmt(r.ordersNeeded)} 單`}
              sub={settings.avgTicket ? `客單價 ${money(settings.avgTicket)}` : '請設定客單價'}
            />
            <Stat
              label="照目前日均還要"
              value={r.daysNeeded === null ? '—' : `${r.daysNeeded} 天`}
              sub={r.dailyAvg ? `日均 ${money(r.dailyAvg)}` : '還沒有營業紀錄'}
              tone={r.onTrack === false ? 'loss' : undefined}
            />
            <Stat
              label={`剩 ${r.daysLeft} 個營業日`}
              value={r.requiredDaily === null ? '—' : `${money(r.requiredDaily)}/天`}
              sub="每天至少要賣"
              tone="warn"
            />
          </>
        )}
      </div>
      {r.status !== 'green' && r.onTrack === false && (
        <p className="mt-3 rounded-xl bg-loss/15 px-3 py-2 text-sm font-bold text-loss">
          照目前速度，本月營業日內打不平，需要拉高每日營收或控制進貨。
        </p>
      )}
      {r.status !== 'green' && r.onTrack === true && r.daysNeeded !== null && r.daysNeeded > 0 && (
        <p className="mt-3 rounded-xl bg-gain/10 px-3 py-2 text-sm font-bold text-gain">
          照目前速度，再 {r.daysNeeded} 個營業日就能打平，月底前還有 {r.daysLeft - r.daysNeeded} 天緩衝。
        </p>
      )}

      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
        <Mini label="本月營收" value={money(r.revenue)} tone="rev" />
        <Mini label="本月進貨" value={money(r.purchase)} tone="pur" />
        <Mini label="目前淨利" value={money(r.net)} tone={r.net >= 0 ? 'gain' : 'loss'} />
      </div>
    </section>
  )
}

type Tone = 'rev' | 'pur' | 'gain' | 'loss' | 'warn'
const TONE: Record<Tone, string> = {
  rev: 'text-rev',
  pur: 'text-pur',
  gain: 'text-gain',
  loss: 'text-loss',
  warn: 'text-warn',
}

function Big({ color, children }: { color: 'gain' | 'warn' | 'loss'; children: ReactNode }) {
  return <span className={`num whitespace-nowrap text-2xl ${TONE[color]}`}>{children}</span>
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: Tone }) {
  return (
    <div className="rounded-2xl bg-ink px-3 py-2.5">
      <p className="text-xs font-bold text-mute">{label}</p>
      <p className={`num text-xl font-black ${tone ? TONE[tone] : ''}`}>{value}</p>
      {sub && <p className="text-xs text-mute">{sub}</p>}
    </div>
  )
}

function Mini({ label, value, tone }: { label: string; value: string; tone: Tone }) {
  return (
    <div>
      <p className="text-xs text-mute">{label}</p>
      <p className={`num text-sm font-black ${TONE[tone]}`}>{value}</p>
    </div>
  )
}

function Card({ children }: { children: ReactNode }) {
  return <section className="rounded-3xl border border-line bg-panel p-4">{children}</section>
}

// ---------------- 一句話記帳 ----------------
type SpeechCtor = new () => {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start: () => void
  stop: () => void
}

function getSpeech(): SpeechCtor | null {
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

function QuickEntry({ data, onSave }: { data: AppData; onSave: (e: Entry, mode: 'add' | 'replace') => void }) {
  const [text, setText] = useState('')
  const [rev, setRev] = useState('')
  const [pur, setPur] = useState('')
  const [date, setDate] = useState(todayStr())
  const [mode, setMode] = useState<'add' | 'replace'>('add')
  const [listening, setListening] = useState(false)
  const recRef = useRef<InstanceType<SpeechCtor> | null>(null)
  const Speech = useMemo(() => getSpeech(), [])

  const applyText = (t: string) => {
    setText(t)
    const p = parseEntry(t)
    setRev(p.revenue !== null ? String(p.revenue) : '')
    setPur(p.purchase !== null ? String(p.purchase) : '')
    setDate(p.date ?? todayStr())
  }

  const existing = data.entries.find((e) => e.date === date)
  const revN = toInt(rev)
  const purN = toInt(pur)
  const canSave = revN > 0 || purN > 0

  const mic = () => {
    if (!Speech) return
    if (listening) {
      recRef.current?.stop()
      return
    }
    const rec = new Speech()
    rec.lang = 'zh-TW'
    rec.interimResults = true
    rec.continuous = false
    rec.onresult = (ev) => {
      let s = ''
      for (let i = 0; i < ev.results.length; i++) s += ev.results[i][0].transcript
      applyText(s)
    }
    rec.onend = () => setListening(false)
    rec.onerror = () => setListening(false)
    recRef.current = rec
    setListening(true)
    rec.start()
  }

  const submit = () => {
    if (!canSave) return
    onSave({ id: newId(), date, revenue: revN, purchase: purN, note: text.trim() || undefined }, mode)
    setText('')
    setRev('')
    setPur('')
    setDate(todayStr())
    setMode('add')
  }

  return (
    <section className="rounded-3xl border border-line bg-panel p-4" aria-label="一句話記帳">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-black">⚡ 30 秒一句話記帳</h2>
        <input
          type="date"
          value={date}
          max={todayStr()}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          className="rounded-lg border border-line bg-ink px-2 py-1 text-sm font-bold text-white"
          aria-label="記帳日期"
        />
      </div>
      <div className="mt-3 flex gap-2">
        <input
          value={text}
          onChange={(e) => applyText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder="例：今天營收 18500 進貨 6200"
          className="h-14 min-w-0 flex-1 rounded-2xl border-2 border-line bg-ink px-4 text-lg font-bold text-white placeholder:text-mute/70 focus:border-warn focus:outline-none"
          aria-label="一句話輸入營收與進貨"
          enterKeyHint="done"
        />
        {Speech && (
          <button
            onClick={mic}
            className={`h-14 w-14 shrink-0 rounded-2xl text-2xl ${listening ? 'ring bg-loss' : 'bg-line'}`}
            style={{ '--ring': 'var(--color-loss)' } as CSSProperties}
            aria-label={listening ? '停止語音輸入' : '語音輸入'}
          >
            🎤
          </button>
        )}
      </div>
      <p className="mt-1.5 text-xs text-mute">
        也可以說「今天賣 22000 叫貨 5500」「營收一萬八 進貨四千五」{!Speech && '；可用鍵盤上的麥克風語音輸入'}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <BigNumber label="今日營收" tone="rev" value={rev} onChange={setRev} />
        <BigNumber label="今日進貨" tone="pur" value={pur} onChange={setPur} />
      </div>

      {existing && (
        <div className="mt-3 rounded-xl bg-ink p-2 text-sm">
          <p className="px-1 text-mute">
            {mdLabel(date)} 已有紀錄：營收 <b className="text-rev">{money(existing.revenue)}</b>、進貨{' '}
            <b className="text-pur">{money(existing.purchase)}</b>
          </p>
          <div className="mt-2 grid grid-cols-2 gap-1">
            {(
              [
                ['add', '加總上去'],
                ['replace', '改成這次的數字'],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                onClick={() => setMode(k)}
                className={`h-10 rounded-lg font-bold ${mode === k ? 'bg-white text-ink' : 'bg-line text-mute'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        onClick={submit}
        disabled={!canSave}
        className="mt-3 h-14 w-full rounded-2xl bg-gain text-xl font-black text-ink transition active:scale-[.98] disabled:bg-line disabled:text-mute"
      >
        記下來 {canSave && `· 毛利 ${money(revN - purN)}`}
      </button>
    </section>
  )
}

function toInt(s: string) {
  const n = Number(String(s).replace(/[^\d]/g, ''))
  return Number.isFinite(n) ? n : 0
}

function BigNumber({
  label,
  tone,
  value,
  onChange,
}: {
  label: string
  tone: 'rev' | 'pur'
  value: string
  onChange: (v: string) => void
}) {
  const shown = value === '' ? '' : fmt(toInt(value))
  return (
    <label className="block rounded-2xl bg-ink px-3 py-2">
      <span className={`text-xs font-bold ${TONE[tone]}`}>{label}</span>
      <div className="flex items-baseline gap-1">
        <span className={`text-lg font-black ${TONE[tone]}`}>$</span>
        <input
          inputMode="numeric"
          value={shown}
          placeholder="0"
          onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ''))}
          className={`num w-full min-w-0 bg-transparent text-2xl font-black focus:outline-none ${TONE[tone]} placeholder:text-line`}
          aria-label={label}
        />
      </div>
    </label>
  )
}

// ---------------- 每日紀錄 ----------------
function Records({
  data,
  update,
  toast,
}: {
  data: AppData
  update: (fn: (d: AppData) => AppData) => void
  toast: (s: string) => void
}) {
  const cur = todayStr().slice(0, 7)
  const [month, setMonth] = useState(cur)
  const [editing, setEditing] = useState<Entry | null>(null)
  const settings = settingsFor(data, month)
  const r = useMemo(() => computeRadar(settings, entriesIn(data, month)), [data, month, settings])
  const isPast = month < cur
  const earliest = data.entries.reduce((m, e) => (monthKey(e.date) < m ? monthKey(e.date) : m), cur)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-2xl bg-panel p-1.5">
        <button
          className="h-11 w-12 rounded-xl bg-ink text-xl font-black disabled:opacity-30"
          onClick={() => setMonth(shiftMonth(month, -1))}
          disabled={month <= earliest}
          aria-label="上個月"
        >
          ‹
        </button>
        <span className="text-lg font-black">{monthLabel(month)}</span>
        <button
          className="h-11 w-12 rounded-xl bg-ink text-xl font-black disabled:opacity-30"
          onClick={() => setMonth(shiftMonth(month, 1))}
          disabled={month >= cur}
          aria-label="下個月"
        >
          ›
        </button>
      </div>

      <Card>
        <div className="flex items-center justify-between">
          <p className="font-black">{isPast ? '月結果' : '本月到目前'}</p>
          {r.hasData && r.fixed > 0 && (
            <span
              className={`rounded-full px-3 py-1 text-sm font-black text-ink ${
                r.status === 'green' ? 'bg-gain' : isPast ? 'bg-loss' : r.status === 'yellow' ? 'bg-warn' : 'bg-loss'
              }`}
            >
              {r.status === 'green' ? '✓ 已打平' : isPast ? '✗ 未打平' : STATUS[r.status].name}
            </span>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Stat label="營收" value={money(r.revenue)} tone="rev" />
          <Stat label="進貨" value={money(r.purchase)} tone="pur" />
          <Stat label="固定開銷" value={money(r.fixed)} />
          <Stat label={isPast ? '實際淨利' : '目前淨利'} value={money(r.net)} tone={r.net >= 0 ? 'gain' : 'loss'} />
        </div>
        {settings.mode === 'margin' && (
          <p className="mt-2 text-xs text-mute">以預估毛利率 {settings.marginPct}% 計算毛利</p>
        )}
      </Card>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-black">每日明細</h2>
        <button
          className="h-10 rounded-xl bg-line px-4 font-bold"
          onClick={() =>
            setEditing({
              id: '',
              date: month === cur ? todayStr() : `${month}-01`,
              revenue: 0,
              purchase: 0,
            })
          }
        >
          ＋ 補記一天
        </button>
      </div>

      {r.rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-mute">這個月還沒有紀錄</p>
      ) : (
        <ul className="overflow-hidden rounded-2xl border border-line">
          <li className="grid grid-cols-[4.6rem_1fr_1fr_1.15fr] gap-1 bg-panel px-3 py-2 text-xs font-bold text-mute">
            <span>日期</span>
            <span className="text-right">營收</span>
            <span className="text-right">進貨</span>
            <span className="text-right">累計損益</span>
          </li>
          {[...r.rows].reverse().map((row) => {
            const e = data.entries.find((x) => x.id === row.ids[0])!
            return (
              <li key={row.date} className="border-t border-line">
                <button
                  className="grid w-full grid-cols-[4.6rem_1fr_1fr_1.15fr] items-center gap-1 px-3 py-3 text-left active:bg-panel"
                  onClick={() => setEditing({ ...e, revenue: row.revenue, purchase: row.purchase })}
                  aria-label={`編輯 ${mdLabel(row.date)}`}
                >
                  <span className="text-sm font-bold">{mdLabel(row.date)}</span>
                  <span className="num text-right font-bold text-rev">{fmt(row.revenue)}</span>
                  <span className="num text-right font-bold text-pur">{fmt(row.purchase)}</span>
                  <span className={`num text-right font-black ${row.cumNet >= 0 ? 'text-gain' : 'text-loss'}`}>
                    {row.cumNet >= 0 ? '+' : ''}
                    {fmt(row.cumNet)}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-center text-xs text-mute">點一列可以編輯或刪除；累計損益從「−固定開銷」起算</p>

      {editing && (
        <EditSheet
          entry={editing}
          onClose={() => setEditing(null)}
          onSave={(e) => {
            update((d) => {
              const others = d.entries.filter((x) => x.date !== e.date && x.id !== e.id)
              return { ...d, entries: [...others, { ...e, id: e.id || newId() }] }
            })
            setMonth(monthKey(e.date))
            setEditing(null)
            toast(`已更新 ${mdLabel(e.date)}`)
          }}
          onDelete={
            editing.id
              ? () => {
                  const date = editing.date
                  update((d) => ({ ...d, entries: d.entries.filter((x) => x.date !== date) }))
                  setEditing(null)
                  toast(`已刪除 ${mdLabel(date)}`)
                }
              : undefined
          }
        />
      )}
    </div>
  )
}

function EditSheet({
  entry,
  onClose,
  onSave,
  onDelete,
}: {
  entry: Entry
  onClose: () => void
  onSave: (e: Entry) => void
  onDelete?: () => void
}) {
  const [date, setDate] = useState(entry.date)
  const [rev, setRev] = useState(entry.revenue ? String(entry.revenue) : '')
  const [pur, setPur] = useState(entry.purchase ? String(entry.purchase) : '')
  const [confirmDel, setConfirmDel] = useState(false)
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60" onClick={onClose}>
      <div
        className="pop w-full max-w-[480px] rounded-t-3xl border-t border-line bg-panel p-4 pb-[max(env(safe-area-inset-bottom),16px)]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="編輯紀錄"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black">{entry.id ? '編輯紀錄' : '補記一天'}</h3>
          <button onClick={onClose} className="h-10 w-10 rounded-full bg-ink text-xl" aria-label="關閉">
            ×
          </button>
        </div>
        <label className="mt-3 block text-sm font-bold text-mute">
          日期
          <input
            type="date"
            value={date}
            max={todayStr()}
            disabled={Boolean(entry.id)}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="mt-1 block h-12 w-full rounded-xl border border-line bg-ink px-3 text-lg font-bold text-white disabled:opacity-60"
          />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <BigNumber label="營收" tone="rev" value={rev} onChange={setRev} />
          <BigNumber label="進貨" tone="pur" value={pur} onChange={setPur} />
        </div>
        <button
          className="mt-4 h-14 w-full rounded-2xl bg-gain text-xl font-black text-ink"
          onClick={() => onSave({ ...entry, date, revenue: toInt(rev), purchase: toInt(pur) })}
        >
          儲存
        </button>
        {onDelete &&
          (confirmDel ? (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button className="h-12 rounded-2xl bg-line font-bold" onClick={() => setConfirmDel(false)}>
                取消
              </button>
              <button className="h-12 rounded-2xl bg-loss font-black text-ink" onClick={onDelete}>
                確定刪除這天
              </button>
            </div>
          ) : (
            <button className="mt-2 h-12 w-full rounded-2xl font-bold text-loss" onClick={() => setConfirmDel(true)}>
              刪除這天的紀錄
            </button>
          ))}
      </div>
    </div>
  )
}

// ---------------- 設定 ----------------
function Settings({
  data,
  month,
  update,
  toast,
  replaceAll,
  done,
}: {
  data: AppData
  month: string
  update: (fn: (d: AppData) => AppData) => void
  toast: (s: string) => void
  replaceAll: (d: AppData) => void
  done: () => void
}) {
  const s = settingsFor(data, month)
  const set = (patch: Partial<MonthSettings>) =>
    update((d) => ({ ...d, sample: false, months: { ...d.months, [month]: { ...settingsFor(d, month), ...patch } } }))
  const fileRef = useRef<HTMLInputElement>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const total = fixedTotal(s)

  const download = (name: string, text: string, type: string) => {
    const url = URL.createObjectURL(new Blob([text], { type }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const onFile = async (f: File) => {
    try {
      const text = await f.text()
      if (/\.json$/i.test(f.name) || text.trim().startsWith('{')) {
        replaceAll(fromJSON(text))
        toast('已從 JSON 還原全部資料')
      } else {
        const rows = fromCSV(text)
        const dates = new Set(rows.map((x) => x.date))
        update((d) => ({ ...d, sample: false, entries: [...d.entries.filter((x) => !dates.has(x.date)), ...rows] }))
        toast(`已匯入 ${rows.length} 天的紀錄`)
      }
    } catch (err) {
      toast(err instanceof Error ? `匯入失敗：${err.message}` : '匯入失敗')
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-lg font-black">{monthLabel(month)}固定開銷</h2>
        <p className="mt-0.5 text-sm text-mute">每個月不管有沒有開店都要付的錢。下個月會自動沿用。</p>
        <label className="mt-3 block text-sm font-bold text-mute">
          店名（選填）
          <input
            value={data.shopName}
            maxLength={40}
            onChange={(e) => update((d) => ({ ...d, shopName: e.target.value }))}
            placeholder="我的小店"
            className="mt-1 block h-12 w-full rounded-xl border border-line bg-ink px-3 text-lg font-bold text-white"
          />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <MoneyField label="房租" value={s.rent} onChange={(v) => set({ rent: v })} />
          <MoneyField label="水電瓦斯" value={s.utilities} onChange={(v) => set({ utilities: v })} />
          <MoneyField label="人事薪資" value={s.payroll} onChange={(v) => set({ payroll: v })} />
          <MoneyField label="其他固定支出" value={s.otherFixed} onChange={(v) => set({ otherFixed: v })} />
        </div>
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-ink px-4 py-3">
          <span className="font-bold">本月固定開銷</span>
          <span className="num text-2xl font-black text-warn" data-testid="fixed-total">
            {money(total)}
          </span>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-black">怎麼算毛利？</h2>
        <div className="mt-3 grid gap-2">
          {(
            [
              ['margin', '營收 × 毛利率 − 固定開銷', '沒空記進貨？只要記營收，用預估毛利率推算'],
              ['actual', '實際營收 − 實際進貨 − 固定開銷', '每天記進貨金額，算出最真實的淨利'],
            ] as const
          ).map(([k, t, d]) => (
            <button
              key={k}
              onClick={() => set({ mode: k })}
              className={`rounded-2xl border-2 p-3 text-left ${
                s.mode === k ? 'border-warn bg-warn/10' : 'border-line bg-ink'
              }`}
              aria-pressed={s.mode === k}
            >
              <p className="font-black">
                {s.mode === k ? '● ' : '○ '}
                {t}
              </p>
              <p className="text-sm text-mute">{d}</p>
            </button>
          ))}
        </div>
        <label className="mt-3 block text-sm font-bold text-mute">
          預估毛利率（%）{s.mode === 'actual' && '— 尚未記帳時用來推估'}
          <div className="mt-1 flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              value={s.marginPct}
              onChange={(e) => set({ marginPct: Number(e.target.value) })}
              className="flex-1 accent-[#ffc531]"
              aria-label="預估毛利率滑桿"
            />
            <input
              inputMode="numeric"
              value={s.marginPct}
              onChange={(e) => set({ marginPct: Math.min(100, toInt(e.target.value)) })}
              className="num h-12 w-20 rounded-xl border border-line bg-ink text-center text-xl font-black text-white"
              aria-label="預估毛利率"
            />
          </div>
        </label>
      </Card>

      <Card>
        <h2 className="text-lg font-black">換算「還差幾單、幾天」</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <MoneyField label="平均客單價" value={s.avgTicket} onChange={(v) => set({ avgTicket: v })} />
          <MoneyField
            label="本月預計營業天數"
            value={s.openDays}
            prefix=""
            suffix="天"
            onChange={(v) => set({ openDays: Math.min(31, v) })}
          />
        </div>
        <button onClick={done} className="mt-4 h-14 w-full rounded-2xl bg-warn text-xl font-black text-ink">
          完成，開始看雷達
        </button>
      </Card>

      <Card>
        <h2 className="text-lg font-black">備份與還原</h2>
        <p className="mt-0.5 text-sm text-mute">資料只存在這支手機，換手機或清除瀏覽器前請先匯出。</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            className="h-12 rounded-xl bg-line font-bold"
            onClick={() => download(`boss-radar-backup-${todayStr()}.json`, toJSON(data), 'application/json')}
          >
            匯出 JSON（完整）
          </button>
          <button
            className="h-12 rounded-xl bg-line font-bold"
            onClick={() => download(`boss-radar-daily-${todayStr()}.csv`, toCSV(data), 'text/csv;charset=utf-8')}
          >
            匯出 CSV（Excel）
          </button>
        </div>
        <button className="mt-2 h-12 w-full rounded-xl border border-line font-bold" onClick={() => fileRef.current?.click()}>
          匯入備份（JSON 或 CSV）
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.csv,application/json,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void onFile(f)
            e.target.value = ''
          }}
        />
        <p className="mt-2 text-xs text-mute">JSON 會取代全部資料；CSV（date,revenue,purchase）會覆蓋相同日期的紀錄。</p>
      </Card>

      <Card>
        {confirmClear ? (
          <div className="grid grid-cols-2 gap-2">
            <button className="h-12 rounded-xl bg-line font-bold" onClick={() => setConfirmClear(false)}>
              取消
            </button>
            <button
              className="h-12 rounded-xl bg-loss font-black text-ink"
              onClick={() => {
                replaceAll(emptyData())
              }}
            >
              確定清除全部
            </button>
          </div>
        ) : (
          <button className="h-12 w-full rounded-xl font-bold text-loss" onClick={() => setConfirmClear(true)}>
            清除這支手機上的全部資料
          </button>
        )}
      </Card>
      <p className="pb-2 text-center text-xs text-mute">免登入・不上傳・資料只存在本機</p>
    </div>
  )
}

function MoneyField({
  label,
  value,
  onChange,
  prefix = '$',
  suffix,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  prefix?: string
  suffix?: string
}) {
  return (
    <label className="block rounded-2xl bg-ink px-3 py-2">
      <span className="text-xs font-bold text-mute">{label}</span>
      <div className="flex items-baseline gap-1">
        {prefix && <span className="font-black text-mute">{prefix}</span>}
        <input
          inputMode="numeric"
          value={value ? fmt(value) : ''}
          placeholder="0"
          onChange={(e) => onChange(toInt(e.target.value))}
          className="num w-full min-w-0 bg-transparent text-xl font-black text-white placeholder:text-line focus:outline-none"
          aria-label={label}
        />
        {suffix && <span className="font-bold text-mute">{suffix}</span>}
      </div>
    </label>
  )
}

// ---------------- 首次開啟 ----------------
function Onboarding({ onSample, onEmpty }: { onSample: () => void; onEmpty: () => void }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center px-5 py-10">
      <img src="/icon.svg" alt="" className="h-20 w-20" />
      <p className="mt-5 text-sm font-black tracking-widest text-warn">小老闆的月底雷達</p>
      <h1 className="mt-1 text-3xl leading-tight font-black">
        這個月
        <br />
        到底賺了沒？
      </h1>
      <p className="mt-3 text-lg text-mute">每天說一句「營收多少、進貨多少」，雷達馬上告訴你離打平還差多少錢、幾單、幾天。</p>
      <ul className="mt-5 space-y-2 text-base font-bold">
        <li>🔴🟡🟢 三色燈號，一眼看懂賺賠</li>
        <li>⚡ 30 秒一句話記帳，支援「一萬八」</li>
        <li>🔒 免登入，資料只存在你的手機</li>
      </ul>
      <button onClick={onSample} className="mt-8 h-16 w-full rounded-2xl bg-warn text-xl font-black text-ink active:scale-[.98]">
        載入範例小店資料體驗
      </button>
      <button
        onClick={onEmpty}
        className="mt-3 h-14 w-full rounded-2xl border-2 border-line text-lg font-black active:scale-[.98]"
      >
        清空範例開始記我的店
      </button>
    </div>
  )
}

/** 決定性的偽亂數（render 保持純函式） */
const rand = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
  return x - Math.floor(x)
}

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        left: rand(i, 1) * 100,
        dx: (rand(i, 2) - 0.5) * 160,
        t: 1.6 + rand(i, 3) * 1.6,
        delay: rand(i, 4) * 0.4,
        color: ['#22e08a', '#ffc531', '#38bdf8', '#ff5470', '#ffffff'][i % 5],
      })),
    [],
  )
  return (
    <div aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti"
          style={
            {
              left: `${p.left}%`,
              background: p.color,
              animationDelay: `${p.delay}s`,
              '--dx': `${p.dx}px`,
              '--t': `${p.t}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}

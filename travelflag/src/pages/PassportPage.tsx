import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  Anchor, Award, Building, Building2, CalendarDays, Castle, Church, Compass, Crown, Earth, Flag, Flame, Footprints, Gem, Globe, Heart, House, Landmark, Loader2,
  Map as MapIcon, MapPin, MapPinned, Medal, Moon, Mountain, NotebookPen, Palette, Plane, Repeat, Rocket, Route, Share2, Ship, Smile, Snowflake, Sparkle, Sparkles,
  Star, Sun, Sunrise, Target, Tent, TreePalm, TreePine, Trophy, Waves, Zap, type LucideIcon,
} from 'lucide-react'

const ICONS: Record<string, LucideIcon> = {
  Anchor, Award, Building, Building2, CalendarDays, Castle, Church, Compass, Crown, Earth, Flag, Flame, Footprints, Gem, Globe, Heart, House, Landmark, Map: MapIcon,
  MapPin, MapPinned, Medal, Moon, Mountain, NotebookPen, Palette, Plane, Repeat, Rocket, Route, Ship, Smile, Snowflake, Sparkle, Sparkles, Star, Sun, Sunrise,
  Target, Tent, TreePalm, TreePine, Trophy, Waves, Zap,
}
import { useData } from '../hooks/useData'
import FlagImage from '../components/FlagImage'
import { ACHIEVEMENTS, CONTINENTS, GROUPS, computeStats, type AchievementGroup } from '../stats/passport'
import { JP_PREFS, TW_COUNTIES, jpZh } from '../stats/regions'
import { renderCard, shareOrDownload } from '../share/card'
import { useApp } from '../store/app'
import { FootprintMap, PhotosTab, TimelineTab } from '../components/PassportExtras'

type Tab = 'overview' | 'year' | 'photos' | 'tw' | 'jp' | 'list'

export default function PassportPage() {
  const { visits, flags, flagMap, assets } = useData()
  const s = useMemo(() => computeStats(visits), [visits])
  const [tab, setTab] = useState<Tab>('overview')
  const [busy, setBusy] = useState<string | null>(null)
  const [group, setGroup] = useState<AchievementGroup | 'all' | 'done' | 'next'>('all')
  const prog = useMemo(() => ACHIEVEMENTS.map((a) => ({ a, p: a.progress(s) })), [s])
  const doneCount = prog.filter(({ p }) => p[0] >= p[1]).length
  const shown = prog.filter(({ a, p }) => {
    if (group === 'all') return true
    if (group === 'done') return p[0] >= p[1]
    if (group === 'next') return p[0] < p[1] && p[0] > 0
    return a.group === group
  })
  const nav = useNavigate()
  const notify = useApp((x) => x.notify)
  const flag = flags.find((f) => f.isDefault) ?? flags[0]

  const share = async (ratio: '9:16' | '1:1') => {
    if (!flag) return notify('請先設計一面旗幟', 'error')
    setBusy(ratio)
    try {
      await document.fonts?.ready
      const last = visits[0]
      const c = await renderCard({ ratio, flag: flag.design, assets, stats: s, highlight: last ? { name: last.attractionName, date: last.localDate, country: last.countryName } : undefined })
      const r = await shareOrDownload(c, `travelflag-${ratio === '9:16' ? 'story' : 'post'}.png`)
      if (r === 'downloaded') notify('分享卡已下載', 'ok')
    } catch (e) {
      notify('分享卡產生失敗：' + (e as Error).message, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <main className="page">
      <h1 className="text-2xl font-black text-ocean">旅遊成就</h1>
      <section className="mt-4 overflow-hidden rounded-3xl bg-gradient-to-br from-ocean to-forest p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          {flag && <FlagImage design={flag.design} assets={assets} className="h-16 w-20 object-contain" />}
          <div>
            <p className="text-xs tracking-widest text-gold">TRAVELFLAG PASSPORT</p>
            <p className="text-lg font-extrabold">我的旅行足跡</p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-4 gap-2 text-center" aria-label="足跡統計">
          {[
            ['插旗', s.total],
            ['國家', s.countries.length],
            ['城市', s.cities.length],
            ['旅行', s.trips],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-white/10 py-2">
              <dd className="text-2xl font-black">{v}</dd>
              <dt className="text-[11px] text-white/75">{k}</dt>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[11px] text-white/70">
          GPS 抵達 {s.gps} 次・手動補登 {s.manual} 次{s.firstAt && `・第一次插旗 ${new Date(s.firstAt).toLocaleDateString('zh-TW')}`}
        </p>
      </section>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn btn-ghost" onClick={() => share('9:16')} disabled={!!busy}>
          {busy === '9:16' ? <Loader2 className="animate-spin" size={16} /> : <Share2 size={16} />} 限時動態 9:16
        </button>
        <button className="btn btn-ghost" onClick={() => share('1:1')} disabled={!!busy}>
          {busy === '1:1' ? <Loader2 className="animate-spin" size={16} /> : <Share2 size={16} />} 貼文 1:1
        </button>
      </div>

      <div className="seg mt-5" role="tablist">
        {(
          [
            ['overview', '成就'],
            ['year', '年度'],
            ['photos', '照片'],
            ['tw', '台灣'],
            ['jp', '日本'],
            ['list', '紀錄'],
          ] as [Tab, string][]
        ).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'year' && <TimelineTab visits={visits} stats={s} />}
      {tab === 'photos' && <PhotosTab visits={visits} />}
      {tab === 'overview' && (
        <>
          {visits.length > 0 && <FootprintMap visits={visits} onOpenGlobe={() => nav('/')} />}
          <section className="card mt-3 p-4">
            <h2 className="font-bold text-ocean">五大洲</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CONTINENTS.map((c) => (
                <span key={c.code} className={`rounded-full px-3 py-1 text-sm font-semibold ${s.continents.includes(c.code) ? 'bg-forest text-white' : 'bg-black/5 text-muted'}`}>
                  {c.label}
                </span>
              ))}
            </div>
            {s.byCountry.length > 0 && (
              <>
                <h2 className="mt-4 font-bold text-ocean">國家</h2>
                <ul className="mt-1 text-sm">
                  {s.byCountry.map((c) => (
                    <li key={c.code} className="flex justify-between border-b border-black/5 py-1.5">
                      <span>{c.name}</span>
                      <span className="font-bold text-forest">{c.count} 面旗</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
          <section className="mt-4" aria-labelledby="ach-title">
            <div className="flex items-end justify-between">
              <h2 id="ach-title" className="text-lg font-black text-ocean">
                成就里程碑
              </h2>
              <p className="text-sm font-bold text-forest" aria-label={`已解鎖 ${doneCount} 個，共 ${ACHIEVEMENTS.length} 個`}>
                已解鎖 {doneCount} / {ACHIEVEMENTS.length}
              </p>
            </div>
            <div className="mt-1 h-2 rounded-full bg-black/5">
              <div className="h-full rounded-full bg-gold" style={{ width: `${(doneCount / ACHIEVEMENTS.length) * 100}%` }} />
            </div>
            <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1" role="tablist" aria-label="成就分類">
              {(
                [
                  ['all', '全部'],
                  ['done', '已解鎖'],
                  ['next', '進行中'],
                  ...GROUPS.map((g) => [g, g]),
                ] as [typeof group, string][]
              ).map(([k, label]) => (
                <button key={k} aria-pressed={group === k} onClick={() => setGroup(k)} className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${group === k ? 'bg-ocean text-white' : 'bg-black/5 text-ink'}`}>
                  {label}
                </button>
              ))}
            </div>
          </section>
          {!shown.length && <p className="card mt-3 p-4 text-sm text-muted">{group === 'done' ? '還沒有解鎖的成就，去插第一面旗吧！' : '目前沒有進行中的成就。'}</p>}
          <ul className="mt-3 grid grid-cols-2 gap-2">
            {shown.map(({ a, p }) => {
              const [x, y] = p
              const done = x >= y
              const Icon = ICONS[a.icon] ?? Award
              return (
                <li key={a.id} className={`card p-3 ${done ? '' : 'opacity-70'}`}>
                  <span className={`grid h-10 w-10 place-items-center rounded-full ${done ? 'bg-gold text-white' : 'bg-black/5 text-muted'}`}>
                    <Icon size={20} />
                  </span>
                  <p className="mt-2 text-sm font-extrabold text-ocean">{a.title}</p>
                  <p className="text-[11px] text-muted">{a.desc}</p>
                  <div className="mt-2 h-1.5 rounded-full bg-black/5" role="progressbar" aria-valuemin={0} aria-valuemax={y} aria-valuenow={x} aria-label={a.title}>
                    <div className={`h-full rounded-full ${done ? 'bg-gold' : 'bg-forest'}`} style={{ width: `${(x / y) * 100}%` }} />
                  </div>
                  <p className="mt-1 text-right text-[11px] font-bold text-muted">
                    {x} / {y}
                  </p>
                </li>
              )
            })}
          </ul>
        </>
      )}

      {tab === 'tw' && <RegionGrid title={`台灣縣市 ${s.tw.length} / 22`} all={TW_COUNTIES} done={s.tw} label={(x) => x} />}
      {tab === 'jp' && <RegionGrid title={`日本都道府縣 ${s.jp.length} / 47`} all={JP_PREFS} done={s.jp} label={jpZh} />}
      {tab === 'list' && (
        <ul className="mt-3 space-y-2">
          {!visits.length && <li className="card p-4 text-sm text-muted">還沒有插旗紀錄。</li>}
          {visits.map((v) => (
            <li key={v.id}>
              <button className="card flex w-full items-center gap-3 p-3 text-left" onClick={() => nav(`/visit/${v.id}`)}>
                {flagMap[v.flagId] && <FlagImage design={flagMap[v.flagId].design} assets={assets} className="h-10 w-12 shrink-0 object-contain" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold text-ocean">{v.attractionName}</span>
                  <span className="block text-xs text-muted">
                    {[v.countryName, v.adminRegion].filter(Boolean).join('・')}・{v.localDate}
                  </span>
                </span>
                <span className={`chip ${v.visitType === 'gps' ? '' : '!bg-black/5 !text-muted'}`}>{v.visitType === 'gps' ? 'GPS' : '補登'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

function RegionGrid({ title, all, done, label }: { title: string; all: string[]; done: string[]; label: (x: string) => string }) {
  return (
    <section className="card mt-3 p-4">
      <h2 className="font-bold text-ocean">{title}</h2>
      <ul className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
        {all.map((r) => (
          <li key={r} className={`rounded-xl px-2 py-2 text-center text-[13px] font-semibold ${done.includes(r) ? 'bg-forest text-white' : 'bg-black/[.04] text-muted'}`}>
            {label(r)}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] text-muted">縣市依 Wikidata 的行政區資料判斷；資料不完整的景點可能無法對應到縣市。</p>
    </section>
  )
}

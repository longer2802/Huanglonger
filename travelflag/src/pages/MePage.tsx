import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Cloud, CloudOff, Download, Heart, Upload, History, LogIn, LogOut, Mail, Plus, Settings, Shield, Trash2 } from 'lucide-react'
import { useApp } from '../store/app'
import { useData, refreshData } from '../hooks/useData'
import FlagImage from '../components/FlagImage'
import SimPanel from '../components/SimPanel'
import { authErrorText, firebaseConfigured, resetPassword, signInEmail, signInGoogle, signOutUser } from '../lib/firebase'
import { guestCount, migrateGuest, pendingCount } from '../lib/sync'
import { listFavorites, listHistory } from '../lib/repo'
import { applyImport, backupFileName, makeBackup, parseBackup, planImport, type ImportPlan } from '../data/backup'
import { getKV, setKV } from '../lib/db'
import { deleteSpace, space } from '../lib/db'
import { downloadBlob } from '../share/card'
import { GUIDE_LANGS, type Favorite, type GuideHistory } from '../lib/types'
import { RADII } from '../services/arrival'
import { LENGTHS } from '../services/guide'
import { PROVIDERS } from '../services/tiles'

export default function MePage() {
  const s = useApp()
  const nav = useNavigate()
  const { flags, assets } = useData()
  const [favs, setFavs] = useState<Favorite[]>([])
  const [hist, setHist] = useState<GuideHistory[]>([])
  const [pending, setPending] = useState(0)
  const [guestN, setGuestN] = useState(0)

  useEffect(() => {
    void listFavorites().then(setFavs)
    void listHistory().then(setHist)
    void pendingCount().then(setPending)
    if (s.user) void guestCount().then(setGuestN)
  }, [s.user, s.syncState, flags])

  const [lastBackup, setLastBackup] = useState<number | undefined>()
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  useEffect(() => {
    void getKV<number>('lastBackupAt').then(setLastBackup)
  }, [])
  const exportJSON = async () => {
    const data = await makeBackup()
    downloadBlob(new Blob([JSON.stringify(data)], { type: 'application/json' }), backupFileName())
    const now = Date.now()
    await setKV('lastBackupAt', now)
    setLastBackup(now)
    s.notify(`已匯出 ${data.visits.filter((v) => !v.deleted).length} 筆紀錄、${(data.photos ?? []).length} 張照片`, 'ok')
  }
  const pickBackup = async (file: File | undefined) => {
    if (!file) return
    try {
      if (file.size > 300 * 1024 * 1024) throw new Error('檔案太大')
      setPlan(await planImport(parseBackup(await file.text())))
    } catch (e) {
      s.notify('無法讀取備份：' + (e as Error).message, 'error')
    }
  }
  const doImport = async () => {
    if (!plan) return
    try {
      const n = await applyImport(plan)
      setPlan(null)
      refreshData()
      s.notify(`已還原 ${n} 筆旅行紀錄`, 'ok')
    } catch (e) {
      s.notify('還原失敗，資料未變更：' + (e as Error).message, 'error')
    }
  }
  const wipe = async () => {
    const which = space()
    const label = which === 'sim' ? '模擬測試資料' : which === 'guest' ? '這台裝置上的訪客資料' : '這台裝置上的本機副本（雲端資料不受影響）'
    if (!confirm(`確定刪除${label}？此動作無法復原。\n\n建議先按「匯出備份」保存一份。`)) return
    await deleteSpace(which)
    refreshData()
    s.notify('已刪除', 'ok')
  }

  return (
    <main className="page" style={s.simSpot ? { paddingTop: 'calc(var(--safe-t) + 40px)' } : undefined}>
      <h1 className="text-2xl font-black text-ocean">個人設定</h1>

      <Account guestN={guestN} onMigrated={() => setGuestN(0)} pending={pending} />

      <section className="card mt-3 p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-ocean">我的旗幟</h2>
          <button className="flex items-center gap-1 text-sm font-semibold text-forest" onClick={() => nav('/designer')}>
            <Plus size={16} /> 新旗幟
          </button>
        </div>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {flags.map((f) => (
            <button key={f.id} onClick={() => nav(`/designer/${f.id}`)} className="shrink-0 rounded-2xl bg-black/[.03] p-1.5 text-center">
              <FlagImage design={f.design} assets={assets} className="h-16 w-20 object-contain" alt={f.name} />
              <span className="block max-w-20 truncate text-[11px] font-semibold text-ocean">
                {f.isDefault && '★ '}
                {f.name}
              </span>
            </button>
          ))}
          {!flags.length && <p className="text-sm text-muted">還沒有旗幟，第一次插旗時會自動建立一面。</p>}
        </div>
      </section>

      <section className="card mt-3 p-4">
        <h2 className="flex items-center gap-2 font-bold text-ocean">
          <Settings size={18} /> 設定
        </h2>
        <p className="mt-3 mb-1 text-xs font-bold text-muted">景點偵測範圍</p>
        <div className="seg">
          {RADII.map((r) => (
            <button key={r} aria-pressed={s.settings.radius === r} onClick={() => s.setSettings({ radius: r })}>
              {r >= 1000 ? `${r / 1000}km` : `${r}m`}
            </button>
          ))}
        </div>
        <p className="mt-3 mb-1 text-xs font-bold text-muted">預設導覽語言</p>
        <div className="seg">
          {GUIDE_LANGS.map((l) => (
            <button key={l.code} aria-pressed={s.settings.guideLang === l.code} onClick={() => s.setSettings({ guideLang: l.code })}>
              {l.label}
            </button>
          ))}
        </div>
        <p className="mt-3 mb-1 text-xs font-bold text-muted">預設導覽長度</p>
        <div className="seg">
          {LENGTHS.map((l) => (
            <button key={l.key} aria-pressed={s.settings.guideLength === l.key} onClick={() => s.setSettings({ guideLength: l.key })}>
              {l.label}
            </button>
          ))}
        </div>
        <label className="mt-4 flex items-center justify-between gap-3">
          <span>
            <span className="block text-sm font-bold text-ocean">省電定位</span>
            <span className="block text-xs text-muted">降低定位頻率與精準度，比較省電</span>
          </span>
          <input type="checkbox" checked={s.settings.batterySaver} onChange={(e) => s.setSettings({ batterySaver: e.target.checked })} className="h-6 w-6 accent-forest" />
        </label>
        <p className="mt-3 text-xs text-muted">介面語言：繁體中文（英文、日文介面規劃中）</p>
      </section>

      {favs.length > 0 && (
        <section className="card mt-3 p-4">
          <h2 className="flex items-center gap-2 font-bold text-ocean">
            <Heart size={18} /> 收藏的景點
          </h2>
          <ul className="mt-2 divide-y divide-black/5 text-sm">
            {favs.map((f) => (
              <li key={f.id} className="flex items-center justify-between py-2">
                <span className="font-semibold text-ocean">{f.title}</span>
                {f.sourceUrl && (
                  <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-forest underline">
                    維基百科
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {hist.length > 0 && (
        <section className="card mt-3 p-4">
          <h2 className="flex items-center gap-2 font-bold text-ocean">
            <History size={18} /> 最近聽過的導覽
          </h2>
          <ul className="mt-2 divide-y divide-black/5 text-sm">
            {hist.slice(0, 10).map((h) => (
              <li key={h.id} className="flex justify-between py-2">
                <span className="text-ocean">{h.title}</span>
                <span className="text-xs text-muted">{new Date(h.listenedAt).toLocaleDateString('zh-TW')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card mt-3 p-4">
        <h2 className="flex items-center gap-2 font-bold text-ocean">
          <Shield size={18} /> 資料與隱私
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-muted">
          <li>只在你按下「確認插旗」時才儲存景點紀錄；不記錄移動軌跡。</li>
          <li>查詢附近景點時，送給維基百科的座標會四捨五入到約 100 公尺。</li>
          <li>{firebaseConfigured ? '登入後資料存在你的 Firebase 帳號空間，只有你本人可以讀寫。' : '目前是本機模式：沒有雲端帳號，資料不會上傳到任何伺服器。'}</li>
          <li>照片、自建地標與大型圖片只存在這台裝置，不會上傳。</li>
          <li>GPS 只代表裝置回報的位置，不作為身分或到訪證明。</li>
        </ul>
        <p className="mt-3 rounded-xl bg-sunset/10 p-2.5 text-xs leading-relaxed text-ocean">
          資料存在這台裝置的瀏覽器裡。清除瀏覽器資料、刪除主畫面 App 或更換手機時可能遺失，請定期匯出備份（含照片、旗幟與自建地標）。
          <br />
          上次備份：{lastBackup ? new Date(lastBackup).toLocaleString('zh-TW') : '尚未備份'}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="btn btn-ghost text-sm" onClick={exportJSON}>
            <Download size={16} /> 匯出備份
          </button>
          <label className="btn btn-ghost cursor-pointer text-sm">
            <Upload size={16} /> 匯入還原
            <input type="file" accept="application/json,.json" className="sr-only" aria-label="選擇備份檔" onChange={(e) => { void pickBackup(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          <button className="btn btn-ghost col-span-2 text-sm text-red-700" onClick={wipe}>
            <Trash2 size={16} /> 刪除本機資料
          </button>
        </div>
        {plan && (
          <div className="mt-3 rounded-xl border border-forest/30 bg-forest/5 p-3 text-sm" role="dialog" aria-label="確認還原">
            <p className="font-bold text-ocean">確認還原備份</p>
            <ul className="mt-1 list-disc pl-5 text-xs text-ocean">
              <li>新增或更新旅行紀錄 {plan.add.visits.length} 筆、旗幟 {plan.add.flags.length} 面、照片 {plan.add.photos.length} 張、自建地標 {plan.add.places.length} 個</li>
              <li>重複（同一天同一景點）略過 {plan.duplicates} 筆</li>
              <li>已存在且相同或較新，保留現有 {plan.unchanged} 筆</li>
            </ul>
            <p className="mt-1 text-[11px] text-muted">還原是「合併」，不會刪除你現有的資料。</p>
            <div className="mt-2 flex gap-2">
              <button className="btn btn-primary flex-1 text-sm" onClick={doImport}>確認還原</button>
              <button className="btn btn-ghost text-sm" onClick={() => setPlan(null)}>取消</button>
            </div>
          </div>
        )}
      </section>

      <SimPanel />

      <footer className="mt-6 space-y-1 text-center text-[11px] leading-relaxed text-muted">
        <p>TravelFlag 旅旗・我的行動導遊 v0.1（版本 {__APP_VERSION__}・{new Date(__BUILD_TIME__).toLocaleString('zh-TW')}）</p>
        <p>
          景點與導覽內容：
          <a className="underline" href="https://www.wikipedia.org/" target="_blank" rel="noopener noreferrer">
            Wikipedia
          </a>
          （CC BY-SA 4.0）、
          <a className="underline" href="https://www.wikidata.org/" target="_blank" rel="noopener noreferrer">
            Wikidata
          </a>
          （CC0）
        </p>
        <p>
          地圖：
          <a className="underline" href={PROVIDERS[0].terms} target="_blank" rel="noopener noreferrer">
            {PROVIDERS[0].attribution}
          </a>
        </p>
        <p>圖示：Lucide（ISC）・繁簡轉換：OpenCC（Apache-2.0）</p>
      </footer>
    </main>
  )
}

function Account({ guestN, onMigrated, pending }: { guestN: number; onMigrated: () => void; pending: number }) {
  const s = useApp()
  const [mode, setMode] = useState<'none' | 'login' | 'signup'>('none')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  if (!firebaseConfigured)
    return (
      <section className="card mt-4 p-4">
        <p className="flex items-center gap-2 font-bold text-ocean">
          <CloudOff size={18} /> 本機模式
        </p>
        <p className="mt-1 text-sm text-muted">尚未設定雲端帳號服務，所有資料都存在這台裝置。建議定期「匯出資料」備份。</p>
      </section>
    )

  if (s.user)
    return (
      <section className="card mt-4 p-4">
        <div className="flex items-center gap-3">
          {s.user.photo ? <img src={s.user.photo} alt="" className="h-12 w-12 rounded-full" referrerPolicy="no-referrer" /> : <span className="grid h-12 w-12 place-items-center rounded-full bg-forest text-lg font-bold text-white">{(s.user.name ?? s.user.email ?? '?')[0]}</span>}
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-ocean">{s.user.name ?? '旅人'}</p>
            <p className="truncate text-xs text-muted">{s.user.email}</p>
          </div>
          <button className="btn btn-ghost h-10 min-h-0 px-3 text-sm" onClick={() => void signOutUser()}>
            <LogOut size={16} /> 登出
          </button>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted" role="status">
          <Cloud size={14} />
          {s.syncState === 'syncing' ? '同步中…' : s.syncState === 'offline' ? `離線中，${pending} 筆變更等待上傳` : s.syncState === 'error' ? s.syncError ?? '同步失敗' : pending ? `${pending} 筆等待同步` : '已同步'}
        </p>
        {guestN > 0 && (
          <div className="mt-3 rounded-xl bg-sunset/10 p-3 text-sm">
            <p className="text-ocean">這台裝置有 {guestN} 筆未登入時建立的資料，要搬到這個帳號嗎？</p>
            <button
              className="btn btn-primary mt-2 h-10 min-h-0 text-sm"
              onClick={async () => {
                const n = await migrateGuest()
                refreshData()
                onMigrated()
                s.notify(`已搬移 ${n} 筆資料`, 'ok')
              }}
            >
              搬到我的帳號
            </button>
          </div>
        )}
      </section>
    )

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    try {
      await signInEmail(email.trim(), pw, mode === 'signup')
      setMode('none')
    } catch (x) {
      setErr(authErrorText(x))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card mt-4 p-4">
      <p className="font-bold text-ocean">訪客模式</p>
      <p className="mt-1 text-sm text-muted">現在資料只存在這台裝置。登入後可以在不同裝置同步旅行紀錄。</p>
      <div className="mt-3 grid gap-2">
        <button
          className="btn btn-ocean"
          disabled={busy}
          onClick={async () => {
            setErr(null)
            try {
              await signInGoogle()
            } catch (x) {
              setErr(authErrorText(x))
            }
          }}
        >
          <LogIn size={18} /> 使用 Google 登入
        </button>
        {mode === 'none' ? (
          <button className="btn btn-ghost" onClick={() => setMode('login')}>
            <Mail size={18} /> 使用 Email 登入／註冊
          </button>
        ) : (
          <form onSubmit={submit} className="grid gap-2">
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" aria-label="Email" className="h-11 rounded-xl border border-black/10 px-3" />
            <input type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="密碼（至少 6 個字元）" aria-label="密碼" className="h-11 rounded-xl border border-black/10 px-3" />
            <button className="btn btn-primary" disabled={busy}>
              {mode === 'signup' ? '註冊' : '登入'}
            </button>
            <div className="flex justify-between text-xs">
              <button type="button" className="font-semibold text-forest" onClick={() => setMode(mode === 'signup' ? 'login' : 'signup')}>
                {mode === 'signup' ? '已有帳號？登入' : '還沒有帳號？註冊'}
              </button>
              <button
                type="button"
                className="text-muted underline"
                onClick={async () => {
                  if (!email) return setErr('請先輸入 Email')
                  try {
                    await resetPassword(email.trim())
                    s.notify('已寄出重設密碼信', 'ok')
                  } catch (x) {
                    setErr(authErrorText(x))
                  }
                }}
              >
                忘記密碼
              </button>
            </div>
          </form>
        )}
        {err && (
          <p className="text-sm text-red-700" role="alert">
            {err}
          </p>
        )}
      </div>
    </section>
  )
}

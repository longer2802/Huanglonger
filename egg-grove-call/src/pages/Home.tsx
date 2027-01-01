import { Link } from 'react-router'
import { BarChart3, Copy, ExternalLink, Link2, SlidersHorizontal, Clock, MonitorPlay, Mic, QrCode, Settings, Smartphone, Users } from 'lucide-react'
import { useApp, useNow } from '../app/store'
import { APP_NAME, Banner, Brand } from '../components/ui'
import { StoreSetup } from '../components/StoreSetup'
import { LinesField, ThemePicker } from '../components/ScreenTextFields'
import { layoutQuery, normalizeLayout, NOW_DEFAULT, NOW_RANGE, type NowLayout } from '../lib/nowLayout'
import { useState } from 'react'
import { toast } from '../components/toastBus'
import { hoursStatus } from '../lib/time'
import { hasCloudConfig } from '../backend'

export function HomePage() {
  const { settings, be, user, role } = useApp()
  const now = useNow(30_000)
  const h = hoursStatus(now, settings.hours)
  const items = [
    { to: '/remote', icon: Smartphone, title: '開啟手機遙控器', sub: '店員叫號、重新叫號、完成取餐', primary: true },
    { to: '/display', icon: MonitorPlay, title: '開啟取餐顯示看板', sub: '電視／平板／電腦，大字號與語音', primary: true },
    { to: '/settings#pairing', icon: QrCode, title: '配對顯示裝置', sub: '核准電視、平板、店員手機' },
    { to: '/voice', icon: Mic, title: '語音設定', sub: '系統語音、真人錄音、語音包' },
    { to: '/settings', icon: Settings, title: '營業設定', sub: '營業時間、號碼規則、廣告輪播' },
    { to: '/history', icon: BarChart3, title: '查看叫號紀錄', sub: '每日叫號、取餐與等待時間' },
  ]
  return (
    <main className="mx-auto max-w-2xl px-4 pb-10 pt-[max(env(safe-area-inset-top),16px)]">
      {role === 'admin' && !settings.setupDone && <StoreSetup />}
      <Brand name={settings.storeName} brand={settings.brand ? `${settings.brand}・${APP_NAME}` : APP_NAME} logo={settings.logoDataUrl} />
      <p className="mt-2 text-[15px] text-leaf">{settings.slogan}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm font-bold">
        <span className="chip bg-mist text-forest"><Clock size={14} aria-hidden />{h.label}</span>
        <span className={`chip ${be.mode === 'firebase' ? 'bg-mist text-forest' : 'bg-[#FDF1D6] text-[#7A5414]'}`}>{be.mode === 'firebase' ? (be.emulator ? '雲端（本機模擬器）' : '雲端同步') : '本機 Demo'}</span>
        {user && <span className="chip bg-mist text-forest"><Users size={14} aria-hidden />{user.anonymous ? '已配對裝置' : user.name}・{role === 'admin' ? '管理者' : role === 'staff' ? '店員' : role === 'display' ? '看板' : '未授權'}</span>}
      </div>
      {be.mode === 'local' && (
        <div className="mt-3">
          <Banner>
            尚未連接雲端：目前是本機 Demo，只在<b>同一個瀏覽器的分頁之間</b>同步（例如同一台電腦開兩個分頁），手機和電視之間<b>不會</b>同步。
            {!hasCloudConfig && ' 設定 Firebase 後即可跨裝置使用，步驟見 README。'}
          </Banner>
        </div>
      )}
      <nav className="mt-5 grid gap-3 sm:grid-cols-2" aria-label="功能">
        {items.map((x) => (
          <Link key={x.to} to={x.to} className={`card flex items-center gap-3 p-4 transition active:scale-[.98] ${x.primary ? 'border-forest/30' : ''}`}>
            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${x.primary ? 'bg-forest text-white' : 'bg-mist text-forest'}`}><x.icon size={24} aria-hidden /></span>
            <span className="min-w-0"><span className="block text-[17px] font-black">{x.title}</span><span className="block text-sm text-ink/60">{x.sub}</span></span>
          </Link>
        ))}
      </nav>
      <CustomerLink />
      <div className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-sm text-leaf">
        <Link to="/status" className="underline">顧客取餐查詢頁</Link>
        {user && <button className="underline" onClick={() => void be.auth.signOut()}>登出</button>}
        <span className="text-ink/40">版本 {__APP_VERSION__}</span>
      </div>
    </main>
  )
}

/** 給線上點餐客人的「現在幾號」連結：可放在 LINE 官方帳號選單；管理者可調整排版 */
function CustomerLink() {
  const { settings, role, be, svc } = useApp()
  const saved = normalizeLayout(settings.nowLayout)
  const [edit, setEdit] = useState(false)
  const [rk, setRk] = useState(0)
  const [d, setD] = useState<NowLayout>(saved)
  const L = edit ? normalizeLayout(d) : saved
  const url = `${location.origin}/now${layoutQuery(saved)}`
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast.ok('已複製連結，可以貼到 LINE 官方帳號的選單') }
    catch { toast.err('無法自動複製，請長按連結手動複製') }
  }
  const save = async () => {
    const n = normalizeLayout(d)
    const changed = layoutQuery(n) !== layoutQuery(saved)
    try {
      await be.db.set(`${svc.paths.settings}/nowLayout`, n); setEdit(false)
      toast.ok(changed ? '排版已儲存。連結已更新，請重新複製貼到 LINE 選單' : '排版已儲存')
    } catch { toast.err('儲存失敗（需要管理者權限）') }
  }
  const put = <K extends keyof NowLayout>(k: K, v: NowLayout[K]) => setD((x) => ({ ...x, [k]: v }))
  const sizes: { k: 'store' | 'label' | 'number' | 'waiting'; t: string }[] = [
    { k: 'store', t: '店名' }, { k: 'label', t: '「現在叫號」文字' }, { k: 'number', t: '叫號數字' }, { k: 'waiting', t: '其他可取餐號碼' },
  ]
  return (
    <section className="card mt-3 p-4" data-testid="customer-link">
      <h2 className="flex items-center gap-2 text-[17px] font-black"><Link2 size={20} aria-hidden className="text-forest" />線上客人看叫號的連結</h2>
      <p className="mt-1 text-sm text-ink/60">點進去只顯示「現在叫號」，不用登入。可放在 LINE 官方帳號選單、Google 商家或點餐頁。</p>
      <div className="num mt-2 select-all break-all rounded-xl bg-mist px-3 py-2 text-[15px] font-bold text-forest" data-testid="customer-url">{url}</div>
      <div className={`mt-2 grid gap-2 ${role === 'admin' ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <button className="btn btn-primary !px-2" onClick={() => void copy()}><Copy size={18} aria-hidden />複製連結</button>
        <a className="btn btn-ghost !px-2" href={url} target="_blank" rel="noopener"><ExternalLink size={18} aria-hidden />打開看看</a>
        {role === 'admin' && <button className="btn btn-ghost !px-2" aria-expanded={edit} onClick={() => { setD(saved); setEdit(!edit) }}><SlidersHorizontal size={18} aria-hidden />{edit ? '收合' : '調整排版'}</button>}
      </div>
      {edit && (
        <div className="mt-3 space-y-3 rounded-xl border border-line p-3" data-testid="layout-editor">
          <LinesField key={`l${rk}`} label="叫號標題（一行一個）" hint="填多個會每次叫號隨機換一個，例如：現在叫號、請取餐、好囉！" value={L.labels} onChange={(v) => put('labels', v)} len={20} testId="now-labels" />
          <LinesField key={`m${rk}`} label="輪播訊息（一行一則，可留空）" hint="例如：今日新品 起司蛋餅、外送請稍候；每 6 秒換下一則" value={L.messages} onChange={(v) => put('messages', v)} testId="now-messages" />
          <div className="grid grid-cols-2 gap-2">
            <label className="block"><span className="label">未營業時</span><input className="field mt-1" value={d.closed} maxLength={20} onChange={(e) => put('closed', e.target.value)} aria-label="未營業時文字" /></label>
            <label className="block"><span className="label">其他號碼標題</span><input className="field mt-1" value={d.waitingLabel} maxLength={12} onChange={(e) => put('waitingLabel', e.target.value)} aria-label="其他號碼標題" /></label>
          </div>
          <ThemePicker value={L.theme} onChange={(v) => put('theme', v)} />
          {sizes.map(({ k, t }) => (
            <label key={k} className="block"><span className="label">{t}：{L[k]}%</span>
              <input type="range" className="mt-1 w-full accent-forest" min={NOW_RANGE[k][0]} max={NOW_RANGE[k][1]} step={5} value={L[k]} onChange={(e) => put(k, Number(e.target.value))} aria-label={`${t}大小`} /></label>
          ))}
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-bold">
            {([['showStore', '顯示店名'], ['showWaiting', '顯示其他可取餐號碼'], ['showTime', '顯示更新時間']] as const).map(([k, t]) => (
              <label key={k} className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-forest" checked={L[k]} onChange={(e) => put(k, e.target.checked)} />{t}</label>
            ))}
          </div>
          <div>
            <span className="label">預覽（手機畫面）</span>
            <div className="mx-auto mt-1 overflow-hidden rounded-2xl border border-line" style={{ width: 195, height: 422 }}>
              <iframe title="顧客畫面預覽" src={`/now${layoutQuery(L) ? `${layoutQuery(L)}&preview=1` : '?preview=1'}`} style={{ width: 390, height: 844, transform: 'scale(.5)', transformOrigin: '0 0', border: 0 }} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button className="btn btn-ghost !px-2" onClick={() => { setD(NOW_DEFAULT); setRk((x) => x + 1) }}>恢復預設</button>
            <button className="btn btn-ghost !px-2" onClick={() => setEdit(false)}>取消</button>
            <button className="btn btn-primary !px-2" onClick={() => void save()}>儲存排版</button>
          </div>
        </div>
      )}
      <p className="mt-2 text-xs text-ink/50">號碼會在叫號手機或電視看板開著時自動更新。{role === 'admin' && '調整排版後連結會改變，要重新貼到 LINE 選單。'}</p>
    </section>
  )
}

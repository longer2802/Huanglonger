import { Link } from 'react-router'
import { BarChart3, Copy, ExternalLink, Link2, Clock, MonitorPlay, Mic, QrCode, Settings, Smartphone, Users } from 'lucide-react'
import { useApp, useNow } from '../app/store'
import { APP_NAME, Banner, Brand } from '../components/ui'
import { StoreSetup } from '../components/StoreSetup'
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

/** 給線上點餐客人的「現在幾號」連結：可放在 LINE 官方帳號選單 */
function CustomerLink() {
  const url = `${location.origin}/now`
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast.ok('已複製連結，可以貼到 LINE 官方帳號的選單') }
    catch { toast.err('無法自動複製，請長按連結手動複製') }
  }
  return (
    <section className="card mt-3 p-4" data-testid="customer-link">
      <h2 className="flex items-center gap-2 text-[17px] font-black"><Link2 size={20} aria-hidden className="text-forest" />線上客人看叫號的連結</h2>
      <p className="mt-1 text-sm text-ink/60">點進去只顯示「現在叫號」，不用登入。可放在 LINE 官方帳號選單、Google 商家或點餐頁。</p>
      <div className="num mt-2 select-all break-all rounded-xl bg-mist px-3 py-2 text-[15px] font-bold text-forest">{url}</div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button className="btn btn-primary" onClick={() => void copy()}><Copy size={18} aria-hidden />複製連結</button>
        <a className="btn btn-ghost" href="/now" target="_blank" rel="noopener"><ExternalLink size={18} aria-hidden />打開看看</a>
      </div>
      <p className="mt-2 text-xs text-ink/50">號碼會在叫號手機或電視看板開著時自動更新。</p>
    </section>
  )
}

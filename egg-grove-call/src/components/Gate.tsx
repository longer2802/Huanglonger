import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import QRCode from 'qrcode'
import { KeyRound, LogIn, MonitorSmartphone, ShieldCheck } from 'lucide-react'
import { useApp } from '../app/store'
import type { Role } from '../lib/types'
import { Banner, APP_NAME, Brand } from './ui'
import { toast } from './toastBus'

const TTL = 10 * 60_000

function code6() {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return String(a[0] % 1_000_000).padStart(6, '0')
}

/** 權限守門：未登入 → 登入／申請配對；不是成員 → 配對碼；角色不符 → 說明 */
export function Gate({ allow, kind, children }: { allow: Role[]; kind: 'display' | 'remote' | 'admin'; children: ReactNode }) {
  const { user, authReady, role, owner, be, settings } = useApp()
  if (!authReady) return <div className="grid min-h-dvh place-items-center text-leaf">確認登入中…</div>
  if (user && role === undefined) return <div className="grid min-h-dvh place-items-center text-leaf">確認權限中…</div>
  if (user && role && allow.includes(role)) return <>{children}</>
  return (
    <main className="mx-auto max-w-md px-4 py-6">
      <Brand name={settings.storeName} brand={settings.brand ? `${settings.brand}・${APP_NAME}` : APP_NAME} logo={settings.logoDataUrl} />
      <div className="mt-5 space-y-3">
        {!user && <SignIn kind={kind} />}
        {user && role === null && owner === null && !user.anonymous && <ClaimOwner />}
        {user && role === null && (owner !== null || user.anonymous) && (kind !== 'admin' || user.anonymous) && <PairRequest kind={kind} />}
        {user && role === null && kind === 'admin' && owner !== null && !user.anonymous && <Banner>這個帳號不是管理者。請店主到「系統設定 → 成員」把你加為管理者。</Banner>}
        {user && role && !allow.includes(role) && (
          <Banner>這台裝置的角色是「{role === 'display' ? '顯示看板' : role === 'staff' ? '店員' : '管理者'}」，不能使用這個頁面。</Banner>
        )}
        {user && (
          <button className="btn btn-ghost w-full" onClick={() => void be.auth.signOut()}>登出（{user.anonymous ? '匿名裝置' : user.name}）</button>
        )}
        <Link to="/" className="btn btn-ghost w-full">回首頁</Link>
      </div>
    </main>
  )
}

function SignIn({ kind }: { kind: string }) {
  const { be } = useApp()
  const go = (f: () => Promise<void>) => f().catch((e) => toast.err(`登入失敗：${(e as { code?: string }).code ?? e}`))
  return (
    <div className="card space-y-3 p-4">
      <h1 className="text-lg font-black">{kind === 'display' ? '啟用這台顯示看板' : kind === 'remote' ? '啟用這支叫號手機' : '管理者登入'}</h1>
      <p className="text-[15px] text-ink/75">為了保護叫號權限，每台裝置都要經過管理者核准。</p>
      <button className="btn btn-primary w-full" onClick={() => go(be.auth.signInGoogle)}><LogIn size={20} aria-hidden />管理者用 Google 登入</button>
      <button className="btn btn-ghost w-full" onClick={() => go(be.auth.signInAnon)}><MonitorSmartphone size={20} aria-hidden />{kind === 'admin' ? '用配對方式成為管理者（不需 Google 登入）' : '這台裝置申請配對（不需帳號）'}</button>
      {kind === 'admin' && <p className="text-xs text-ink/60">iPhone 主畫面 App 建議用配對：在已登入的電腦「系統設定 → 裝置配對」輸入配對碼，角色選「管理者」。</p>}
    </div>
  )
}

function ClaimOwner() {
  const { be, svc, user } = useApp()
  const claim = async () => {
    try {
      await be.db.set(svc.paths.owner, user!.uid)
      await be.db.set(svc.paths.member(user!.uid), { role: 'admin', name: user!.name.slice(0, 40), addedAt: be.db.now() })
      toast.ok('已設定為店主')
    } catch { toast.err('認領失敗：可能已經有店主') }
  }
  return (
    <div className="card space-y-3 p-4">
      <h1 className="flex items-center gap-2 text-lg font-black"><ShieldCheck size={22} aria-hidden />這家店還沒有店主</h1>
      <p className="text-[15px] text-ink/75">第一次使用請由老闆本人認領。認領後只有店主能新增管理者、核准裝置，之後無法再被別人認領。</p>
      <button className="btn btn-primary w-full" onClick={claim}>我是店主，認領這家店</button>
    </div>
  )
}

function PairRequest({ kind }: { kind: 'display' | 'remote' | 'admin' }) {
  const { be, svc, user } = useApp()
  const [name, setName] = useState(kind === 'display' ? '櫃台電視' : kind === 'admin' ? '店長手機' : '店員手機')
  const [code, setCode] = useState<string | null>(null)
  const [exp, setExp] = useState(0)
  const [qr, setQr] = useState('')
  const [left, setLeft] = useState(0)

  const make = async () => {
    for (let i = 0; i < 5; i++) {
      const c = code6()
      const now = be.db.now()
      try {
        await be.db.set(svc.paths.pairing(c), { uid: user!.uid, deviceName: name.trim().slice(0, 40) || '未命名裝置', createdAt: now, expiresAt: now + TTL })
        setCode(c); setExp(now + TTL)
        setQr(await QRCode.toDataURL(`${location.origin}/settings?pair=${c}`, { margin: 1, width: 220, color: { dark: '#214E3B', light: '#FFFFFF' } }))
        return
      } catch { /* 碼已被使用：換一組 */ }
    }
    toast.err('無法建立配對碼，請檢查網路')
  }
  useEffect(() => {
    if (!code) return
    const i = setInterval(() => {
      const l = exp - be.db.now()
      setLeft(l)
      if (l <= 0) { setCode(null); clearInterval(i) }
    }, 500)
    return () => clearInterval(i)
  }, [code, exp, be])
  useEffect(() => () => { if (code) void be.db.remove(svc.paths.pairing(code)).catch(() => {}) }, [code, be, svc])

  return (
    <div className="card space-y-3 p-4">
      <h1 className="flex items-center gap-2 text-lg font-black"><KeyRound size={22} aria-hidden />申請配對</h1>
      {!code ? (
        <>
          <label className="block"><span className="label">裝置名稱（管理者核准時會看到）</span>
            <input className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></label>
          <button className="btn btn-primary w-full" onClick={make}>產生配對碼</button>
        </>
      ) : (
        <div className="text-center">
          <p className="text-[15px]">請管理者在「系統設定 → 裝置配對」輸入，或用手機掃描：</p>
          <div className="num my-3 text-5xl font-extrabold tracking-[0.2em] text-forest" data-testid="pair-code">{code}</div>
          {qr && <img src={qr} alt="配對 QR Code" className="mx-auto h-44 w-44" />}
          <p className="mt-2 text-sm text-ink/70">有效時間 {Math.ceil(left / 1000)} 秒・核准後這個畫面會自動進入</p>
        </div>
      )}
    </div>
  )
}

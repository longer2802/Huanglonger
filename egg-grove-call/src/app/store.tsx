import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { backend, type Backend } from '../backend'
import type { AppUser } from '../backend/types'
import { STORE_ID, withDefaults } from '../lib/defaults'
import { createService, type Service } from '../lib/service'
import type { CounterState, Member, Role, StoreSettings } from '../lib/types'

interface Ctx {
  be: Backend
  svc: Service
  storeId: string
  user: AppUser | null
  /** 登入狀態是否已從裝置還原（還原前不要顯示登入畫面） */
  authReady: boolean
  /** undefined = 讀取中 */
  role: Role | null | undefined
  owner: string | null | undefined
  settings: StoreSettings
  counter: CounterState | null
  connected: boolean
  deviceId: string
}
const C = createContext<Ctx | null>(null)

export function deviceId(): string {
  let id = localStorage.getItem('egc-device-id')
  if (!id) { id = `dev-${crypto.randomUUID().slice(0, 12)}`; localStorage.setItem('egc-device-id', id) }
  return id
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [be, setBe] = useState<Backend | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { backend().then(setBe, (e) => setErr(String(e))) }, [])
  if (err) return <div className="p-6">無法啟動：{err}</div>
  if (!be) return <div className="grid min-h-dvh place-items-center text-leaf">載入中…</div>
  return <Inner be={be}>{children}</Inner>
}

function Inner({ be, children }: { be: Backend; children: ReactNode }) {
  const storeId = STORE_ID
  const svc = useMemo(() => createService(be.db, storeId), [be, storeId])
  const [user, setUser] = useState<AppUser | null>(be.auth.current())
  const [member, setMember] = useState<Member | null | undefined>(undefined)
  const [owner, setOwner] = useState<string | null | undefined>(undefined)
  const [settings, setSettings] = useState<StoreSettings>(withDefaults(null))
  const [counter, setCounter] = useState<CounterState | null>(null)
  const [connected, setConnected] = useState(true)
  const dev = useMemo(deviceId, [])

  const [authReady, setAuthReady] = useState(false)
  useEffect(() => be.auth.onUser((u) => { setUser(u); setAuthReady(true) }), [be])
  useEffect(() => be.db.onConnected(setConnected), [be])
  // 本機 Demo：自動建立店主（只存在這個瀏覽器）
  useEffect(() => {
    if (be.mode !== 'local' || !user) return
    void be.db.update(svc.paths.base, { 'meta/owner': user.uid, [`members/${user.uid}`]: { role: 'admin', name: user.name, addedAt: Date.now() } })
  }, [be, user, svc])
  useEffect(() => {
    if (!user) { setMember(null); setOwner(undefined); return }
    setMember(undefined)
    const a = be.db.on<Member>(svc.paths.member(user.uid), setMember)
    const b = be.db.on<string>(svc.paths.owner, setOwner)
    return () => { a(); b() }
  }, [be, user, svc])
  const role: Role | null | undefined = member === undefined ? undefined : owner && user && owner === user.uid ? 'admin' : member?.role ?? null
  useEffect(() => {
    if (!role) return
    const a = be.db.on<Partial<StoreSettings>>(svc.paths.settings, (s) => setSettings(withDefaults(s)))
    const b = be.db.on<CounterState>(svc.paths.counter, setCounter)
    return () => { a(); b() }
  }, [be, role, svc])

  const v: Ctx = { be, svc, storeId, user, authReady, role, owner, settings, counter, connected, deviceId: dev }
  return <C.Provider value={v}>{children}</C.Provider>
}

export function useApp(): Ctx {
  const c = useContext(C)
  if (!c) throw new Error('AppProvider missing')
  return c
}

/** 訂閱一個資料路徑 */
export function useValue<T>(path: string | null, opt?: { limitToLast?: number }): T | null | undefined {
  const { be } = useApp()
  const [v, setV] = useState<T | null | undefined>(undefined)
  const lim = opt?.limitToLast
  useEffect(() => {
    if (!path) { setV(null); return }
    setV(undefined)
    return be.db.on<T>(path, setV, lim ? { limitToLast: lim } : undefined)
  }, [be, path, lim])
  return v
}

/** 目前時間（每秒更新，已用伺服器時間校正） */
export function useNow(ms = 1000) {
  const { be } = useApp()
  const [t, setT] = useState(() => be.db.now())
  useEffect(() => { const i = setInterval(() => setT(be.db.now()), ms); return () => clearInterval(i) }, [be, ms])
  return t
}

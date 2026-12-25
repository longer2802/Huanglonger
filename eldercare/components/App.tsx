'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { getStore, type AppUser, type Store } from '@/lib/store'
import type { Family } from '@/lib/types'
import { normalizeCode } from '@/lib/invite'
import { BottomNav, type Tab } from './BottomNav'
import { FamilyCtx, useFamilySubscriptions, usePeople } from './useFamily'
import { Welcome } from './Welcome'
import { Onboarding } from './Onboarding'
import { Overview } from './Overview'
import { CareTab } from './CareTab'
import { MoneyTab } from './MoneyTab'
import { SosTab } from './SosTab'
import { PreviewBanner } from './PreviewBanner'
import { CalendarTab } from './CalendarTab'
import { buildNotices, loadRead, saveRead, type Notice } from '@/lib/notify'
import type { NoticeState } from './Notices'

const LAST_FAMILY = 'eldercare:last-family'
const PENDING_JOIN = 'eldercare:pending-join'

export default function App() {
  const [store, setStore] = useState<Store | null>(null)
  const [user, setUser] = useState<AppUser | null | undefined>(undefined)
  const [families, setFamilies] = useState<Family[] | null>(null)
  const [fid, setFid] = useState<string | null>(null)
  const [famErr, setFamErr] = useState('')
  const [adding, setAdding] = useState(false)
  const [joinCode, setJoinCode] = useState('')

  useEffect(() => {
    getStore().then(setStore, (e) => setFamErr(String(e)))
    // 邀請連結 ?join=ABC234：先記下來，登入後自動帶入
    const q = new URLSearchParams(location.search).get('join')
    if (q) {
      sessionStorage.setItem(PENDING_JOIN, normalizeCode(q))
      history.replaceState(null, '', location.pathname)
    }
    setJoinCode(sessionStorage.getItem(PENDING_JOIN) ?? '')
  }, [])

  useEffect(() => {
    if (store) return store.onAuth(setUser)
  }, [store])

  useEffect(() => {
    if (!store || !user) {
      setFamilies(null)
      return
    }
    return store.watchMyFamilies(
      user.uid,
      (list) => {
        setFamilies(list)
        setFid((cur) => {
          if (cur && list.some((f) => f.id === cur)) return cur
          const last = localStorage.getItem(LAST_FAMILY)
          return list.find((f) => f.id === last)?.id ?? list[0]?.id ?? null
        })
      },
      (e) => setFamErr(e.message),
    )
  }, [store, user])

  const choose = useCallback((id: string) => {
    localStorage.setItem(LAST_FAMILY, id)
    sessionStorage.removeItem(PENDING_JOIN)
    setJoinCode('')
    setFid(id)
    setAdding(false)
  }, [])

  if (!store || user === undefined) return <Loading />
  if (!user) return <Welcome store={store} joinCode={joinCode} />
  if (famErr && !families) return <Problem msg={famErr} />
  if (!families) return <Loading />
  const fam = families.find((f) => f.id === fid)
  if (!fam || adding || joinCode) return <Onboarding store={store} user={user} joinCode={joinCode} onDone={choose} onCancel={fam ? () => (setAdding(false), setJoinCode(''), sessionStorage.removeItem(PENDING_JOIN)) : undefined} />
  return <Main key={fam.id} store={store} user={user} family={fam} families={families} onSwitch={choose} onAdd={() => setAdding(true)} />
}

function Main({ store, user, family, families, onSwitch, onAdd }: { store: Store; user: AppUser; family: Family; families: Family[]; onSwitch: (id: string) => void; onAdd: () => void }) {
  const [tab, setTab] = useState<Tab>('home')
  const [calFocus, setCalFocus] = useState<string | undefined>()
  const data = useFamilySubscriptions(store, family.id)
  const { people, nameOf } = usePeople(family)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab, calFocus])

  // 給我的通知；已讀紀錄存在這支手機
  const [read, setRead] = useState<Set<string>>(() => loadRead(family.id, user.uid))
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 60_000) // 每分鐘重算（跨日、倒數）
    return () => clearInterval(t)
  }, [])
  const list = useMemo(
    () => (data.loaded ? buildNotices({ me: user.uid, family, visits: data.visits, meds: data.meds, expenses: data.expenses, events: data.events, nameOf }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.loaded, data.visits, data.meds, data.expenses, data.events, family, nameOf, user.uid, tick],
  )
  const markRead = useCallback(
    (keys: string[]) =>
      setRead((prev) => {
        const next = new Set(prev)
        keys.forEach((k) => next.add(k))
        saveRead(family.id, user.uid, next, list)
        return next
      }),
    [family.id, user.uid, list],
  )
  const notices: NoticeState = {
    list,
    unread: list.filter((n) => !read.has(n.key)),
    isRead: (k) => read.has(k),
    open: (n: Notice) => {
      markRead([n.key])
      if (n.tab === 'cal') setCalFocus(n.date)
      if (n.tab !== 'home') setTab(n.tab)
    },
    readAll: () => markRead(list.map((n) => n.key)),
  }
  const goTab = (t: Tab) => {
    if (t === 'cal') setCalFocus(undefined)
    setTab(t)
  }
  return (
    <FamilyCtx.Provider value={{ store, user, family, ...data, people, nameOf }}>
      <div className="min-h-dvh pb-28 safe-top">
        {store.mode === 'local' && <PreviewBanner />}
        <main className="max-w-lg mx-auto px-4 pt-3">
          {data.error && <p className="mb-3 rounded-2xl bg-alert-soft text-alert px-4 py-3 text-[0.95rem]">{data.error}</p>}
          {tab === 'home' && <Overview families={families} onSwitch={onSwitch} onAdd={onAdd} onTab={goTab} notices={notices} />}
          {tab === 'cal' && <CalendarTab key={calFocus ?? 'cal'} focus={calFocus} onTab={goTab} />}
          {tab === 'care' && <CareTab />}
          {tab === 'money' && <MoneyTab />}
          {tab === 'sos' && <SosTab onTab={goTab} />}
        </main>
      </div>
      <BottomNav tab={tab} onTab={goTab} badge={notices.unread.length} />
    </FamilyCtx.Provider>
  )
}

function Loading() {
  return (
    <div className="min-h-dvh flex items-center justify-center text-sub gap-2" role="status">
      <Loader2 className="animate-spin" /> 載入中…
    </div>
  )
}

function Problem({ msg }: { msg: string }) {
  return (
    <div className="min-h-dvh flex items-center justify-center p-6">
      <p className="rounded-2xl bg-alert-soft text-alert px-4 py-3">{msg}</p>
    </div>
  )
}

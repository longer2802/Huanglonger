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
import { RecordsTab } from './RecordsTab'
import { AddSheet } from './AddSheet'
import { IntentCtx, type AddAction, type Intent, type Seg } from './intent'
import { ConfirmHost, Skeleton } from './ui'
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
  // 「＋新增」與快速記錄：切到對應頁面並直接打開新增表單
  const [adding, setAdding] = useState(false)
  const [intent, setIntent] = useState<Intent>({ n: 0 })
  const clearIntent = useCallback(() => setIntent((i) => ({ n: i.n })), [])
  const goTab = (t: Tab, seg?: Seg, date?: string) => {
    if (t === 'cal') setCalFocus(date)
    if (seg) setIntent((i) => ({ seg, n: i.n + 1 }))
    setTab(t)
  }
  const quick = (a: AddAction) => {
    setAdding(false)
    const t: Tab = a === 'event' ? 'cal' : a === 'help' || a === 'contact' ? 'sos' : 'records'
    if (t === 'cal') setCalFocus(undefined)
    setIntent((i) => ({ action: a, n: i.n + 1 }))
    setTab(t)
  }

  const notices: NoticeState = {
    list,
    unread: list.filter((n) => !read.has(n.key)),
    isRead: (k) => read.has(k),
    open: (n: Notice) => {
      markRead([n.key])
      if (n.tab === 'cal') goTab('cal', undefined, n.date)
      else if (n.tab === 'care') goTab('records', 'visits')
      else if (n.tab === 'money') goTab('records', 'money')
      else if (n.tab === 'sos') goTab('sos')
    },
    readAll: () => markRead(list.map((n) => n.key)),
  }
  return (
    <FamilyCtx.Provider value={{ store, user, family, ...data, people, nameOf }}>
      <IntentCtx.Provider value={{ intent, clear: clearIntent }}>
        <div className="min-h-dvh pb-[calc(6.5rem+env(safe-area-inset-bottom))] safe-top">
          {store.mode === 'local' && <PreviewBanner />}
          <main className={`mx-auto px-4 min-[375px]:px-5 pt-3 ${tab === 'home' ? 'max-w-lg md:max-w-3xl lg:max-w-6xl' : 'max-w-lg md:max-w-3xl lg:max-w-5xl'}`}>
            {data.error && <p className="mb-3 rounded-[16px] bg-alert-soft text-alert px-4 py-3 text-[0.95rem]">{data.error}</p>}
            {tab === 'home' && <Overview families={families} onSwitch={onSwitch} onAddFamily={onAdd} onOpenAdd={() => setAdding(true)} onTab={goTab} onQuick={quick} notices={notices} />}
            {tab === 'cal' && <CalendarTab key={calFocus ?? 'cal'} focus={calFocus} onTab={(t) => goTab(t)} />}
            {tab === 'records' && <RecordsTab />}
            {tab === 'sos' && <SosTab onTab={(t) => goTab(t)} />}
          </main>
        </div>
        <BottomNav tab={tab} onTab={(t) => goTab(t)} onAdd={() => setAdding(true)} badge={notices.unread.length} />
        {adding && <AddSheet onPick={quick} onClose={() => setAdding(false)} />}
        <ConfirmHost />
      </IntentCtx.Provider>
    </FamilyCtx.Provider>
  )
}

/** 載入中：骨架畫面（沿用「載入中…」文字給讀屏軟體） */
function Loading() {
  return (
    <div className="min-h-dvh max-w-lg mx-auto px-5 pt-8 space-y-4" role="status">
      <p className="text-sub flex items-center gap-2">
        <Loader2 className="animate-spin" size={18} /> 載入中…
      </p>
      <Skeleton className="h-7 w-1/2" />
      <Skeleton className="h-40 w-full !rounded-[22px]" />
      <Skeleton className="h-24 w-full !rounded-[20px]" />
      <Skeleton className="h-24 w-full !rounded-[20px]" />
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

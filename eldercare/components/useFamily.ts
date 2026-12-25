'use client'
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { AppUser, Store } from '@/lib/store'
import type { Backup, CareEvent, Contact, Expense, Family, Med, Visit } from '@/lib/types'

export interface FamilyData {
  store: Store
  user: AppUser
  family: Family
  visits: Visit[]
  meds: Med[]
  expenses: Expense[]
  contacts: Contact[]
  backups: Backup[]
  events: CareEvent[]
  loaded: boolean
  error: string
  /** 可分攤的人：已登入的家人＋沒有帳號的家人 */
  people: { id: string; name: string }[]
  nameOf: (id: string) => string
}

export const FamilyCtx = createContext<FamilyData | null>(null)
export const useFam = () => {
  const v = useContext(FamilyCtx)
  if (!v) throw new Error('FamilyCtx missing')
  return v
}

/** 訂閱家庭的所有資料，任何家人一改，所有人的畫面即時更新 */
export function useFamilySubscriptions(store: Store, fid: string) {
  const [visits, setVisits] = useState<Visit[]>([])
  const [meds, setMeds] = useState<Med[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [backups, setBackups] = useState<Backup[]>([])
  const [events, setEvents] = useState<CareEvent[]>([])
  const [got, setGot] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => {
    setGot(0)
    const seen = new Set<string>()
    const mark = (k: string) => {
      if (!seen.has(k)) {
        seen.add(k)
        setGot(seen.size)
      }
    }
    const onErr = (e: Error) => setError(e.message)
    const subs = [
      store.watchCol(fid, 'visits', (x) => (setVisits(x), mark('v')), onErr),
      store.watchCol(fid, 'meds', (x) => (setMeds(x), mark('m')), onErr),
      store.watchCol(fid, 'expenses', (x) => (setExpenses(x), mark('e')), onErr),
      store.watchCol(fid, 'contacts', (x) => (setContacts(x), mark('c')), onErr),
      store.watchCol(fid, 'backups', (x) => (setBackups(x), mark('b')), onErr),
      store.watchCol(fid, 'events', (x) => (setEvents(x), mark('ev')), onErr),
    ]
    return () => subs.forEach((u) => u())
  }, [store, fid])
  return { visits, meds, expenses, contacts, backups, events, loaded: got >= 6, error }
}

export function usePeople(family: Family) {
  return useMemo(() => {
    const people = [
      ...family.memberUids.map((uid) => ({ id: uid, name: family.members[uid]?.name ?? '家人' })),
      ...(family.guests ?? []).map((g) => ({ id: g.id, name: g.name })),
    ]
    const map = new Map(people.map((p) => [p.id, p.name]))
    return { people, nameOf: (id: string) => map.get(id) ?? '已離開的家人' }
  }, [family])
}

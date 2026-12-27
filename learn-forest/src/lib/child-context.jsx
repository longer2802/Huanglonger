import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { db } from '@/api/db'

const Ctx = createContext(null)
const KEY_CHILD = 'lf.child'
const KEY_MODE = 'lf.mode'

export function ChildProvider({ children }) {
  const qc = useQueryClient()
  const kids = useQuery({ queryKey: ['children'], queryFn: () => db.Children.list('created_date', 50) })
  const [childId, setChildId] = useState(null)
  const [mode, setModeState] = useState('parent')
  useEffect(() => {
    setChildId(localStorage.getItem(KEY_CHILD))
    setModeState(localStorage.getItem(KEY_MODE) === 'child' ? 'child' : 'parent')
  }, [])
  const list = kids.data ?? []
  const child = list.find(c => c.id === childId) ?? list[0] ?? null
  const value = useMemo(() => ({
    children: list,
    loading: kids.isPending,
    child,
    childId: child?.id ?? null,
    selectChild: id => { localStorage.setItem(KEY_CHILD, id); setChildId(id) },
    mode,
    isChild: mode === 'child',
    setMode: m => { localStorage.setItem(KEY_MODE, m); setModeState(m) },
    refreshChildren: () => qc.invalidateQueries({ queryKey: ['children'] }),
  }), [list, kids.isPending, child, mode, qc])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useChild() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useChild must be used inside ChildProvider')
  return v
}

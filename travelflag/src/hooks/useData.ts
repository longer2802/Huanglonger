import { useCallback, useEffect, useMemo, useState } from 'react'
import { onSpaceChange } from '../lib/db'
import { assetMap, listFlags, listVisits } from '../lib/repo'
import type { Flag } from '../flags/model'
import type { Visit } from '../lib/types'

/** 簡單的資料重新載入事件：寫入後呼叫 refreshData() */
const subs = new Set<() => void>()
export const refreshData = () => subs.forEach((f) => f())
onSpaceChange(refreshData)

export function useData() {
  const [visits, setVisits] = useState<Visit[]>([])
  const [flags, setFlags] = useState<Flag[]>([])
  const [assets, setAssets] = useState<Record<string, string>>({})
  const [loaded, setLoaded] = useState(false)
  const load = useCallback(async () => {
    const [v, f, a] = await Promise.all([listVisits(), listFlags(), assetMap()])
    setVisits(v)
    setFlags(f)
    setAssets(a)
    setLoaded(true)
  }, [])
  useEffect(() => {
    void load()
    subs.add(load)
    return () => void subs.delete(load)
  }, [load])
  const flagMap = useMemo(() => Object.fromEntries(flags.map((f) => [f.id, f])) as Record<string, Flag>, [flags])
  return { visits, flags, assets, loaded, reload: load, flagMap }
}

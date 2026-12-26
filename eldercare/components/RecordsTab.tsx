'use client'
import { useEffect, useState } from 'react'
import { AppHeader, Segmented } from './ui'
import { Meds, Visits } from './CareTab'
import { MoneyTab } from './MoneyTab'
import { useIntent, type Seg } from './intent'

const SEGS = [
  ['visits', '看診紀錄'],
  ['meds', '目前用藥'],
  ['money', '開銷分攤'],
] as const

/** 紀錄：看診、用藥、照護開銷 */
export function RecordsTab() {
  const { intent } = useIntent()
  const fromIntent = (): Seg | undefined => intent.seg ?? (intent.action === 'med' ? 'meds' : intent.action === 'expense' ? 'money' : intent.action === 'visit' ? 'visits' : undefined)
  const [seg, setSeg] = useState<Seg>(() => fromIntent() ?? 'visits')
  useEffect(() => {
    const s = fromIntent()
    if (s) setSeg(s)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent.n])
  return (
    <>
      <AppHeader title="照護紀錄" sub="看診、用藥與照護開銷" />
      <Segmented label="紀錄類型" items={SEGS} value={seg} onChange={setSeg} />
      {seg === 'visits' && <Visits />}
      {seg === 'meds' && <Meds />}
      {seg === 'money' && <MoneyTab />}
    </>
  )
}

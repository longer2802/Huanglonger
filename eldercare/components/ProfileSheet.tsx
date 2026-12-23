'use client'
import { useState } from 'react'
import type { Profile } from '@/lib/types'
import { useFam } from './useFamily'
import { Area, Btn, Field, Select, Sheet, toast } from './ui'

const BLOOD = ['', 'A', 'B', 'O', 'AB', 'A Rh-', 'B Rh-', 'O Rh-', 'AB Rh-'].map((v) => ({ value: v, label: v || '不清楚' }))

export function ProfileSheet({ onClose }: { onClose: () => void }) {
  const { family, store, user } = useFam()
  const [p, setP] = useState<Profile>(family.profile)
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }))
  const save = async () => {
    setBusy(true)
    try {
      const by = Number(p.birthYear)
      await store.updateFamily(family.id, user, { profile: { ...p, birthYear: by >= 1900 && by <= 2100 ? by : undefined } })
      toast('已儲存，家人會即時看到')
      onClose()
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet
      title="長輩基本資料與病況"
      onClose={onClose}
      footer={
        <Btn className="w-full min-h-14 mb-1" onClick={save} disabled={busy}>
          {busy ? '儲存中…' : '儲存'}
        </Btn>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="稱謂" placeholder="阿嬤" value={p.title} onChange={(e) => set('title', e.target.value)} />
        <Field label="姓名" value={p.name} onChange={(e) => set('name', e.target.value)} />
        <Field label="出生年（西元）" inputMode="numeric" placeholder="1946" value={p.birthYear ?? ''} onChange={(e) => set('birthYear', e.target.value ? Number(e.target.value.replace(/\D/g, '')) : undefined)} />
        <Select label="血型" options={BLOOD} value={p.bloodType} onChange={(e) => set('bloodType', e.target.value)} />
      </div>
      <Area label="重大慢性病" placeholder="高血壓、第二型糖尿病" value={p.chronic} onChange={(e) => set('chronic', e.target.value)} />
      <Area label="藥物／食物過敏史" placeholder="盤尼西林、海鮮；沒有就填「無」" value={p.allergies} onChange={(e) => set('allergies', e.target.value)} />
      <Field label="主要就診醫院" placeholder="臺大醫院" value={p.hospital} onChange={(e) => set('hospital', e.target.value)} />
      <Field label="主治醫師" placeholder="心臟內科 林醫師" value={p.doctor} onChange={(e) => set('doctor', e.target.value)} />
      <Area label="近期病況重點提醒" rows={4} placeholder="最近血壓偏高，早上要量；上週在浴室滑倒，腰還在痛" value={p.notes} onChange={(e) => set('notes', e.target.value)} />
    </Sheet>
  )
}

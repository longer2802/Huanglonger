'use client'
import { useMemo, useState } from 'react'
import { CalendarPlus, ChevronDown, ChevronUp, Pencil, Pill, Plus, Trash2 } from 'lucide-react'
import { countdownLabel, daysBetween, shortDate, todayStr } from '@/lib/dates'
import { sortVisits } from '@/lib/handover'
import { MED_TIMES, type Med, type MedTime, type Visit } from '@/lib/types'
import type { NewDoc } from '@/lib/store'
import { useFam } from './useFamily'
import { strip, useSave } from './useSave'
import { Area, Btn, Card, Chip, Empty, Field, SectionTitle, Sheet, UpdatedBy } from './ui'

export function CareTab() {
  const [seg, setSeg] = useState<'visits' | 'meds'>('visits')
  return (
    <>
      <h1 className="text-[1.6rem] font-bold">看診用藥</h1>
      <div role="tablist" aria-label="看診或用藥" className="grid grid-cols-2 bg-line/50 rounded-2xl p-1 mt-3">
        {(
          [
            ['visits', '看診紀錄'],
            ['meds', '目前用藥'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} role="tab" type="button" aria-selected={seg === k} onClick={() => setSeg(k)} className={`min-h-12 rounded-xl font-bold ${seg === k ? 'bg-white text-brand shadow-sm' : 'text-sub'}`}>
            {label}
          </button>
        ))}
      </div>
      {seg === 'visits' ? <Visits /> : <Meds />}
    </>
  )
}

/* ───────── 看診紀錄 ───────── */

const emptyVisit = (): NewDoc<'visits'> => ({ date: todayStr(), hospital: '', dept: '', doctor: '', diagnosis: '', orders: '', nextDate: '', companion: '' })

function Visits() {
  const { visits, family } = useFam()
  const [edit, setEdit] = useState<{ id?: string; v: NewDoc<'visits'> } | null>(null)
  const list = useMemo(() => sortVisits(visits), [visits])
  const today = todayStr()
  const add = () => {
    const last = list[0]
    // 新增時沿用上次的醫院、科別、醫師，少打字
    setEdit({ v: { ...emptyVisit(), hospital: last?.hospital || family.profile.hospital, dept: last?.dept ?? '', doctor: last?.doctor ?? '' } })
  }
  return (
    <>
      <Btn className="w-full mt-4 min-h-14" onClick={add}>
        <CalendarPlus size={20} /> 新增看診紀錄
      </Btn>
      {list.length === 0 && <Empty>還沒有看診紀錄。每次回診後花 30 秒記下醫囑，家人就不用一直打電話問。</Empty>}
      <ul className="space-y-3 mt-4">
        {list.map((v) => {
          const nd = v.nextDate ? daysBetween(today, v.nextDate) : null
          return (
            <li key={v.id}>
              <Card>
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <p className="font-bold text-[1.15rem]">{shortDate(v.date)}</p>
                    <p className="text-sub">{[v.hospital, v.dept, v.doctor].filter(Boolean).join('・')}</p>
                  </div>
                  <button type="button" className="w-11 h-11 -mr-2 -mt-1 flex items-center justify-center text-sub" aria-label={`編輯 ${v.date} 看診紀錄`} onClick={() => setEdit({ id: v.id, v })}>
                    <Pencil size={20} />
                  </button>
                </div>
                {v.diagnosis && (
                  <p className="mt-2">
                    <b>診斷：</b>
                    {v.diagnosis}
                  </p>
                )}
                {v.orders && (
                  <p className="mt-1 whitespace-pre-wrap">
                    <b>醫囑：</b>
                    {v.orders}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 mt-2">
                  {v.nextDate && <Chip tone={nd !== null && nd >= 0 ? 'brand' : 'plain'}>下次回診 {shortDate(v.nextDate)}{nd !== null && nd >= 0 ? `・${countdownLabel(nd)}` : ''}</Chip>}
                  {v.companion && <Chip>陪同：{v.companion}</Chip>}
                </div>
                <UpdatedBy m={v} />
              </Card>
            </li>
          )
        })}
      </ul>
      {edit && <VisitSheet init={edit.v} id={edit.id} onClose={() => setEdit(null)} />}
    </>
  )
}

function VisitSheet({ init, id, onClose }: { init: NewDoc<'visits'>; id?: string; onClose: () => void }) {
  const { people } = useFam()
  const [v, setV] = useState(init)
  const { save, remove, busy } = useSave('visits')
  const set = <K extends keyof Visit>(k: K, val: Visit[K]) => setV((x) => ({ ...x, [k]: val }))
  const submit = async () => {
    if (!v.date) return
    if (await save(strip(v), id)) onClose()
  }
  return (
    <Sheet
      title={id ? '編輯看診紀錄' : '新增看診紀錄'}
      onClose={onClose}
      footer={
        <div className="flex gap-2 pb-1">
          {id && (
            <Btn variant="danger" aria-label="刪除這筆看診紀錄" onClick={async () => (await remove(id, `${v.date} 看診`)) && onClose()}>
              <Trash2 size={18} />
            </Btn>
          )}
          <Btn className="flex-1 min-h-14" onClick={submit} disabled={busy || !v.date}>
            儲存
          </Btn>
        </div>
      }
    >
      <Field label="看診日期" type="date" value={v.date} onChange={(e) => set('date', e.target.value)} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="醫院" value={v.hospital} onChange={(e) => set('hospital', e.target.value)} />
        <Field label="科別" placeholder="心臟內科" value={v.dept} onChange={(e) => set('dept', e.target.value)} />
      </div>
      <Field label="醫師" value={v.doctor} onChange={(e) => set('doctor', e.target.value)} />
      <Area label="診斷" rows={2} value={v.diagnosis} onChange={(e) => set('diagnosis', e.target.value)} />
      <Area label="醫囑重點" rows={4} placeholder="血壓藥加量；少吃鹹；兩週後抽血" value={v.orders} onChange={(e) => set('orders', e.target.value)} />
      <Field label="下次回診日期" type="date" value={v.nextDate} onChange={(e) => set('nextDate', e.target.value)} hint="填了就會出現在首頁的回診倒數" />
      <Field label="陪同就診的家人" list="people-list" value={v.companion} onChange={(e) => set('companion', e.target.value)} />
      <datalist id="people-list">
        {people.map((p) => (
          <option key={p.id} value={p.name} />
        ))}
      </datalist>
    </Sheet>
  )
}

/* ───────── 目前用藥 ───────── */

const emptyMed = (): NewDoc<'meds'> => ({ name: '', purpose: '', dose: '', times: [], notes: '', stopped: false })

function Meds() {
  const { meds } = useFam()
  const [edit, setEdit] = useState<{ id?: string; m: NewDoc<'meds'> } | null>(null)
  const [showStopped, setShowStopped] = useState(false)
  const active = meds.filter((m) => !m.stopped).sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name))
  const stopped = meds.filter((m) => m.stopped)
  return (
    <>
      <Btn className="w-full mt-4 min-h-14" onClick={() => setEdit({ m: emptyMed() })}>
        <Plus size={20} /> 新增藥物
      </Btn>
      {active.length > 0 && <TimeTable meds={active} />}
      <SectionTitle>正在服用（{active.length}）</SectionTitle>
      {active.length === 0 && <Empty>還沒有登記藥物。把藥袋上的藥名、用途、劑量記下來，任何家人接手都看得懂。</Empty>}
      <ul className="space-y-3">
        {active.map((m) => (
          <MedCard key={m.id} m={m} onEdit={() => setEdit({ id: m.id, m })} />
        ))}
      </ul>
      {stopped.length > 0 && (
        <>
          <button type="button" className="mt-6 min-h-12 w-full flex items-center justify-between px-1 text-sub font-bold" onClick={() => setShowStopped(!showStopped)} aria-expanded={showStopped}>
            已停藥（{stopped.length}）{showStopped ? <ChevronUp /> : <ChevronDown />}
          </button>
          {showStopped && (
            <ul className="space-y-3 opacity-70">
              {stopped.map((m) => (
                <MedCard key={m.id} m={m} onEdit={() => setEdit({ id: m.id, m })} />
              ))}
            </ul>
          )}
        </>
      )}
      {edit && <MedSheet init={edit.m} id={edit.id} onClose={() => setEdit(null)} />}
    </>
  )
}

const order = (m: Med) => Math.min(...m.times.map((t) => MED_TIMES.findIndex((x) => x.key === t)), 9)

/** 一天的吃藥時段總表，照顧者一眼看懂 */
function TimeTable({ meds }: { meds: Med[] }) {
  return (
    <Card className="mt-4">
      <h2 className="font-bold text-[1.05rem] mb-2">今天什麼時候吃什麼</h2>
      <dl className="space-y-2">
        {MED_TIMES.map(({ key, label }) => {
          const ms = meds.filter((m) => m.times.includes(key))
          if (!ms.length) return null
          return (
            <div key={key} className="flex gap-3">
              <dt className="w-16 shrink-0">
                <Chip tone={key === 'prn' ? 'sun' : 'brand'}>{label}</Chip>
              </dt>
              <dd className="text-[1rem]">{ms.map((m) => m.name + (m.dose ? ` ${m.dose}` : '')).join('、')}</dd>
            </div>
          )
        })}
      </dl>
    </Card>
  )
}

function MedCard({ m, onEdit }: { m: Med; onEdit: () => void }) {
  return (
    <li>
      <Card>
        <div className="flex justify-between items-start gap-2">
          <div className="flex gap-3">
            <span className="w-11 h-11 rounded-2xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
              <Pill size={22} />
            </span>
            <div>
              <p className="font-bold text-[1.15rem] leading-snug">
                {m.name}
                {m.stopped && <span className="ml-2 align-middle"><Chip>已停藥</Chip></span>}
              </p>
              {m.purpose && <p className="text-sub">{m.purpose}</p>}
            </div>
          </div>
          <button type="button" className="w-11 h-11 -mr-2 -mt-1 flex items-center justify-center text-sub" aria-label={`編輯 ${m.name}`} onClick={onEdit}>
            <Pencil size={20} />
          </button>
        </div>
        <div className="flex flex-wrap gap-2 mt-2">
          {m.dose && <Chip tone="plain">{m.dose}</Chip>}
          {m.times.map((t) => (
            <Chip key={t} tone={t === 'prn' ? 'sun' : 'brand'}>
              {MED_TIMES.find((x) => x.key === t)?.label}
            </Chip>
          ))}
        </div>
        {m.notes && <p className="mt-2 rounded-xl bg-sun-soft text-sun px-3 py-1.5 text-[0.95rem]">注意：{m.notes}</p>}
        <UpdatedBy m={m} />
      </Card>
    </li>
  )
}

function MedSheet({ init, id, onClose }: { init: NewDoc<'meds'>; id?: string; onClose: () => void }) {
  const [m, setM] = useState(init)
  const { save, remove, busy } = useSave('meds')
  const set = <K extends keyof Med>(k: K, v: Med[K]) => setM((x) => ({ ...x, [k]: v }))
  const toggle = (t: MedTime) => set('times', m.times.includes(t) ? m.times.filter((x) => x !== t) : [...m.times, t])
  const submit = async () => {
    if (!m.name.trim()) return
    if (await save(strip({ ...m, name: m.name.trim() }), id)) onClose()
  }
  return (
    <Sheet
      title={id ? '編輯藥物' : '新增藥物'}
      onClose={onClose}
      footer={
        <div className="flex gap-2 pb-1">
          {id && (
            <Btn variant="danger" aria-label="刪除這個藥物" onClick={async () => (await remove(id, m.name)) && onClose()}>
              <Trash2 size={18} />
            </Btn>
          )}
          <Btn className="flex-1 min-h-14" onClick={submit} disabled={busy || !m.name.trim()}>
            儲存
          </Btn>
        </div>
      }
    >
      <Field label="藥名" placeholder="脈優錠 5mg" value={m.name} onChange={(e) => set('name', e.target.value)} />
      <Field label="用途" placeholder="降血壓" value={m.purpose} onChange={(e) => set('purpose', e.target.value)} />
      <Field label="劑量" placeholder="1 顆" value={m.dose} onChange={(e) => set('dose', e.target.value)} />
      <fieldset>
        <legend className="block text-[0.95rem] font-semibold text-sub mb-1">服用時段（可複選）</legend>
        <div className="flex flex-wrap gap-2">
          {MED_TIMES.map(({ key, label }) => {
            const on = m.times.includes(key)
            return (
              <button key={key} type="button" aria-pressed={on} onClick={() => toggle(key)} className={`min-h-12 min-w-16 px-4 rounded-2xl font-bold border ${on ? 'bg-brand text-white border-brand' : 'bg-white text-sub border-line'}`}>
                {label}
              </button>
            )
          })}
        </div>
      </fieldset>
      <Area label="注意事項" rows={2} placeholder="飯後吃；不可與葡萄柚汁一起" value={m.notes} onChange={(e) => set('notes', e.target.value)} />
      <label className="flex items-center gap-3 min-h-12 bg-white rounded-2xl border border-line px-4">
        <input type="checkbox" className="w-6 h-6 accent-[var(--color-brand)]" checked={m.stopped} onChange={(e) => set('stopped', e.target.checked)} />
        <span className="font-semibold">已停藥（保留紀錄，不列入目前用藥）</span>
      </label>
    </Sheet>
  )
}

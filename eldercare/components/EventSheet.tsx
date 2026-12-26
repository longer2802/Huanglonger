'use client'
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { EVENT_KINDS, HELP_TYPES, type CareEvent, type EventKind } from '@/lib/types'
import type { NewDoc } from '@/lib/store'
import { todayStr } from '@/lib/dates'
import { useFam } from './useFamily'
import { strip, useSave } from './useSave'
import { Area, Btn, Field, Select, Sheet } from './ui'

export const emptyEvent = (p: Partial<NewDoc<'events'>> = {}): NewDoc<'events'> => ({ date: todayStr(), time: '', kind: 'followup', title: '', place: '', note: '', assignee: '', helpType: '', ...p })

const PLACEHOLDER: Record<EventKind, string> = {
  visit: '臺大醫院 心臟內科',
  followup: '臺大醫院 心臟內科 回診',
  surgery: '白內障手術（右眼）',
  family: '小妹回家探望',
  help: '例如：早上送阿嬤去醫院、晚上換班',
  other: '申請長照評估',
}

/** 新增／修改行事曆行程（請家人協助也用這個） */
export function EventSheet({ init, id, onClose, helpOnly }: { init: NewDoc<'events'>; id?: string; onClose: () => void; helpOnly?: boolean }) {
  const { people, user } = useFam()
  const [e, setE] = useState(init)
  const { save, remove, busy } = useSave('events')
  const set = <K extends keyof CareEvent>(k: K, v: CareEvent[K]) => setE((x) => ({ ...x, [k]: v }))
  const help = e.kind === 'help'
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(e.date) && (help ? !!e.helpType : !!e.title.trim())
  const kinds = helpOnly ? EVENT_KINDS.filter((k) => k.key === 'help') : EVENT_KINDS
  const title = help ? (id ? '修改協助請求' : '請家人協助') : id ? '修改行程' : '新增行程'
  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <div className="flex gap-2 pb-1">
          {id && (
            <Btn variant="danger" aria-label="刪除這個行程" onClick={async () => (await remove(id, e.title || e.helpType || '這個行程')) && onClose()}>
              <Trash2 size={18} />
            </Btn>
          )}
          <Btn
            className="flex-1 min-h-14"
            disabled={busy || !valid}
            onClick={async () => valid && (await save(strip({ ...e, title: e.title.trim(), place: e.place.trim(), helpType: help ? e.helpType : '' }), id)) && onClose()}
          >
            {help && !id ? '發出請求' : '儲存'}
          </Btn>
        </div>
      }
    >
      {!helpOnly && (
        <fieldset>
          <legend className="block text-[0.95rem] font-semibold text-sub mb-1">類型</legend>
          <div className="flex flex-wrap gap-2">
            {kinds.map((k) => (
              <button
                key={k.key}
                type="button"
                aria-pressed={e.kind === k.key}
                onClick={() => setE((x) => ({ ...x, kind: k.key, helpType: k.key === 'help' ? x.helpType || HELP_TYPES[1] : '' }))}
                className={`press min-h-12 px-4 rounded-full border font-semibold ${e.kind === k.key ? (k.key === 'help' ? 'bg-sun-soft text-sun border-accent' : 'bg-brand text-white border-brand') : 'bg-white border-line text-sub'}`}
              >
                {k.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {help && (
        <fieldset>
          <legend className="block text-[0.95rem] font-semibold text-sub mb-1">需要協助什麼</legend>
          <div className="grid grid-cols-2 gap-2">
            {HELP_TYPES.map((t) => (
              <button key={t} type="button" aria-pressed={e.helpType === t} onClick={() => set('helpType', t)} className={`press min-h-12 rounded-[14px] border font-semibold ${e.helpType === t ? 'bg-sun-soft text-sun border-accent' : 'bg-white border-line text-sub'}`}>
                {t}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="日期" required type="date" value={e.date} onChange={(x) => set('date', x.target.value)} />
        <Field label="時間（選填）" type="time" value={e.time} onChange={(x) => set('time', x.target.value)} />
      </div>
      <Field label={help ? '說明（選填）' : '內容'} placeholder={PLACEHOLDER[e.kind]} value={e.title} onChange={(x) => set('title', x.target.value)} />
      <Field label="地點（選填）" placeholder={help ? '阿嬤家 → 臺大醫院' : '臺大醫院 西址 2 樓'} value={e.place} onChange={(x) => set('place', x.target.value)} />
      <Select
        label={help ? '由誰負責' : '誰陪同／負責（選填）'}
        value={e.assignee}
        onChange={(x) => set('assignee', x.target.value)}
        options={[{ value: '', label: help ? '尚未決定（請家人認領）' : '未定' }, ...people.map((p) => ({ value: p.id, label: p.id === user.uid ? `${p.name}（我）` : p.name }))]}
      />
      <Area label="備註（選填）" rows={2} placeholder={help ? '要帶健保卡、記得空腹' : '要空腹、帶上次的檢查報告'} value={e.note} onChange={(x) => set('note', x.target.value)} />
    </Sheet>
  )
}

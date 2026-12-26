'use client'
import { useState } from 'react'
import { Ambulance, HandHelping, MapPin, Pencil, Phone, Plus, Trash2, UserRoundCheck } from 'lucide-react'
import { CONTACT_ROLES, type Backup, type Contact } from '@/lib/types'
import type { NewDoc } from '@/lib/store'
import { useFam } from './useFamily'
import { strip, useSave } from './useSave'
import { AppHeader, Area, Btn, Card, Chip, Empty, Field, SectionTitle, Select, Sheet, UpdatedBy } from './ui'
import { useIntentAction } from './intent'
import type { Tab } from './BottomNav'
import { EventSheet, emptyEvent } from './EventSheet'
import { ItemCard } from './CalendarTab'
import { buildCalendar, upcoming } from '@/lib/calendar'
import { todayStr } from '@/lib/dates'

const telHref = (phone: string) => `tel:${phone.replace(/[^\d+#*,]/g, '')}`
const ROLE_ORDER = (r: string) => {
  const i = (CONTACT_ROLES as readonly string[]).indexOf(r)
  return i < 0 ? 99 : i
}

export function SosTab({ onTab }: { onTab: (t: Tab) => void }) {
  const { contacts, backups, events } = useFam()
  const [help, setHelp] = useState<{ id?: string; e: NewDoc<'events'> } | null>(null)
  useIntentAction('help', () => setHelp({ e: emptyEvent({ kind: 'help', helpType: '接送' }) }))
  useIntentAction('contact', () => setEc({ c: { name: '', role: CONTACT_ROLES[0], phone: '', note: '' } }))
  const helps = upcoming(buildCalendar([], events.filter((e) => e.kind === 'help')), todayStr(), 60)
  const [ec, setEc] = useState<{ id?: string; c: NewDoc<'contacts'> } | null>(null)
  const [eb, setEb] = useState<{ id?: string; b: NewDoc<'backups'> } | null>(null)
  const list = [...contacts].sort((a, b) => ROLE_ORDER(a.role) - ROLE_ORDER(b.role))
  const support = backups.filter((b) => b.kind === 'support')
  const places = backups.filter((b) => b.kind === 'place')

  return (
    <>
      <AppHeader title="緊急備援" sub="緊急電話、臨時支援與重要物品" />
      <div className="lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
      <div>
      <a href="tel:119" className="press mt-3 flex items-center gap-4 rounded-[22px] bg-alert text-white px-5 min-h-[4.5rem] shadow-[var(--shadow-soft)]">
        <Ambulance size={36} />
        <span>
          <b className="text-[1.5rem] block leading-tight">撥打 119</b>
          <span className="text-white/90">緊急救護、送醫</span>
        </span>
      </a>

      {/* 請家人協助：交接班、接送，會特別標示在行事曆上 */}
      <SectionTitle
        action={
          <button type="button" className="press min-h-12 px-2 rounded-xl text-brand font-semibold" onClick={() => onTab('cal')}>
            看行事曆
          </button>
        }
      >
        請家人協助
      </SectionTitle>
      <Btn className="w-full min-h-[3.75rem] text-[1.08rem] rounded-[18px] !bg-sun-soft !text-sun border-2 border-accent !shadow-none" onClick={() => setHelp({ e: emptyEvent({ kind: 'help', helpType: '接送' }) })}>
        <HandHelping size={24} /> 請家人協助（交接班、接送）
      </Btn>
      <p className="text-center text-faint text-[0.85rem] mt-1">會出現在行事曆並通知所有家人，可指定由誰負責</p>
      {helps.length > 0 && (
        <ul className="space-y-2.5 mt-3" aria-label="協助請求">
          {helps.map((i) => (
            <ItemCard key={i.key} i={i} showDate onEdit={() => i.event && setHelp({ id: i.event.id, e: strip(i.event) })} />
          ))}
        </ul>
      )}

      <SectionTitle
        action={
          <button type="button" className="press min-h-12 px-2 -mr-2 rounded-xl text-brand font-semibold flex items-center gap-1" onClick={() => setEc({ c: { name: '', role: CONTACT_ROLES[0], phone: '', note: '' } })}>
            <Plus size={18} /> 新增
          </button>
        }
      >
        緊急聯絡人
      </SectionTitle>
      {list.length === 0 && <Empty icon={Phone}>加入醫院急診、主治科別、主要照顧者、鄰居、里長、照服員的電話，緊急時一鍵直撥。</Empty>}
      <ul className="space-y-2.5">
        {list.map((c) => (
          <li key={c.id}>
            <Card className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <Chip tone={c.role === '醫院急診' ? 'alert' : 'brand'}>{c.role}</Chip>
                <p className="font-bold text-[1.15rem] mt-1 truncate">{c.name}</p>
                <p className="text-sub tabular-nums">{c.phone}</p>
                {c.note && <p className="text-sub text-[0.9rem]">{c.note}</p>}
                <UpdatedBy m={c} />
              </div>
              <div className="flex flex-col items-center gap-1 shrink-0">
                {c.phone && (
                  <a href={telHref(c.phone)} aria-label={`撥電話給 ${c.name}`} className="w-16 h-16 rounded-full bg-leaf text-white flex items-center justify-center shadow-[var(--shadow-soft)] press">
                    <Phone size={28} />
                  </a>
                )}
                <button type="button" aria-label={`編輯 ${c.name}`} className="min-h-9 px-2 text-sub text-[0.85rem] flex items-center gap-1" onClick={() => setEc({ id: c.id, c })}>
                  <Pencil size={14} /> 編輯
                </button>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      </div>
      <div>
      <SectionTitle
        action={
          <button type="button" className="press min-h-12 px-2 -mr-2 rounded-xl text-brand font-semibold flex items-center gap-1" onClick={() => setEb({ b: { kind: 'support', title: '', detail: '', phone: '' } })}>
            <Plus size={18} /> 新增
          </button>
        }
      >
        臨時誰能支援
      </SectionTitle>
      {support.length === 0 && <Empty>例如：「小妹：平日下午可以請假接送」。</Empty>}
      <ul className="space-y-2.5">
        {support.map((b) => (
          <BackupCard key={b.id} b={b} onEdit={() => setEb({ id: b.id, b })} />
        ))}
      </ul>

      <SectionTitle
        action={
          <button type="button" className="press min-h-12 px-2 -mr-2 rounded-xl text-brand font-semibold flex items-center gap-1" onClick={() => setEb({ b: { kind: 'place', title: '', detail: '', phone: '' } })}>
            <Plus size={18} /> 新增
          </button>
        }
      >
        重要物品放哪裡
      </SectionTitle>
      {places.length === 0 && (
        <Empty>
          記下健保卡、身分證、保單、常用備藥放在哪裡，
          <br />
          緊急送醫時不用到處找。
        </Empty>
      )}
      <div className="flex flex-wrap gap-2 mb-3">
        {['健保卡', '身分證', '保單', '常用備藥', '重大傷病卡'].filter((t) => !places.some((p) => p.title === t)).map((t) => (
          <button key={t} type="button" className="press min-h-12 px-3.5 rounded-full border border-dashed border-brand/50 text-brand text-[0.9rem] font-semibold" onClick={() => setEb({ b: { kind: 'place', title: t, detail: '', phone: '' } })}>
            + {t}
          </button>
        ))}
      </div>
      <ul className="space-y-2.5">
        {places.map((b) => (
          <BackupCard key={b.id} b={b} onEdit={() => setEb({ id: b.id, b })} />
        ))}
      </ul>

      </div>
      </div>
      {help && <EventSheet init={help.e} id={help.id} helpOnly onClose={() => setHelp(null)} />}
      {ec && <ContactSheet init={ec.c} id={ec.id} onClose={() => setEc(null)} />}
      {eb && <BackupSheet init={eb.b} id={eb.id} onClose={() => setEb(null)} />}
    </>
  )
}

function BackupCard({ b, onEdit }: { b: Backup; onEdit: () => void }) {
  const Icon = b.kind === 'support' ? UserRoundCheck : MapPin
  return (
    <li>
      <Card className="flex gap-3 items-start">
        <span className="w-11 h-11 rounded-[13px] bg-brand-soft text-brand flex items-center justify-center shrink-0">
          <Icon size={22} />
        </span>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-[1.1rem]">{b.title}</p>
          <p className="whitespace-pre-wrap">{b.detail}</p>
          <UpdatedBy m={b} />
        </div>
        <div className="flex flex-col items-center gap-1 shrink-0">
          {b.phone && (
            <a href={telHref(b.phone)} aria-label={`撥電話給 ${b.title}`} className="w-12 h-12 rounded-full bg-leaf text-white flex items-center justify-center">
              <Phone size={22} />
            </a>
          )}
          <button type="button" aria-label={`編輯 ${b.title}`} className="press w-12 h-12 rounded-full flex items-center justify-center text-sub" onClick={onEdit}>
            <Pencil size={18} />
          </button>
        </div>
      </Card>
    </li>
  )
}

function ContactSheet({ init, id, onClose }: { init: NewDoc<'contacts'>; id?: string; onClose: () => void }) {
  const [c, setC] = useState(init)
  const { save, remove, busy } = useSave('contacts')
  const set = <K extends keyof Contact>(k: K, v: Contact[K]) => setC((x) => ({ ...x, [k]: v }))
  const valid = c.name.trim() && c.phone.trim()
  return (
    <Sheet
      title={id ? '編輯聯絡人' : '新增緊急聯絡人'}
      onClose={onClose}
      footer={
        <div className="flex gap-2 pb-1">
          {id && (
            <Btn variant="danger" aria-label="刪除這位聯絡人" onClick={async () => (await remove(id, c.name)) && onClose()}>
              <Trash2 size={18} />
            </Btn>
          )}
          <Btn className="flex-1 min-h-14" disabled={busy || !valid} onClick={async () => valid && (await save(strip({ ...c, name: c.name.trim(), phone: c.phone.trim() }), id)) && onClose()}>
            儲存
          </Btn>
        </div>
      }
    >
      <Select label="身分" options={CONTACT_ROLES.map((r) => ({ value: r, label: r }))} value={c.role} onChange={(e) => set('role', e.target.value)} />
      <Field label="名稱" required placeholder="臺大醫院急診" value={c.name} onChange={(e) => set('name', e.target.value)} />
      <Field label="電話" required type="tel" inputMode="tel" placeholder="02-2312-3456" value={c.phone} onChange={(e) => set('phone', e.target.value)} />
      <Area label="備註" rows={2} placeholder="分機、適合聯絡的時段" value={c.note} onChange={(e) => set('note', e.target.value)} />
    </Sheet>
  )
}

function BackupSheet({ init, id, onClose }: { init: NewDoc<'backups'>; id?: string; onClose: () => void }) {
  const [b, setB] = useState(init)
  const { save, remove, busy } = useSave('backups')
  const set = <K extends keyof Backup>(k: K, v: Backup[K]) => setB((x) => ({ ...x, [k]: v }))
  const support = b.kind === 'support'
  const valid = b.title.trim() && b.detail.trim()
  return (
    <Sheet
      title={support ? '誰能支援' : '物品放置位置'}
      onClose={onClose}
      footer={
        <div className="flex gap-2 pb-1">
          {id && (
            <Btn variant="danger" aria-label="刪除這筆" onClick={async () => (await remove(id, b.title)) && onClose()}>
              <Trash2 size={18} />
            </Btn>
          )}
          <Btn className="flex-1 min-h-14" disabled={busy || !valid} onClick={async () => valid && (await save(strip({ ...b, title: b.title.trim() }), id)) && onClose()}>
            儲存
          </Btn>
        </div>
      }
    >
      <Field label={support ? '誰' : '物品'} placeholder={support ? '小妹' : '健保卡'} value={b.title} onChange={(e) => set('title', e.target.value)} />
      <Area label={support ? '能支援什麼、什麼時段' : '放在哪裡'} placeholder={support ? '平日下午可請假接送就醫' : '客廳電視櫃左邊第二個抽屜的藍色夾鏈袋'} value={b.detail} onChange={(e) => set('detail', e.target.value)} />
      {support && <Field label="電話（選填）" type="tel" inputMode="tel" value={b.phone} onChange={(e) => set('phone', e.target.value)} />}
    </Sheet>
  )
}

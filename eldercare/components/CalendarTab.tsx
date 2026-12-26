'use client'
import { useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, HandHelping, MapPin, Plus, UserRound } from 'lucide-react'
import { buildCalendar, helpLabel, itemsOn, kindLabel, monthGrid, upcoming, type CalItem } from '@/lib/calendar'
import { countdownLabel, daysBetween, shortDate, todayStr } from '@/lib/dates'
import type { EventKind } from '@/lib/types'
import type { NewDoc } from '@/lib/store'
import type { Tab } from './BottomNav'
import { useFam } from './useFamily'
import { useSave, strip } from './useSave'
import { AppHeader, Btn, Card, Empty, SectionTitle, UpdatedBy } from './ui'
import { useIntentAction } from './intent'
import { EventSheet, emptyEvent } from './EventSheet'

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
export const KIND_STYLE: Record<EventKind, { dot: string; chip: string }> = {
  visit: { dot: 'bg-brand', chip: 'bg-brand-soft text-brand' },
  followup: { dot: 'bg-brand', chip: 'bg-brand-soft text-brand' },
  surgery: { dot: 'bg-alert', chip: 'bg-alert-soft text-alert' },
  family: { dot: 'bg-leaf', chip: 'bg-leaf-soft text-leaf' },
  help: { dot: 'bg-sun', chip: 'bg-sun-soft text-sun' },
  other: { dot: 'bg-faint', chip: 'bg-line/60 text-sub' },
}

export function CalendarTab({ focus, onTab }: { focus?: string; onTab: (t: Tab) => void }) {
  const { visits, events } = useFam()
  const today = todayStr()
  const [sel, setSel] = useState(focus || today)
  const [ym, setYm] = useState(() => ({ y: +(focus || today).slice(0, 4), m: +(focus || today).slice(5, 7) }))
  const [edit, setEdit] = useState<{ id?: string; e: NewDoc<'events'> } | null>(null)
  const items = useMemo(() => buildCalendar(visits, events), [visits, events])
  const grid = useMemo(() => monthGrid(ym.y, ym.m), [ym])
  const byDate = useMemo(() => {
    const m = new Map<string, CalItem[]>()
    for (const i of items) m.set(i.date, [...(m.get(i.date) ?? []), i])
    return m
  }, [items])
  const dayItems = itemsOn(items, sel)
  const soon = upcoming(items, today, 30).filter((i) => i.date !== sel)
  const move = (d: number) => setYm(({ y, m }) => (m + d < 1 ? { y: y - 1, m: 12 } : m + d > 12 ? { y: y + 1, m: 1 } : { y, m: m + d }))
  useIntentAction('event', () => setEdit({ e: emptyEvent({ date: today }) }))
  const pick = (date: string) => {
    setSel(date)
    setYm({ y: +date.slice(0, 4), m: +date.slice(5, 7) })
  }

  return (
    <>
      <AppHeader
        title="行事曆"
        sub="看診、回診、手術、探望與交接"
        action={
          <Btn className="px-4" onClick={() => setEdit({ e: emptyEvent({ date: sel }) })}>
            <Plus size={18} /> 新增行程
          </Btn>
        }
      />

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:items-start">
      <div>
      <Card className="mt-3 !p-2.5 sm:!p-3.5" aria-label="月曆">
        <div className="flex items-center justify-between mb-1">
          <button type="button" onClick={() => move(-1)} aria-label="上個月" className="press w-12 h-12 rounded-full flex items-center justify-center text-sub hover:bg-line/50">
            <ChevronLeft />
          </button>
          <p className="font-bold text-[1.15rem]" aria-live="polite">
            {ym.y} 年 {ym.m} 月
          </p>
          <button type="button" onClick={() => move(1)} aria-label="下個月" className="press w-12 h-12 rounded-full flex items-center justify-center text-sub hover:bg-line/50">
            <ChevronRight />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center text-[0.8rem] text-faint font-semibold">
          {WEEK.map((w) => (
            <span key={w} className="py-1">
              {w}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {grid.map(({ date, inMonth }) => {
            const list = byDate.get(date) ?? []
            const help = list.some((i) => i.kind === 'help')
            const isSel = date === sel
            const isToday = date === today
            const kinds = [...new Set(list.filter((i) => i.kind !== 'help').map((i) => i.kind))].slice(0, 3)
            return (
              <button
                key={date}
                type="button"
                onClick={() => pick(date)}
                aria-label={`${shortDate(date)}${list.length ? `，${list.length} 個行程` : ''}${help ? '，有協助交接' : ''}`}
                aria-pressed={isSel}
                className={`press relative mx-auto w-full max-w-[3.2rem] h-[3rem] rounded-[13px] flex flex-col items-center justify-start pt-1 ${isSel ? 'bg-brand text-white' : help ? 'bg-sun-soft ring-2 ring-accent' : ''} ${inMonth ? '' : 'opacity-35'}`}
              >
                <span className={`text-[1rem] leading-6 tabular-nums ${isToday && !isSel ? 'font-bold text-brand underline underline-offset-4' : ''}`}>{+date.slice(8, 10)}</span>
                <span className="flex gap-0.5 h-2 items-center">
                  {help && <span className={`text-[0.6rem] font-bold leading-none ${isSel ? 'text-white' : 'text-sun'}`}>協</span>}
                  {kinds.map((k) => (
                    <span key={k} className={`w-1.5 h-1.5 rounded-full ${isSel ? 'bg-white' : KIND_STYLE[k].dot}`} />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
        <Legend />
      </Card>
      </div>
      <div>

      <SectionTitle
        action={
          sel !== today ? (
            <button type="button" className="press min-h-12 px-2 rounded-xl text-brand font-semibold" onClick={() => pick(today)}>
              回到今天
            </button>
          ) : undefined
        }
      >
        {shortDate(sel)}
        {sel === today ? '・今天' : ''}
      </SectionTitle>
      {dayItems.length === 0 ? (
        <Empty icon={CalendarDays}>這天沒有行程。按「新增行程」記下看診、回診、手術或探望。</Empty>
      ) : (
        <ul className="space-y-2.5">
          {dayItems.map((i) => (
            <ItemCard key={i.key} i={i} onEdit={() => (i.event ? setEdit({ id: i.event.id, e: strip(i.event) }) : onTab('records'))} />
          ))}
        </ul>
      )}

      <SectionTitle>接下來 30 天</SectionTitle>
      {soon.length === 0 ? (
        <Empty>接下來 30 天沒有其他行程。</Empty>
      ) : (
        <ul className="space-y-2.5">
          {soon.map((i) => (
            <ItemCard key={i.key} i={i} showDate onPick={() => pick(i.date)} onEdit={() => (i.event ? setEdit({ id: i.event.id, e: strip(i.event) }) : onTab('records'))} />
          ))}
        </ul>
      )}

      </div>
      </div>
      {edit && <EventSheet init={edit.e} id={edit.id} onClose={() => setEdit(null)} />}
    </>
  )
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 px-1 text-[0.8rem] text-sub">
      <span className="flex items-center gap-1">
        <i className="w-2 h-2 rounded-full bg-brand" /> 看診／回診
      </span>
      <span className="flex items-center gap-1">
        <i className="w-2 h-2 rounded-full bg-alert" /> 手術
      </span>
      <span className="flex items-center gap-1">
        <i className="w-2 h-2 rounded-full bg-leaf" /> 探望
      </span>
      <span className="flex items-center gap-1">
        <i className="w-3 h-3 rounded bg-sun-soft ring-2 ring-accent" /> 交接班／接送
      </span>
    </div>
  )
}

/** 一個行程；協助類會特別標出「由誰負責」並可「我來負責」 */
export function ItemCard({ i, showDate, onEdit, onPick }: { i: CalItem; showDate?: boolean; onEdit: () => void; onPick?: () => void }) {
  const { nameOf, user } = useFam()
  const { save, busy } = useSave('events')
  const help = i.kind === 'help'
  const d = daysBetween(todayStr(), i.date)
  return (
    <li>
      <Card className={help ? '!border-accent border-2 !bg-sun-soft/50' : ''} aria-label={`${kindLabel(i.kind)} ${shortDate(i.date)}`}>
        <div className="flex items-start gap-3">
          <button type="button" onClick={onPick} disabled={!onPick} className="w-14 shrink-0 text-center disabled:cursor-default">
            <span className={`block rounded-xl px-1 py-0.5 text-[0.8rem] font-bold ${KIND_STYLE[i.kind].chip}`}>{help ? i.helpType || '協助' : kindLabel(i.kind)}</span>
            <span className="block mt-1 font-bold tabular-nums">{i.time || '全天'}</span>
          </button>
          <div className="flex-1 min-w-0">
            {showDate && (
              <p className="text-[0.85rem] text-sub font-semibold">
                {shortDate(i.date)}・{countdownLabel(d)}
              </p>
            )}
            {help ? (
              <p className={`font-bold text-[1.1rem] flex items-center gap-1.5 ${i.assignee ? 'text-ink' : 'text-sun'}`}>
                <HandHelping size={20} className="text-sun shrink-0" /> {helpLabel(i, nameOf)}
              </p>
            ) : (
              <p className="font-bold text-[1.1rem]">{i.title}</p>
            )}
            {help && i.title && <p>{i.title}</p>}
            {i.place && (
              <p className="text-sub flex items-center gap-1">
                <MapPin size={15} className="shrink-0" /> {i.place}
              </p>
            )}
            {!help && i.assignee && (
              <p className="text-sub flex items-center gap-1">
                <UserRound size={15} className="shrink-0" /> {nameOf(i.assignee)} 陪同
              </p>
            )}
            {i.note && <p className="text-sub text-[0.95rem] whitespace-pre-wrap">{i.note}</p>}
            {i.fromVisit && <p className="text-[0.8rem] text-faint mt-1">來自看診紀錄（到「紀錄 → 看診紀錄」修改）</p>}
            {i.event && <UpdatedBy m={i.event} />}
            {help && !i.assignee && i.event && d >= 0 && (
              <Btn variant="leaf" className="mt-2" disabled={busy} onClick={() => save({ ...strip(i.event!), assignee: user.uid }, i.event!.id)}>
                我來負責
              </Btn>
            )}
          </div>
          <button type="button" onClick={onEdit} className="press min-h-12 px-2 -mr-2 rounded-xl text-brand font-semibold text-[0.95rem] shrink-0" aria-label={`修改 ${shortDate(i.date)} ${help ? i.helpType : i.title}`}>
            {i.fromVisit ? '查看' : '修改'}
          </button>
        </div>
      </Card>
    </li>
  )
}

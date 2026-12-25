'use client'
import { useMemo, useState } from 'react'
import { CalendarClock, ChevronDown, ClipboardCopy, Pencil, Pill, TriangleAlert, Users, Wallet, Hospital, Plus, LogOut } from 'lucide-react'
import { ageFrom, countdownLabel, shortDate, todayStr } from '@/lib/dates'
import { money, openDebts } from '@/lib/expenses'
import { nextAppointment } from '@/lib/handover'
import { buildCalendar, helpLabel, kindLabel, upcoming } from '@/lib/calendar'
import type { Family } from '@/lib/types'
import type { Tab } from './BottomNav'
import { useFam } from './useFamily'
import { Btn, Card, Chip, SectionTitle, Sheet, UpdatedBy } from './ui'
import { HandoverSheet } from './HandoverSheet'
import { ProfileSheet } from './ProfileSheet'
import { FamilySheet } from './FamilySheet'
import { Bellbutton, NoticeCard, NoticeSheet, type NoticeState } from './Notices'

export function Overview({ families, onSwitch, onAdd, onTab, notices }: { families: Family[]; onSwitch: (id: string) => void; onAdd: () => void; onTab: (t: Tab) => void; notices: NoticeState }) {
  const { family, visits, meds, expenses, events, nameOf, store } = useFam()
  const [sheet, setSheet] = useState<'handover' | 'profile' | 'family' | 'switch' | 'notices' | null>(null)
  const p = family.profile
  const today = todayStr()
  const next = useMemo(() => nextAppointment(visits, today), [visits, today])
  const week = useMemo(() => upcoming(buildCalendar(visits, events), today, 7), [visits, events, today])
  const activeMeds = meds.filter((m) => !m.stopped)
  const debts = useMemo(() => openDebts(expenses), [expenses])
  const age = ageFrom(p.birthYear)
  const who = [p.title, p.name].filter(Boolean).join(' ') || '長輩'

  return (
    <>
      <header className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => setSheet('switch')} className="min-h-11 flex items-center gap-1 text-sub font-semibold text-[0.95rem] truncate" aria-label="切換照護空間">
          <span className="truncate">{family.name}</span>
          <ChevronDown size={18} className="shrink-0" />
        </button>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={() => setSheet('family')} className="min-h-11 px-3 rounded-full bg-white border border-line flex items-center gap-1.5 text-[0.9rem] font-semibold text-sub">
            <Users size={18} /> 家人與邀請
          </button>
          <Bellbutton count={notices.unread.length} onClick={() => setSheet('notices')} />
        </div>
      </header>

      <NoticeCard s={notices} onAll={() => setSheet('notices')} />

      {/* 長輩名片 */}
      <Card className="mt-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-[1.75rem] font-bold leading-tight">{who}</h1>
            <p className="text-sub mt-1">{[age !== undefined ? `${age} 歲` : '', p.bloodType ? `血型 ${p.bloodType}` : ''].filter(Boolean).join('・') || '基本資料尚未填寫'}</p>
          </div>
          <Btn variant="ghost" className="min-h-11 px-3 text-[0.9rem]" onClick={() => setSheet('profile')} aria-label="編輯長輩資料">
            <Pencil size={16} /> 編輯
          </Btn>
        </div>
        <div className="mt-3 space-y-2">
          <div className={`rounded-2xl px-3 py-2 ${p.allergies ? 'bg-alert-soft text-alert' : 'bg-line/40 text-sub'}`}>
            <p className="font-bold flex items-center gap-1.5">
              <TriangleAlert size={18} /> 過敏
            </p>
            <p className="text-[1rem]">{p.allergies || '尚未填寫（若無過敏可填「無」）'}</p>
          </div>
          {p.chronic && (
            <p>
              <b className="text-sub">慢性病：</b>
              {p.chronic}
            </p>
          )}
          {(p.hospital || p.doctor) && (
            <p className="flex items-center gap-1.5">
              <Hospital size={18} className="text-sub shrink-0" />
              {[p.hospital, p.doctor].filter(Boolean).join('・')}
            </p>
          )}
        </div>
      </Card>

      {/* 回診倒數（置頂） */}
      <Card className={`mt-3 ${next && next.days <= 3 ? 'border-brand bg-brand-soft' : ''}`} aria-label="最近一次回診">
        <div className="flex items-center gap-3">
          <span className="w-14 h-14 rounded-2xl bg-brand text-white flex flex-col items-center justify-center shrink-0">
            <CalendarClock size={26} />
          </span>
          {next ? (
            <div className="min-w-0">
              <p className="text-sub text-[0.9rem] font-semibold">下次回診</p>
              <p className="text-[1.35rem] font-bold leading-tight">
                {shortDate(next.date)} <span className="text-brand whitespace-nowrap">{countdownLabel(next.days)}</span>
              </p>
              <p className="text-sub truncate">{[next.visit.hospital, next.visit.dept, next.visit.doctor].filter(Boolean).join(' ')}</p>
            </div>
          ) : (
            <div>
              <p className="font-bold text-[1.1rem]">目前沒有排定的回診</p>
              <button type="button" className="text-brand font-semibold min-h-11" onClick={() => onTab('care')}>
                新增看診紀錄並填寫下次回診 →
              </button>
            </div>
          )}
        </div>
      </Card>

      {/* 7 天內的行程（協助類特別標示） */}
      <Card className="mt-3" aria-label="近 7 天行程">
        <div className="flex items-center justify-between">
          <p className="font-bold text-[1.1rem]">近 7 天行程</p>
          <button type="button" className="min-h-11 px-2 -mr-2 text-brand font-semibold text-[0.95rem]" onClick={() => onTab('cal')}>
            行事曆 →
          </button>
        </div>
        {week.length === 0 ? (
          <p className="text-sub">這 7 天沒有行程。</p>
        ) : (
          <ul className="space-y-1.5 mt-1">
            {week.slice(0, 4).map((i) => (
              <li key={i.key} className={`flex gap-2 items-baseline rounded-xl px-2 py-1.5 ${i.kind === 'help' ? 'bg-sun-soft' : ''}`}>
                <span className="font-semibold tabular-nums whitespace-nowrap">{shortDate(i.date)}</span>
                <span className="min-w-0">
                  <span className={`font-bold mr-1 ${i.kind === 'help' ? 'text-sun' : i.kind === 'surgery' ? 'text-alert' : 'text-brand'}`}>{i.kind === 'help' ? i.helpType || '協助' : kindLabel(i.kind)}</span>
                  {i.kind === 'help' ? helpLabel(i, nameOf).replace(/^[^・]+・/, '') : i.title}
                  {i.time && <span className="text-sub"> {i.time}</span>}
                </span>
              </li>
            ))}
            {week.length > 4 && <li className="text-sub text-[0.9rem] px-2">還有 {week.length - 4} 個行程</li>}
          </ul>
        )}
      </Card>

      {/* 核心：一鍵交接 */}
      <Btn className="w-full mt-4 min-h-16 text-[1.2rem] rounded-3xl" onClick={() => setSheet('handover')}>
        <ClipboardCopy size={24} /> 一鍵產出交接現況
      </Btn>
      <p className="text-center text-faint text-[0.85rem] mt-1">整理成文字，直接貼到 LINE 家庭群組</p>

      <SectionTitle
        action={
          <button type="button" className="text-brand font-semibold min-h-11 px-2" onClick={() => setSheet('profile')}>
            更新
          </button>
        }
      >
        近期病況重點
      </SectionTitle>
      <Card>
        <p className="whitespace-pre-wrap text-[1.05rem]">{p.notes || '還沒有寫下近期病況。點「更新」記下最近要注意的事，例如血壓偏高、最近跌倒過。'}</p>
        <UpdatedBy m={family} />
      </Card>

      <div className="grid grid-cols-2 gap-3 mt-4">
        <button type="button" onClick={() => onTab('care')} className="text-left">
          <Card className="h-full">
            <Pill className="text-brand" />
            <p className="text-[1.6rem] font-bold mt-1">{activeMeds.length} 種</p>
            <p className="text-sub text-[0.9rem]">目前用藥</p>
          </Card>
        </button>
        <button type="button" onClick={() => onTab('money')} className="text-left">
          <Card className="h-full">
            <Wallet className={debts.length ? 'text-sun' : 'text-leaf'} />
            <p className="text-[1.6rem] font-bold mt-1">{debts.length ? money(debts.reduce((a, d) => a + d.amount, 0)) : '已結清'}</p>
            <p className="text-sub text-[0.9rem]">{debts.length ? '待分攤款項' : '開銷分攤'}</p>
          </Card>
        </button>
      </div>
      {debts.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {debts.slice(0, 3).map((d) => (
            <Chip key={d.from + d.to} tone="sun">
              {nameOf(d.from)} → {nameOf(d.to)} {money(d.amount)}
            </Chip>
          ))}
        </div>
      )}

      {sheet === 'notices' && <NoticeSheet s={notices} onClose={() => setSheet(null)} />}
      {sheet === 'handover' && <HandoverSheet onClose={() => setSheet(null)} />}
      {sheet === 'profile' && <ProfileSheet onClose={() => setSheet(null)} />}
      {sheet === 'family' && <FamilySheet onClose={() => setSheet(null)} />}
      {sheet === 'switch' && (
        <SwitchSheet
          families={families}
          current={family.id}
          onPick={(id) => (setSheet(null), onSwitch(id))}
          onAdd={() => (setSheet(null), onAdd())}
          onSignOut={() => store.signOut()}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  )
}

function SwitchSheet({ families, current, onPick, onAdd, onSignOut, onClose }: { families: Family[]; current: string; onPick: (id: string) => void; onAdd: () => void; onSignOut: () => void; onClose: () => void }) {
  return (
    <Sheet title="照護空間" onClose={onClose}>
      <ul className="space-y-2">
        {families.map((f) => (
          <li key={f.id}>
            <button
              type="button"
              onClick={() => onPick(f.id)}
              className={`w-full min-h-14 text-left rounded-2xl px-4 border ${f.id === current ? 'border-brand bg-brand-soft font-bold' : 'border-line bg-white'}`}
            >
              {f.name}
              <span className="block text-[0.85rem] text-sub font-normal">{f.memberUids.length} 位家人</span>
            </button>
          </li>
        ))}
      </ul>
      <Btn variant="soft" className="w-full" onClick={onAdd}>
        <Plus size={18} /> 建立或加入另一位長輩
      </Btn>
      <Btn variant="ghost" className="w-full" onClick={onSignOut}>
        <LogOut size={18} /> 登出
      </Btn>
    </Sheet>
  )
}

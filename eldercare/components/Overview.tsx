'use client'
import { useMemo, useState } from 'react'
import {
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Hospital,
  LogOut,
  Pencil,
  Pill,
  Plus,
  Settings,
  Stethoscope,
  TriangleAlert,
  Wallet,
} from 'lucide-react'
import { ageFrom, agoLabel, countdownLabel, shortDate, todayStr } from '@/lib/dates'
import { money, openDebts } from '@/lib/expenses'
import { nextAppointment } from '@/lib/handover'
import { buildCalendar, helpLabel, kindLabel, upcoming } from '@/lib/calendar'
import { buildToday, type TodayItem } from '@/lib/today'
import { buildActivity, greeting, longDate, type Activity } from '@/lib/activity'
import type { Family } from '@/lib/types'
import type { Tab } from './BottomNav'
import type { AddAction, Seg } from './intent'
import { useFam } from './useFamily'
import { Btn, Card, LinkBtn, SectionTitle, Sheet, StatusBadge, UpdatedBy } from './ui'
import { HandoverSheet } from './HandoverSheet'
import { ProfileSheet } from './ProfileSheet'
import { FamilySheet } from './FamilySheet'
import { SettingsSheet } from './SettingsSheet'
import { ElderAvatar, elderGender } from './Brand'
import { Bellbutton, NoticeCard, NoticeSheet, type NoticeState } from './Notices'

type SheetName = 'handover' | 'profile' | 'family' | 'switch' | 'notices' | 'settings' | 'activity' | null

const QUICK: { action: AddAction; label: string; Icon: typeof Pill }[] = [
  { action: 'visit', label: '看診紀錄', Icon: Stethoscope },
  { action: 'med', label: '用藥', Icon: Pill },
  { action: 'expense', label: '照護開銷', Icon: Wallet },
  { action: 'event', label: '行程', Icon: CalendarPlus },
]

export function Overview({
  families,
  onSwitch,
  onAddFamily,
  onOpenAdd,
  onTab,
  onQuick,
  notices,
}: {
  families: Family[]
  onSwitch: (id: string) => void
  onAddFamily: () => void
  onOpenAdd: () => void
  onTab: (t: Tab, seg?: Seg, date?: string) => void
  onQuick: (a: AddAction) => void
  notices: NoticeState
}) {
  const { family, visits, meds, expenses, contacts, backups, events, nameOf, store, user, loaded } = useFam()
  const [sheet, setSheet] = useState<SheetName>(null)
  const p = family.profile
  const today = todayStr()
  const next = useMemo(() => nextAppointment(visits, today), [visits, today])
  const week = useMemo(() => upcoming(buildCalendar(visits, events), today, 7), [visits, events, today])
  const todayItems = useMemo(() => buildToday({ me: user.uid, visits, meds, expenses, events, nameOf }), [user.uid, visits, meds, expenses, events, nameOf])
  const activity = useMemo(() => buildActivity({ family, visits, meds, expenses, contacts, backups, events }), [family, visits, meds, expenses, contacts, backups, events])
  const activeMeds = meds.filter((m) => !m.stopped)
  const debts = useMemo(() => openDebts(expenses), [expenses])
  const age = ageFrom(p.birthYear)
  const who = [p.title, p.name].filter(Boolean).join(' ') || '長輩'
  const alerts = todayItems.filter((i) => i.status === 'alert').length
  const todos = todayItems.filter((i) => i.status === 'todo' || i.status === 'none').length
  const go = (t: TodayItem['tab'] | Activity['tab'], date?: string) => (t === 'money' ? onTab('records', 'money') : t === 'records' ? onTab('records') : onTab(t as Tab, undefined, date))

  return (
    <>
      {/* A. 頂部問候區 */}
      <header className="flex items-start justify-between gap-2 pt-1">
        <div className="min-w-0 flex-1">
          <p className="text-[1.3rem] font-bold leading-tight truncate">
            {greeting()}，{user.name}
          </p>
          <p className="text-sub text-[0.95rem]">{longDate()}</p>
          <button type="button" onClick={() => setSheet('switch')} className="press min-h-12 -ml-1 px-1 rounded-xl flex items-center gap-1 text-brand font-semibold text-[0.98rem] max-w-full" aria-label="切換照護空間">
            <span className="truncate">照護對象：{family.name}</span>
            <ChevronDown size={18} className="shrink-0" />
          </button>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Bellbutton count={notices.unread.length} onClick={() => setSheet('notices')} />
          <IconBtn label="設定" onClick={() => setSheet('settings')}>
            <Settings size={21} />
          </IconBtn>
        </div>
      </header>

      <NoticeCard s={notices} onAll={() => setSheet('notices')} />

      <div className="lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-6 lg:items-start">
        <div>
          {/* B. 長輩資訊主卡片：插畫橫幅 + 暖杏色資料區（與森林綠操作區區隔） */}
          <section className="mt-3 rounded-[22px] overflow-hidden border border-[#EED9C0] shadow-[var(--shadow-soft)]" aria-label="長輩資訊">
            <div className="relative h-24 sm:h-32 bg-[#f3eadb]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/elders-640.jpg" alt="" aria-hidden className="w-full h-full object-cover object-[70%_58%]" decoding="async" />
              <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-transparent to-[#FDF3E7]" />
            </div>
            <div className="bg-[#FDF3E7] px-4 sm:px-5 pb-3.5 sm:pb-4">
              <div className="relative flex items-end justify-between gap-3 -mt-10">
                <ElderAvatar gender={elderGender(p.title, p.name)} size={80} className="shrink-0 rounded-full ring-4 ring-[#FDF3E7] relative" />
                <button type="button" onClick={() => setSheet('profile')} aria-label="編輯長輩資料" className="press min-h-12 px-3.5 rounded-[14px] bg-white border border-[#EED9C0] text-sun hover:bg-[#FFF9F2] font-semibold flex items-center gap-1.5 shrink-0">
                  <Pencil size={17} />
                  <span>編輯</span>
                </button>
              </div>
              <h1 className="mt-1.5 text-[1.5rem] min-[420px]:text-[1.65rem] font-bold leading-tight break-words text-ink">{who}</h1>
              <p className="text-sub">{[age !== undefined ? `${age} 歲` : '', p.bloodType ? `血型 ${p.bloodType}` : ''].filter(Boolean).join('・') || '基本資料尚未填寫'}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[0.92rem]">
                {!loaded ? (
                  <span className="rounded-full bg-white px-3 py-1 text-sub">讀取中…</span>
                ) : todayItems.length === 0 ? (
                  <span className="rounded-full bg-white px-3 py-1 text-sub">今天沒有排定的照護事項</span>
                ) : (
                  <>
                    {alerts > 0 && (
                      <span className="rounded-full bg-alert text-white font-semibold px-3 py-1 flex items-center gap-1">
                        <TriangleAlert size={15} /> {alerts} 項需要注意
                      </span>
                    )}
                    {todos > 0 && <span className="rounded-full bg-white px-3 py-1 text-ink">{todos} 項今日待辦</span>}
                  </>
                )}
                {activity[0] && (
                  <span className="rounded-full bg-white px-3 py-1 text-sub">
                    最近更新：{activity[0].who}・{agoLabel(activity[0].at)}
                  </span>
                )}
              </div>
            </div>
            <div className="bg-card px-4 py-3 sm:px-5 sm:py-3.5 space-y-2">
              <div className={`rounded-[14px] px-3.5 py-2 ${p.allergies ? 'bg-alert-soft text-alert' : 'bg-line/40 text-sub'}`}>
                <p className="font-semibold flex items-center gap-1.5">
                  <TriangleAlert size={18} /> 過敏
                </p>
                <p>{p.allergies || '尚未填寫（若無過敏可填「無」）'}</p>
              </div>
              {p.chronic && (
                <p>
                  <b className="text-sub font-semibold">慢性病：</b>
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
          </section>

          {/* C. 今日照護 */}
          <SectionTitle
            action={
              <LinkBtn onClick={() => onTab('cal')}>
                行事曆 <ChevronRight size={18} />
              </LinkBtn>
            }
          >
            今日照護
          </SectionTitle>
          {!loaded ? (
            <Card className="space-y-3" aria-busy="true">
              <div className="skeleton h-5 w-2/3" />
              <div className="skeleton h-5 w-1/2" />
              <div className="skeleton h-5 w-3/4" />
            </Card>
          ) : todayItems.length === 0 ? (
            <Card className="flex gap-3 items-center">
              <span className="w-12 h-12 rounded-full bg-brand-soft text-brand flex items-center justify-center shrink-0">
                <CalendarCheck size={24} />
              </span>
              <p className="text-sub">今天沒有排定的照護事項。可以按下方「＋」新增行程或用藥。</p>
            </Card>
          ) : (
            <Card className="!p-0 overflow-hidden" aria-label="今日照護清單">
              <ol className="divide-y divide-line">
                {todayItems.map((i) => (
                  <li key={i.key}>
                    <button type="button" onClick={() => go(i.tab, i.date)} className="press w-full text-left flex gap-3 items-start px-4 py-3 hover:bg-brand-soft/30">
                      <span className="w-[3.6rem] shrink-0 font-semibold text-[0.95rem] tabular pt-0.5">{i.time}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold leading-snug">{i.title}</span>
                        {i.detail && <span className="block text-sub text-[0.92rem]">{i.detail}</span>}
                        <span className="block mt-1">
                          <StatusBadge status={i.status}>{i.statusText}</StatusBadge>
                        </span>
                      </span>
                      <ChevronRight size={18} className="text-faint mt-1 shrink-0" />
                    </button>
                  </li>
                ))}
              </ol>
              {todayItems.some((i) => i.status === 'none') && <p className="px-4 py-2.5 text-[0.88rem] text-sub bg-bg/60 border-t border-line">App 目前不記錄是否已服藥，請以實際照顧者確認為準。</p>}
            </Card>
          )}

          {/* 下次回診與 7 天行程 */}
          <div className="grid gap-2.5 mt-2.5 md:grid-cols-2 lg:grid-cols-1">
            <Card aria-label="最近一次回診" className={next && next.days <= 3 ? 'border-brand/40 !bg-brand-soft' : ''}>
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-[14px] bg-brand-soft text-brand flex items-center justify-center shrink-0 border border-brand/10">
                  <CalendarClock size={24} />
                </span>
                {next ? (
                  <div className="min-w-0">
                    <p className="text-sub text-[0.9rem] font-semibold">下次回診</p>
                    <p className="text-[1.25rem] font-bold leading-tight">
                      {shortDate(next.date)} <span className="text-brand whitespace-nowrap">{countdownLabel(next.days)}</span>
                    </p>
                    <p className="text-sub truncate">{[next.visit.hospital, next.visit.dept, next.visit.doctor].filter(Boolean).join(' ')}</p>
                  </div>
                ) : (
                  <div>
                    <p className="font-semibold">目前沒有排定的回診</p>
                    <LinkBtn onClick={() => onQuick('visit')} className="!mr-0 -ml-2">
                      新增看診紀錄並填寫下次回診
                    </LinkBtn>
                  </div>
                )}
              </div>
            </Card>
            <Card aria-label="近 7 天行程">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-[1.05rem]">近 7 天行程</p>
                <LinkBtn onClick={() => onTab('cal')}>全部</LinkBtn>
              </div>
              {week.length === 0 ? (
                <p className="text-sub">這 7 天沒有行程。</p>
              ) : (
                <ul className="space-y-1.5 mt-1">
                  {week.slice(0, 4).map((i) => (
                    <li key={i.key} className={`flex gap-2 items-baseline rounded-[12px] px-2.5 py-1.5 ${i.kind === 'help' ? 'bg-sun-soft' : ''}`}>
                      <span className="font-semibold tabular whitespace-nowrap text-[0.95rem]">{shortDate(i.date)}</span>
                      <span className="min-w-0">
                        <span className={`font-semibold mr-1 ${i.kind === 'help' ? 'text-sun' : i.kind === 'surgery' ? 'text-alert' : 'text-brand'}`}>{i.kind === 'help' ? i.helpType || '協助' : kindLabel(i.kind)}</span>
                        {i.kind === 'help' ? helpLabel(i, nameOf).replace(/^[^・]+・/, '') : i.title}
                        {i.time && <span className="text-sub"> {i.time}</span>}
                      </span>
                    </li>
                  ))}
                  {week.length > 4 && <li className="text-sub text-[0.9rem] px-2">還有 {week.length - 4} 個行程</li>}
                </ul>
              )}
            </Card>
          </div>

          {/* D. 快速記錄 */}
          <SectionTitle>快速記錄</SectionTitle>
          <div className="grid grid-cols-2 gap-2.5">
            {QUICK.map(({ action, label, Icon }) => (
              <button key={action} type="button" onClick={() => onQuick(action)} className="press min-h-[4rem] rounded-[18px] bg-card border border-line flex items-center gap-3 px-3.5 text-left shadow-[var(--shadow-soft)] hover:border-sage" aria-label={`新增${label}`}>
                <span className="w-11 h-11 rounded-[13px] bg-brand-soft text-brand flex items-center justify-center shrink-0">
                  <Icon size={23} />
                </span>
                <span className="font-semibold text-[1.02rem]">{label}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={onOpenAdd} className="press mt-1 w-full min-h-12 rounded-[14px] text-brand font-semibold flex items-center justify-center gap-1.5">
            <Plus size={18} /> 更多新增項目
          </button>
        </div>

        <div>
          {/* 一鍵交接 */}
          <Btn className="w-full mt-3 min-h-[3.5rem] text-[1.1rem] rounded-[18px]" onClick={() => setSheet('handover')}>
            <ClipboardCopy size={22} /> 一鍵產出交接現況
          </Btn>
          <p className="text-center text-sub text-[0.9rem] mt-1">整理成文字，直接貼到 LINE 家庭群組</p>

          <SectionTitle action={<LinkBtn onClick={() => setSheet('profile')}>更新</LinkBtn>}>近期病況重點</SectionTitle>
          <Card>
            <p className="whitespace-pre-wrap text-[1.03rem]">{p.notes || '還沒有寫下近期病況。點「更新」記下最近要注意的事，例如血壓偏高、最近跌倒過。'}</p>
            <UpdatedBy m={family} />
          </Card>

          {/* E. 家人最新動態 */}
          <SectionTitle action={activity.length > 5 ? <LinkBtn onClick={() => setSheet('activity')}>查看全部</LinkBtn> : undefined}>家人最新動態</SectionTitle>
          {activity.length === 0 ? (
            <Card>
              <p className="text-sub">還沒有家人更新的紀錄。</p>
            </Card>
          ) : (
            <Card aria-label="家人最新動態">
              <ActivityList items={activity.slice(0, 5)} onOpen={(a) => go(a.tab)} />
            </Card>
          )}

          {/* 照護摘要 */}
          <div className="grid grid-cols-2 gap-2.5 mt-3">
            <button type="button" onClick={() => onTab('records', 'meds')} className="press text-left">
              <Card className="h-full">
                <Pill className="text-brand" />
                <p className="text-[1.5rem] font-bold mt-0.5 tabular">{activeMeds.length} 種</p>
                <p className="text-sub text-[0.92rem]">目前用藥</p>
              </Card>
            </button>
            <button type="button" onClick={() => onTab('records', 'money')} className="press text-left">
              <Card className="h-full">
                <Wallet className={debts.length ? 'text-sun' : 'text-leaf'} />
                <p className="text-[1.5rem] font-bold mt-0.5 tabular">{debts.length ? money(debts.reduce((a, d) => a + d.amount, 0)) : '已結清'}</p>
                <p className="text-sub text-[0.92rem]">{debts.length ? '待分攤款項' : '開銷分攤'}</p>
              </Card>
            </button>
          </div>
          {debts.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {debts.slice(0, 3).map((d) => (
                <span key={d.from + d.to} className="inline-flex rounded-full bg-sun-soft text-sun px-2.5 py-0.5 text-[0.88rem] font-semibold">
                  {nameOf(d.from)} → {nameOf(d.to)} {money(d.amount)}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {sheet === 'notices' && <NoticeSheet s={notices} onClose={() => setSheet(null)} />}
      {sheet === 'handover' && <HandoverSheet onClose={() => setSheet(null)} />}
      {sheet === 'profile' && <ProfileSheet onClose={() => setSheet(null)} />}
      {sheet === 'family' && <FamilySheet onClose={() => setSheet(null)} />}
      {sheet === 'settings' && <SettingsSheet onClose={() => setSheet(null)} onOpen={(s) => setSheet(s)} />}
      {sheet === 'activity' && (
        <Sheet title="家人最新動態" onClose={() => setSheet(null)}>
          <ActivityList items={activity.slice(0, 40)} onOpen={(a) => (setSheet(null), go(a.tab))} />
        </Sheet>
      )}
      {sheet === 'switch' && (
        <SwitchSheet
          families={families}
          current={family.id}
          onPick={(id) => (setSheet(null), onSwitch(id))}
          onAdd={() => (setSheet(null), onAddFamily())}
          onSignOut={() => store.signOut()}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  )
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="press w-12 h-12 rounded-full bg-card border border-line flex items-center justify-center text-sub hover:text-brand">
      {children}
    </button>
  )
}

function ActivityList({ items, onOpen }: { items: Activity[]; onOpen: (a: Activity) => void }) {
  return (
    <ol className="relative">
      {items.map((a, idx) => (
        <li key={a.key} className="relative pl-6">
          {idx < items.length - 1 && <span className="absolute left-[7px] top-6 bottom-0 w-px bg-line" aria-hidden />}
          <span className="absolute left-0 top-[1.15rem] w-[15px] h-[15px] rounded-full bg-brand-soft ring-2 ring-sage" aria-hidden />
          <button type="button" onClick={() => onOpen(a)} className="press w-full text-left py-2 flex items-start gap-2 min-h-12">
            <span className="flex-1 min-w-0">
              <span className="block">
                <b className="font-semibold">{a.who}</b> 更新了{a.what}
              </span>
              <span className="block text-sub text-[0.92rem] truncate">{a.detail}</span>
            </span>
            <span className="text-faint text-[0.85rem] whitespace-nowrap pt-0.5">{agoLabel(a.at)}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}

function SwitchSheet({ families, current, onPick, onAdd, onSignOut, onClose }: { families: Family[]; current: string; onPick: (id: string) => void; onAdd: () => void; onSignOut: () => void; onClose: () => void }) {
  return (
    <Sheet title="照護空間" onClose={onClose}>
      <ul className="space-y-2">
        {families.map((f) => (
          <li key={f.id}>
            <button type="button" onClick={() => onPick(f.id)} className={`press w-full min-h-14 text-left rounded-[16px] px-4 py-2 border ${f.id === current ? 'border-brand bg-brand-soft font-semibold' : 'border-line bg-card'}`}>
              {f.name}
              <span className="block text-[0.88rem] text-sub font-normal">{f.memberUids.length} 位家人</span>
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

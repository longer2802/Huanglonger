'use client'
import { Bell, BellRing, ChevronRight } from 'lucide-react'
import type { Notice } from '@/lib/notify'
import { Btn, Card, Empty, Sheet } from './ui'

export interface NoticeState {
  list: Notice[]
  unread: Notice[]
  isRead: (key: string) => boolean
  open: (n: Notice) => void
  readAll: () => void
}

/** 首頁右上角的鈴鐺，紅色數字＝還沒點開的通知 */
export function Bellbutton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={count ? `通知，${count} 則未讀` : '通知'}
      className="press relative w-12 h-12 rounded-full bg-card border border-line flex items-center justify-center text-sub"
    >
      {count ? <BellRing size={20} className="text-brand" /> : <Bell size={20} />}
      {count > 0 && (
        <span aria-hidden className="absolute -top-1 -right-1 min-w-6 h-6 px-1.5 rounded-full bg-alert text-white text-[0.8rem] font-bold flex items-center justify-center tabular-nums ring-2 ring-white">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </button>
  )
}

/** 首頁上的「給你的通知」：只列未讀，最多 3 則 */
export function NoticeCard({ s, onAll }: { s: NoticeState; onAll: () => void }) {
  if (!s.unread.length) return null
  const top = s.unread.slice(0, 3)
  return (
    <Card className="mt-3 border-alert/40" aria-label="給你的通知">
      <div className="flex items-center justify-between">
        <p className="font-bold text-[1.1rem] flex items-center gap-2">
          <BellRing size={20} className="text-alert" /> 給你的通知
          <span className="min-w-6 h-6 px-1.5 rounded-full bg-alert text-white text-[0.8rem] font-bold inline-flex items-center justify-center tabular-nums">{s.unread.length}</span>
        </p>
        <button type="button" onClick={onAll} className="press min-h-12 px-2 -mr-2 rounded-xl text-brand font-semibold text-[0.98rem]">
          全部通知
        </button>
      </div>
      <ul className="mt-1 divide-y divide-line">
        {top.map((n) => (
          <NoticeRow key={n.key} n={n} unread onOpen={() => s.open(n)} />
        ))}
      </ul>
      {s.unread.length > 3 && <p className="text-sub text-[0.9rem] mt-1">還有 {s.unread.length - 3} 則未讀</p>}
    </Card>
  )
}

function NoticeRow({ n, unread, onOpen }: { n: Notice; unread: boolean; onOpen: () => void }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="press w-full text-left py-2.5 flex items-start gap-3 min-h-12" aria-label={`${unread ? '未讀：' : ''}${n.title}`}>
        <span className={`mt-2 w-2.5 h-2.5 rounded-full shrink-0 ${unread ? (n.important ? 'bg-alert' : 'bg-brand') : 'bg-transparent'}`} />
        <span className="flex-1 min-w-0">
          <span className={`block text-[1.02rem] ${unread ? 'font-bold text-ink' : 'text-sub'}`}>
            {n.important && unread && <span className="text-alert mr-1">重要</span>}
            {n.title}
          </span>
          {n.body && <span className="block text-sub text-[0.92rem]">{n.body}</span>}
        </span>
        <ChevronRight size={18} className="text-faint mt-1.5 shrink-0" />
      </button>
    </li>
  )
}

export function NoticeSheet({ s, onClose }: { s: NoticeState; onClose: () => void }) {
  return (
    <Sheet
      title="通知"
      onClose={onClose}
      footer={
        s.unread.length ? (
          <div className="pb-1">
            <Btn variant="ghost" className="w-full" onClick={s.readAll}>
              全部標為已讀
            </Btn>
          </div>
        ) : undefined
      }
    >
      <p className="text-sub text-[0.9rem] -mt-2">紅點是你還沒點開的通知。點一下就會帶你到相關頁面。</p>
      {s.list.length === 0 ? (
        <Empty>目前沒有通知。家人指派你接送、有人需要協助、回診前一天，都會出現在這裡。</Empty>
      ) : (
        <ul className="divide-y divide-line bg-card rounded-[20px] border border-line px-3">
          {s.list.map((n) => (
            <NoticeRow key={n.key} n={n} unread={!s.isRead(n.key)} onOpen={() => (onClose(), s.open(n))} />
          ))}
        </ul>
      )}
    </Sheet>
  )
}

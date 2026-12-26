'use client'
import { House, CalendarDays, ClipboardList, Siren, Plus } from 'lucide-react'

export type Tab = 'home' | 'cal' | 'records' | 'sos'
const LEFT: { key: Tab; label: string; Icon: typeof House }[] = [
  { key: 'home', label: '首頁', Icon: House },
  { key: 'cal', label: '行事曆', Icon: CalendarDays },
]
const RIGHT: { key: Tab; label: string; Icon: typeof House }[] = [
  { key: 'records', label: '紀錄', Icon: ClipboardList },
  { key: 'sos', label: '緊急備援', Icon: Siren },
]

/** 白底、頂部細線、選取為森林綠；中央「新增」為實心圓形按鈕；支援 iPhone 安全區 */
export function BottomNav({ tab, onTab, onAdd, badge = 0 }: { tab: Tab; onTab: (t: Tab) => void; onAdd: () => void; badge?: number }) {
  const item = ({ key, label, Icon }: (typeof LEFT)[number]) => {
    const on = tab === key
    return (
      <li key={key}>
        <button
          type="button"
          onClick={() => onTab(key)}
          aria-label={key === 'home' && badge ? `${label}，${badge} 則未讀通知` : label}
          aria-current={on ? 'page' : undefined}
          className={`press w-full min-h-16 pt-1.5 flex flex-col items-center justify-center gap-0.5 text-[0.82rem] font-semibold whitespace-nowrap ${on ? 'text-brand' : 'text-sub'}`}
        >
          <span className={`relative px-3.5 py-1 rounded-full transition-colors ${on ? 'bg-brand-soft' : ''}`}>
            <Icon size={24} strokeWidth={on ? 2.4 : 2} />
            {key === 'home' && badge > 0 && (
              <span aria-hidden className="absolute -top-1 right-0.5 min-w-5 h-5 px-1 rounded-full bg-alert text-white text-[0.7rem] font-bold flex items-center justify-center tabular ring-2 ring-white">
                {badge > 99 ? '99+' : badge}
              </span>
            )}
          </span>
          {label}
        </button>
      </li>
    )
  }
  return (
    <nav aria-label="主要功能" className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-line safe-bottom">
      <ul className="max-w-xl mx-auto grid grid-cols-5 items-end">
        {LEFT.map(item)}
        <li className="flex justify-center">
          <button type="button" onClick={onAdd} aria-label="新增紀錄" className="press -mt-5 w-[3.6rem] h-[3.6rem] rounded-full bg-brand text-white flex items-center justify-center shadow-[0_6px_18px_rgba(36,107,90,0.35)] ring-4 ring-white hover:bg-brand-hover">
            <Plus size={30} strokeWidth={2.4} />
          </button>
        </li>
        {RIGHT.map(item)}
      </ul>
    </nav>
  )
}

'use client'
import { House, Stethoscope, Wallet, Siren, CalendarDays } from 'lucide-react'

export type Tab = 'home' | 'cal' | 'care' | 'money' | 'sos'
const TABS: { key: Tab; label: string; Icon: typeof House }[] = [
  { key: 'home', label: '總覽', Icon: House },
  { key: 'cal', label: '行事曆', Icon: CalendarDays },
  { key: 'care', label: '看診用藥', Icon: Stethoscope },
  { key: 'money', label: '開銷分攤', Icon: Wallet },
  { key: 'sos', label: '緊急備援', Icon: Siren },
]

export function BottomNav({ tab, onTab, badge = 0 }: { tab: Tab; onTab: (t: Tab) => void; badge?: number }) {
  return (
    <nav aria-label="主要功能" className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-line safe-bottom">
      <ul className="max-w-lg mx-auto grid grid-cols-5">
        {TABS.map(({ key, label, Icon }) => {
          const on = tab === key
          return (
            <li key={key}>
              <button
                type="button"
                onClick={() => onTab(key)}
                aria-label={key === 'home' && badge ? `${label}，${badge} 則未讀通知` : undefined}
                aria-current={on ? 'page' : undefined}
                className={`w-full min-h-16 pt-2 flex flex-col items-center gap-0.5 text-[0.8rem] font-semibold whitespace-nowrap ${on ? 'text-brand' : 'text-faint'}`}
              >
                <span className={`relative px-3 py-1 rounded-full ${on ? 'bg-brand-soft' : ''}`}>
                  <Icon size={24} strokeWidth={on ? 2.4 : 2} />
                  {key === 'home' && badge > 0 && (
                    <span aria-hidden className="absolute -top-1 right-0 min-w-5 h-5 px-1 rounded-full bg-alert text-white text-[0.7rem] font-bold flex items-center justify-center tabular-nums">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </span>
                {label}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

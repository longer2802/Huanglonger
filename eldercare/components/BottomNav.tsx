'use client'
import { House, Stethoscope, Wallet, Siren } from 'lucide-react'

export type Tab = 'home' | 'care' | 'money' | 'sos'
const TABS: { key: Tab; label: string; Icon: typeof House }[] = [
  { key: 'home', label: '總覽', Icon: House },
  { key: 'care', label: '看診用藥', Icon: Stethoscope },
  { key: 'money', label: '開銷分攤', Icon: Wallet },
  { key: 'sos', label: '緊急備援', Icon: Siren },
]

export function BottomNav({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  return (
    <nav aria-label="主要功能" className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-line safe-bottom">
      <ul className="max-w-lg mx-auto grid grid-cols-4">
        {TABS.map(({ key, label, Icon }) => {
          const on = tab === key
          return (
            <li key={key}>
              <button
                type="button"
                onClick={() => onTab(key)}
                aria-current={on ? 'page' : undefined}
                className={`w-full min-h-16 pt-2 flex flex-col items-center gap-0.5 text-[0.85rem] font-semibold ${on ? 'text-brand' : 'text-faint'}`}
              >
                <span className={`px-4 py-1 rounded-full ${on ? 'bg-brand-soft' : ''}`}>
                  <Icon size={24} strokeWidth={on ? 2.4 : 2} />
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

'use client'
import { CalendarPlus, HandHelping, Phone, Pill, Stethoscope, Wallet, ChevronRight } from 'lucide-react'
import type { AddAction } from './intent'
import { Sheet } from './ui'

export const ADD_ITEMS: { action: AddAction; label: string; desc: string; Icon: typeof Pill }[] = [
  { action: 'visit', label: '看診紀錄', desc: '醫囑、診斷、下次回診', Icon: Stethoscope },
  { action: 'med', label: '用藥', desc: '藥名、劑量、服用時段', Icon: Pill },
  { action: 'expense', label: '照護開銷', desc: '誰墊付、大家怎麼分攤', Icon: Wallet },
  { action: 'event', label: '行程', desc: '回診、手術、探望', Icon: CalendarPlus },
  { action: 'help', label: '請家人協助', desc: '交接班、接送、陪同就醫', Icon: HandHelping },
  { action: 'contact', label: '緊急聯絡人', desc: '醫院、照服員、鄰居電話', Icon: Phone },
]

/** 中央「＋」：列出所有可以新增的紀錄類型 */
export function AddSheet({ onPick, onClose }: { onPick: (a: AddAction) => void; onClose: () => void }) {
  return (
    <Sheet title="新增紀錄" onClose={onClose}>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {ADD_ITEMS.map(({ action, label, desc, Icon }) => (
          <li key={action}>
            <button type="button" onClick={() => onPick(action)} className="press w-full min-h-[4.2rem] flex items-center gap-3 rounded-[18px] bg-card border border-line px-3.5 text-left hover:border-sage">
              <span className={`w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 ${action === 'help' ? 'bg-sun-soft text-sun' : 'bg-brand-soft text-brand'}`}>
                <Icon size={24} />
              </span>
              <span className="flex-1 min-w-0">
                <b className="block font-semibold text-[1.05rem]">{label}</b>
                <span className="block text-sub text-[0.9rem]">{desc}</span>
              </span>
              <ChevronRight size={20} className="text-faint shrink-0" />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

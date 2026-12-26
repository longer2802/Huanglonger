'use client'
import { useState } from 'react'
import { ChevronRight, LogOut, Type, UserRound, Users, Repeat } from 'lucide-react'
import { applyTextSize, loadTextSize, type TextSize } from '@/lib/textSize'
import { useFam } from './useFamily'
import { Btn, Segmented, Sheet } from './ui'

/** 家人與設定：家人邀請、長輩資料、文字大小、切換照護對象、登出 */
export function SettingsSheet({ onClose, onOpen }: { onClose: () => void; onOpen: (s: 'family' | 'profile' | 'switch') => void }) {
  const { user, family, store } = useFam()
  const [size, setSize] = useState<TextSize>(() => loadTextSize())
  const who = [family.profile.title, family.profile.name].filter(Boolean).join(' ') || '長輩'
  const row = (Icon: typeof Users, label: string, desc: string, onClick: () => void) => (
    <button type="button" onClick={onClick} className="press w-full min-h-[4rem] flex items-center gap-3 px-4 text-left hover:bg-brand-soft/40">
      <span className="w-11 h-11 rounded-[13px] bg-brand-soft text-brand flex items-center justify-center shrink-0">
        <Icon size={22} />
      </span>
      <span className="flex-1 min-w-0">
        <b className="block font-semibold">{label}</b>
        <span className="block text-sub text-[0.9rem] truncate">{desc}</span>
      </span>
      <ChevronRight size={20} className="text-faint" />
    </button>
  )
  return (
    <Sheet title="家人與設定" onClose={onClose}>
      <div className="flex items-center gap-3">
        {user.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.photo} alt="" className="w-12 h-12 rounded-full" referrerPolicy="no-referrer" />
        ) : (
          <span className="w-12 h-12 rounded-full bg-brand text-white flex items-center justify-center font-bold text-[1.2rem]">{user.name.slice(0, 1)}</span>
        )}
        <div className="min-w-0">
          <p className="font-bold text-[1.1rem] truncate">{user.name}</p>
          <p className="text-sub text-[0.9rem]">{store.mode === 'firebase' ? '已使用 Google 帳號登入' : '本機預覽模式'}</p>
        </div>
      </div>
      <div className="bg-card rounded-[20px] border border-line divide-y divide-line overflow-hidden">
        {row(Users, '家人與邀請', `邀請碼 ${family.inviteCode}・${family.memberUids.length} 位家人`, () => onOpen('family'))}
        {row(UserRound, '長輩資料與病況', who, () => onOpen('profile'))}
        {row(Repeat, '切換照護對象', family.name, () => onOpen('switch'))}
      </div>
      <div className="bg-card rounded-[20px] border border-line p-4">
        <p className="font-semibold flex items-center gap-2">
          <Type size={20} className="text-brand" /> 文字大小
        </p>
        <p className="text-sub text-[0.9rem]">會記在這支手機。</p>
        <Segmented
          label="文字大小"
          items={[
            ['normal', '標準'],
            ['large', '大字'],
          ]}
          value={size}
          onChange={(s) => {
            setSize(s)
            applyTextSize(s)
          }}
        />
      </div>
      <Btn variant="ghost" className="w-full" onClick={() => store.signOut()}>
        <LogOut size={18} /> 登出
      </Btn>
    </Sheet>
  )
}

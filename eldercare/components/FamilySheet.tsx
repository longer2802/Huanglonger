'use client'
import { useEffect, useState } from 'react'
import { Copy, Share2, UserPlus, X } from 'lucide-react'
import { inviteLink } from '@/lib/invite'
import { useFam } from './useFamily'
import { Btn, Field, Sheet, toast } from './ui'
import { copyText, shareText } from './share'

export function FamilySheet({ onClose }: { onClose: () => void }) {
  const { family, store, user } = useFam()
  const [origin, setOrigin] = useState('')
  const [guest, setGuest] = useState('')
  useEffect(() => setOrigin(location.origin), [])
  const link = inviteLink(origin, family.inviteCode)
  const msg = `邀請你一起照顧${family.profile.title || family.profile.name || '長輩'}！\n打開「長輩安心照護管家」用 Google 登入，輸入邀請碼 ${family.inviteCode}\n或直接點連結加入：${link}`
  const guests = family.guests ?? []

  const addGuest = async () => {
    const n = guest.trim()
    if (!n) return
    await store.updateFamily(family.id, user, { guests: [...guests, { id: 'g_' + Math.random().toString(36).slice(2, 9), name: n }] }).then(
      () => setGuest(''),
      (e) => toast((e as Error).message),
    )
  }
  const removeGuest = (id: string) => store.updateFamily(family.id, user, { guests: guests.filter((g) => g.id !== id) }).catch((e) => toast((e as Error).message))

  return (
    <Sheet title="家人與邀請" onClose={onClose}>
      <div className="rounded-[20px] bg-card border border-line p-4 text-center shadow-[var(--shadow-soft)]">
        <p className="text-sub font-semibold">家庭邀請碼</p>
        <p className="text-[2.4rem] font-bold tracking-[0.3em] text-brand my-1" aria-label={`邀請碼 ${family.inviteCode.split('').join(' ')}`}>
          {family.inviteCode}
        </p>
        <p className="text-faint text-[0.85rem] break-all">{link}</p>
        <div className="flex gap-2 mt-3">
          <Btn className="flex-1" onClick={() => shareText('照護空間邀請', msg)}>
            <Share2 size={18} /> 傳邀請給家人
          </Btn>
          <Btn variant="soft" className="flex-1" onClick={() => copyText(msg)}>
            <Copy size={18} /> 複製
          </Btn>
        </div>
        <p className="text-faint text-[0.85rem] mt-2">只有拿到邀請碼、並用 Google 登入的人才能加入。</p>
      </div>

      <div>
        <h3 className="font-semibold text-[1.05rem] mb-2">已加入的家人（{family.memberUids.length}）</h3>
        <ul className="space-y-2">
          {family.memberUids.map((uid) => {
            const m = family.members[uid]
            return (
              <li key={uid} className="flex items-center gap-3 bg-card rounded-[16px] border border-line px-3 py-2 min-h-14">
                {m?.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.photo} alt="" className="w-10 h-10 rounded-full" referrerPolicy="no-referrer" />
                ) : (
                  <span className="w-10 h-10 rounded-full bg-brand-soft text-brand flex items-center justify-center font-bold">{(m?.name ?? '家')[0]}</span>
                )}
                <span className="font-semibold">{m?.name ?? '家人'}</span>
                {uid === user.uid && <span className="text-faint text-[0.85rem]">（我）</span>}
              </li>
            )
          })}
        </ul>
      </div>

      <div>
        <h3 className="font-semibold text-[1.05rem]">沒有用 App 的家人</h3>
        <p className="text-sub text-[0.9rem] mb-2">例如不常用手機的兄弟姊妹，加進來就能一起分攤開銷。</p>
        <ul className="space-y-2 mb-2">
          {guests.map((g) => (
            <li key={g.id} className="flex items-center justify-between bg-card rounded-[16px] border border-line pl-4 pr-1 py-1">
              <span className="font-semibold">{g.name}</span>
              <button type="button" className="press w-12 h-12 rounded-full flex items-center justify-center text-sub" aria-label={`移除 ${g.name}`} onClick={() => removeGuest(g.id)}>
                <X size={20} />
              </button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <Field label="家人稱呼" placeholder="例如：二哥" value={guest} onChange={(e) => setGuest(e.target.value)} />
          </div>
          <Btn variant="soft" onClick={addGuest} aria-label="新增家人">
            <UserPlus size={18} /> 新增
          </Btn>
        </div>
      </div>
    </Sheet>
  )
}

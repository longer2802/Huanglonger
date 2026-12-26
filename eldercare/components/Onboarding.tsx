'use client'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, UserPlus, KeyRound } from 'lucide-react'
import type { AppUser, Store } from '@/lib/store'
import { emptyProfile } from '@/lib/types'
import { isValidCode, normalizeCode } from '@/lib/invite'
import { Btn, Card, Field } from './ui'

export function Onboarding({ store, user, joinCode, onDone, onCancel }: { store: Store; user: AppUser; joinCode: string; onDone: (fid: string) => void; onCancel?: () => void }) {
  const [mode, setMode] = useState<'pick' | 'create' | 'join'>(joinCode ? 'join' : 'pick')
  const [title, setTitle] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState(joinCode)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const autoTried = useRef(false)

  const join = async (c = code) => {
    setBusy(true)
    setErr('')
    try {
      onDone(await store.joinFamily(user, c))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  // 從邀請連結進來：自動加入一次
  useEffect(() => {
    if (joinCode && isValidCode(joinCode) && !autoTried.current) {
      autoTried.current = true
      void join(joinCode)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joinCode])

  const create = async () => {
    if (!title.trim() && !name.trim()) return setErr('請至少填寫稱謂或姓名')
    setBusy(true)
    setErr('')
    try {
      const p = { ...emptyProfile(), title: title.trim(), name: name.trim() }
      onDone(await store.createFamily(user, `${p.title || p.name}的照護空間`, p))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-dvh max-w-lg mx-auto px-5 pt-8 pb-10 safe-top">
      {(onCancel || mode !== 'pick') && (
        <button type="button" className="press min-h-12 -ml-2 px-2 rounded-xl flex items-center gap-1 text-sub font-semibold" onClick={() => (mode === 'pick' || joinCode ? onCancel?.() : setMode('pick'))}>
          <ArrowLeft size={20} /> 返回
        </button>
      )}
      <h1 className="text-[1.6rem] font-bold mt-3">嗨，{user.name}</h1>
      {mode === 'pick' && (
        <>
          <p className="text-sub mt-1">要建立新的照護空間，還是加入家人已經建好的？</p>
          <div className="space-y-4 mt-8">
            <button type="button" onClick={() => setMode('create')} className="w-full text-left">
              <Card className="press flex gap-4 items-center hover:border-sage">
                <span className="w-14 h-14 rounded-[16px] bg-brand-soft text-brand flex items-center justify-center shrink-0">
                  <UserPlus size={28} />
                </span>
                <span>
                  <b className="text-[1.15rem] block">建立長輩照護檔案</b>
                  <span className="text-sub text-[0.95rem]">我是第一個開始記錄的家人</span>
                </span>
              </Card>
            </button>
            <button type="button" onClick={() => setMode('join')} className="w-full text-left">
              <Card className="press flex gap-4 items-center hover:border-sage">
                <span className="w-14 h-14 rounded-[16px] bg-leaf-soft text-leaf flex items-center justify-center shrink-0">
                  <KeyRound size={28} />
                </span>
                <span>
                  <b className="text-[1.15rem] block">輸入家庭邀請碼</b>
                  <span className="text-sub text-[0.95rem]">家人傳給我 6 碼邀請碼或連結</span>
                </span>
              </Card>
            </button>
          </div>
        </>
      )}
      {mode === 'create' && (
        <div className="space-y-4 mt-6">
          <p className="text-sub">先填長輩的稱謂或名字，其他資料之後可以慢慢補。</p>
          <Field label="稱謂" placeholder="例如：阿嬤、爸爸" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Field label="長輩姓名" placeholder="例如：王美玉" value={name} onChange={(e) => setName(e.target.value)} />
          <Btn className="w-full min-h-14" onClick={create} disabled={busy}>
            {busy ? '建立中…' : '建立照護空間'}
          </Btn>
        </div>
      )}
      {mode === 'join' && (
        <div className="space-y-4 mt-6">
          <p className="text-sub">請輸入家人在 App 首頁右上角「家人與邀請」看到的 6 碼邀請碼。</p>
          <Field
            label="家庭邀請碼"
            placeholder="例如：K7MP3Q"
            autoCapitalize="characters"
            autoComplete="off"
            value={code}
            maxLength={8}
            onChange={(e) => setCode(normalizeCode(e.target.value))}
            className="tracking-[0.4em] text-center text-[1.4rem] font-bold"
          />
          <Btn className="w-full min-h-14" onClick={() => join()} disabled={busy || code.length !== 6}>
            {busy ? '加入中…' : '加入照護空間'}
          </Btn>
        </div>
      )}
      {err && (
        <p role="alert" className="mt-4 rounded-[16px] bg-alert-soft text-alert px-4 py-3">
          {err}
        </p>
      )}
    </div>
  )
}

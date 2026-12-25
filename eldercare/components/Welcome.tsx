'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { HeartHandshake, ShieldCheck, Users, ClipboardList } from 'lucide-react'
import type { Store } from '@/lib/store'
import { Btn } from './ui'
import { forgetLastAccount, loadLastAccount, type LastAccount } from '@/lib/lastAccount'

export function Welcome({ store, joinCode }: { store: Store; joinCode: string }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [last, setLast] = useState<LastAccount | null>(null)
  useEffect(() => {
    if (store.mode === 'firebase') setLast(loadLastAccount())
  }, [store.mode])
  const go = async (hint?: string) => {
    setBusy(true)
    setErr('')
    try {
      await store.signIn(hint ? { hint } : undefined)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="min-h-dvh max-w-lg mx-auto px-6 pt-14 pb-10 flex flex-col">
      <div className="w-20 h-20 rounded-3xl bg-brand text-white flex items-center justify-center shadow-md">
        <HeartHandshake size={44} />
      </div>
      <h1 className="text-[2rem] font-bold mt-6 leading-tight">長輩安心照護管家</h1>
      <p className="text-sub text-[1.1rem] mt-2">分隔兩地，也能一起把爸媽照顧好。</p>
      <ul className="mt-8 space-y-4 text-[1.05rem]">
        <li className="flex gap-3">
          <ClipboardList className="text-brand shrink-0" /> 看診、用藥、開銷一處記錄
        </li>
        <li className="flex gap-3">
          <Users className="text-brand shrink-0" /> 兄弟姊妹即時同步，誰更新一目了然
        </li>
        <li className="flex gap-3">
          <ShieldCheck className="text-brand shrink-0" /> 只有受邀的家人看得到資料
        </li>
      </ul>
      {joinCode && (
        <p className="mt-8 rounded-2xl bg-leaf-soft text-leaf px-4 py-3 font-semibold">
          你收到家人的邀請（{joinCode}），登入後就會加入。
        </p>
      )}
      <div className="mt-auto pt-10 space-y-3">
        {store.mode === 'firebase' ? (
          last ? (
            <>
              <Btn className="w-full min-h-16 text-[1.1rem] !justify-start px-4" onClick={() => go(last.email)} disabled={busy} aria-label={`以 ${last.name} 繼續`}>
                {last.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={last.photo} alt="" className="w-9 h-9 rounded-full bg-white" referrerPolicy="no-referrer" />
                ) : (
                  <GoogleG />
                )}
                <span className="flex flex-col items-start text-left leading-tight min-w-0">
                  <span className="font-bold">{busy ? '登入中…' : `以 ${last.name} 繼續`}</span>
                  <span className="text-[0.85rem] font-normal opacity-85 truncate max-w-[16rem]">{last.email}</span>
                </span>
              </Btn>
              <Btn variant="ghost" className="w-full" onClick={() => go()} disabled={busy}>
                使用其他 Google 帳號
              </Btn>
            </>
          ) : (
            <Btn className="w-full min-h-14 text-[1.1rem]" onClick={() => go()} disabled={busy}>
              <GoogleG /> {busy ? '登入中…' : '使用 Google 帳號登入'}
            </Btn>
          )
        ) : (
          <>
            <p className="rounded-2xl bg-sun-soft text-sun px-4 py-3 text-[0.95rem]">
              尚未設定 Firebase，目前是<b>本機預覽模式</b>：可以完整試用，但資料只存在這支手機，家人看不到。
              <Link href="/setup" className="underline font-semibold ml-1">
                查看設定步驟
              </Link>
            </p>
            <Btn className="w-full min-h-14 text-[1.1rem]" onClick={() => go()} disabled={busy}>
              開始本機預覽
            </Btn>
          </>
        )}
        {err && (
          <p role="alert" className="text-alert text-center">
            {err}
          </p>
        )}
        <p className="text-center text-faint text-[0.85rem]">免記密碼，使用你平常的 Google 帳號。登入一次後會記住，下次打開直接進入。</p>
        {last && (
          <button
            type="button"
            className="block mx-auto text-faint text-[0.85rem] underline underline-offset-4"
            onClick={() => {
              forgetLastAccount()
              setLast(null)
            }}
          >
            不要在這支手機記住 {last.email}
          </button>
        )}
      </div>
    </div>
  )
}

function GoogleG() {
  return (
    <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center" aria-hidden>
      <svg viewBox="0 0 48 48" width="18" height="18">
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.6 17.7 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
        <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z" />
        <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.8 6C6.6 42.6 14.6 48 24 48z" />
      </svg>
    </span>
  )
}

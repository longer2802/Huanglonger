'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ClipboardList, ShieldCheck, Users, MailOpen, Info } from 'lucide-react'
import type { Store } from '@/lib/store'
import { forgetLastAccount, loadLastAccount, type LastAccount } from '@/lib/lastAccount'
import { Btn } from './ui'
import { FamilyWalk, GoogleG, Logo } from './Brand'

const VALUES = [
  { Icon: ClipboardList, title: '安心記錄', text: '看診、用藥、生活開銷，一處掌握' },
  { Icon: Users, title: '家人共享', text: '兄弟姊妹共同掌握長輩近況' },
  { Icon: ShieldCheck, title: '隱私守護', text: '僅限受邀家人查看照護資料' },
]

/** 依 Google 登入按鈕規範：白底、灰框、官方 G 標誌 */
const googleBtn =
  'press w-full min-h-14 rounded-[15px] bg-white border border-[#747775] text-[#1F1F1F] font-semibold text-[1.05rem] inline-flex items-center justify-center gap-3 px-4 hover:bg-[#F7F9F6] disabled:opacity-60'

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
    <div className="min-h-dvh safe-top">
      <div className="mx-auto max-w-[1040px] px-5 sm:px-8 py-8 lg:py-16 lg:grid lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:items-center">
        {/* 第一、二區：品牌與主視覺、品牌文案 */}
        <section aria-label="品牌介紹">
          <div className="flex items-center gap-3">
            <Logo size={52} />
            <span className="text-brand font-semibold text-[1rem] tracking-wide">照護管家</span>
          </div>
          <FamilyWalk className="w-full h-auto max-h-[min(220px,30dvh)] lg:max-h-[340px] mt-5" />
          <h1 className="text-[1.75rem] sm:text-[1.9rem] font-bold leading-tight mt-6 text-ink">長輩安心照護管家</h1>
          <p className="text-[1.15rem] font-semibold text-brand mt-2 leading-snug">
            即使不住在一起，
            <br />
            也能一起把爸媽照顧好。
          </p>
          <p className="text-sub text-[1rem] mt-2">用一份共同的照護紀錄，讓家人的關心不再有距離。</p>
        </section>

        {/* 第三、四區：核心價值與登入 */}
        <section aria-label="開始使用" className="mt-7 lg:mt-0 lg:bg-card lg:rounded-[24px] lg:border lg:border-line lg:p-8 lg:shadow-[var(--shadow-soft)]">
          <ul className="space-y-4">
            {VALUES.map(({ Icon, title, text }) => (
              <li key={title} className="flex gap-3.5 items-center">
                <span className="w-12 h-12 rounded-[14px] bg-brand-soft text-brand flex items-center justify-center shrink-0">
                  <Icon size={24} strokeWidth={2} />
                </span>
                <span>
                  <b className="block text-[1.06rem] font-semibold text-ink">{title}</b>
                  <span className="block text-sub text-[0.95rem]">{text}</span>
                </span>
              </li>
            ))}
          </ul>

          {joinCode && (
            <p className="mt-6 rounded-[16px] bg-leaf-soft text-leaf px-4 py-3 font-semibold flex gap-2 items-start">
              <MailOpen size={20} className="shrink-0 mt-0.5" />
              <span>你收到家人的邀請（{joinCode}），登入後就會加入。</span>
            </p>
          )}

          <div className="mt-7 space-y-3">
            {store.mode === 'firebase' ? (
              last ? (
                <>
                  <button type="button" className={`${googleBtn} !justify-start !min-h-16`} onClick={() => go(last.email)} disabled={busy} aria-label={`以 ${last.name} 繼續`}>
                    {last.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={last.photo} alt="" className="w-10 h-10 rounded-full" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="w-10 h-10 rounded-full bg-[#F1F3F4] flex items-center justify-center">
                        <GoogleG />
                      </span>
                    )}
                    <span className="flex flex-col items-start text-left leading-tight min-w-0 flex-1">
                      <span>{busy ? '登入中…' : `以 ${last.name} 繼續`}</span>
                      <span className="text-[0.88rem] font-normal text-[#444746] truncate max-w-full">{last.email}</span>
                    </span>
                    <GoogleG />
                  </button>
                  <Btn variant="ghost" className="w-full" onClick={() => go()} disabled={busy}>
                    使用其他 Google 帳號
                  </Btn>
                </>
              ) : (
                <button type="button" className={googleBtn} onClick={() => go()} disabled={busy}>
                  <GoogleG /> {busy ? '登入中…' : '使用 Google 帳號登入'}
                </button>
              )
            ) : (
              <>
                <p className="rounded-[16px] bg-sun-soft text-sun px-4 py-3 text-[0.95rem] flex gap-2 items-start">
                  <Info size={18} className="shrink-0 mt-1" />
                  <span>
                    尚未設定 Firebase，目前是<b>本機預覽模式</b>：可以完整試用，但資料只存在這支手機，家人看不到。
                    <Link href="/setup" className="underline font-semibold ml-1">
                      查看設定步驟
                    </Link>
                  </span>
                </p>
                <Btn className="w-full min-h-14" onClick={() => go()} disabled={busy}>
                  開始本機預覽
                </Btn>
              </>
            )}
            {err && (
              <p role="alert" className="text-alert text-center font-semibold">
                {err}
              </p>
            )}
            <p className="text-center text-sub text-[0.95rem]">使用熟悉的 Google 帳號，輕鬆開始。登入一次後會記住，下次打開直接進入。</p>
            {last && (
              <button
                type="button"
                className="block mx-auto min-h-12 text-sub text-[0.92rem] underline underline-offset-4"
                onClick={() => {
                  forgetLastAccount()
                  setLast(null)
                }}
              >
                不要在這支手機記住 {last.email}
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

import type React from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { layoutFromQuery } from '../lib/nowLayout'
import { pick, themeVars } from '../lib/screenText'
import { useRotate } from '../app/useRotate'
import { useApp, useNow } from '../app/store'
import { APP_NAME, HomeButton } from '../components/ui'
import { showNo } from '../lib/numerals'
import { hhmm } from '../lib/time'
import type { PublicBoard } from '../lib/types'

/** 顧客「現在幾號」：只顯示目前叫號，給 LINE 官方帳號選單等外部連結用；不需登入、只讀公開資料 */
export function NowPage() {
  const { be, svc, user, role } = useApp()
  const [b, setB] = useState<PublicBoard | null | undefined>(undefined)
  useEffect(() => be.db.on<PublicBoard>(svc.paths.publicBoard, setB), [be, svc])
  useEffect(() => { document.title = b?.storeName ? `${b.storeName}・現在叫號` : `現在叫號｜${APP_NAME}` }, [b?.storeName])
  const now = useNow()
  const stale = !!b && now - b.updatedAt > 30 * 60_000
  const [q] = useSearchParams()
  const L = useMemo(() => layoutFromQuery(q), [q])
  const preview = q.get('preview') === '1'
  const seed = b?.current ?? 0
  const vars = useMemo(() => themeVars(L.theme, seed), [L.theme, seed])
  const label = pick(L.labels, seed) ?? '現在叫號'
  const msg = useRotate(L.messages, 6)
  return (
    <main className={`relative flex min-h-dvh flex-col items-center justify-center bg-cream px-4 text-center ${user && role && !preview ? 'pb-8 pt-20' : 'py-8'}`} style={vars as React.CSSProperties} data-testid="now-page">
      {user && role && !preview && <div className="absolute left-3 top-[max(env(safe-area-inset-top),12px)]"><HomeButton /></div>}
      {L.showStore && <div className="font-black leading-tight text-forest" style={{ fontSize: `${(18 * L.store) / 100}px` }} data-testid="now-store">{b?.storeName ?? APP_NAME}</div>}
      {b === undefined ? <p className="mt-10 text-leaf">讀取中…</p> : (
        <>
          <div className="mt-6 font-black leading-tight text-leaf" data-testid="now-label" style={{ fontSize: `${(24 * L.label) / 100}px` }}>{!b || !b.open ? L.closed : label}</div>
          <div className="num font-extrabold leading-none text-forest" style={{ fontSize: `min(${(45 * L.number) / 100}vw, ${(40 * L.number) / 100}vh)` }} data-testid="now-number">{b?.current ? showNo(b.current) : '---'}</div>
          {L.showWaiting && !!b?.waiting?.length && (
            <div className="mt-6">
              <div className="font-bold text-ink/60" style={{ fontSize: `${(14 * L.waiting) / 100}px` }}>{L.waitingLabel}</div>
              <div className="mt-2 flex flex-wrap justify-center gap-2">{b.waiting.slice(0, 8).map((x) => <span key={x} className="num rounded-xl bg-mist px-[0.5em] py-[0.15em] font-extrabold text-forest" style={{ fontSize: `${(24 * L.waiting) / 100}px` }}>{showNo(x)}</span>)}</div>
            </div>
          )}
          {msg && <p key={msg} className="fade-in mt-6 max-w-md rounded-2xl bg-mist px-4 py-2 font-black text-forest" style={{ fontSize: `${(18 * L.label) / 100}px` }} data-testid="now-message">{msg}</p>}
          {L.showTime && <p className="mt-8 text-xs text-ink/50">{b ? `畫面會自動更新・更新於 ${hhmm(b.updatedAt)}${stale ? '（資料可能已過時）' : ''}` : '店家開始營業後會顯示號碼'}</p>}
        </>
      )}
    </main>
  )
}

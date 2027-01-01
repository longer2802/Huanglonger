import { useEffect, useState } from 'react'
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
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center bg-cream px-4 py-8 text-center">
      {user && role && <div className="absolute left-3 top-[max(env(safe-area-inset-top),12px)]"><HomeButton /></div>}
      <div className="text-lg font-black text-forest">{b?.storeName ?? APP_NAME}</div>
      {b === undefined ? <p className="mt-10 text-leaf">讀取中…</p> : (
        <>
          <div className="mt-6 text-2xl font-black text-leaf">{!b || !b.open ? '目前未營業' : '現在叫號'}</div>
          <div className="num font-extrabold leading-none text-forest" style={{ fontSize: 'min(45vw, 40vh)' }} data-testid="now-number">{b?.current ? showNo(b.current) : '---'}</div>
          {!!b?.waiting?.length && (
            <div className="mt-6">
              <div className="text-sm font-bold text-ink/60">也可以取餐</div>
              <div className="mt-2 flex flex-wrap justify-center gap-2">{b.waiting.slice(0, 8).map((x) => <span key={x} className="num rounded-xl bg-mist px-3 py-1 text-2xl font-extrabold text-forest">{showNo(x)}</span>)}</div>
            </div>
          )}
          <p className="mt-8 text-xs text-ink/50">{b ? `畫面會自動更新・更新於 ${hhmm(b.updatedAt)}${stale ? '（資料可能已過時）' : ''}` : '店家開始營業後會顯示號碼'}</p>
        </>
      )}
    </main>
  )
}

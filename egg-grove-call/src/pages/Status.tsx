import { useEffect, useState } from 'react'
import { useApp, useNow } from '../app/store'
import { APP_NAME, Mark, HomeButton } from '../components/ui'
import { showNo } from '../lib/numerals'
import { hhmm } from '../lib/time'
import type { PublicBoard } from '../lib/types'

/** 顧客公開查詢：只讀公開看板，不需要登入、看不到任何內部資料 */
export function StatusPage() {
  const { be, svc, user, role } = useApp()
  const [b, setB] = useState<PublicBoard | null | undefined>(undefined)
  useEffect(() => be.db.on<PublicBoard>(svc.paths.publicBoard, setB), [be, svc])
  const now = useNow()
  const [mine, setMine] = useState(() => localStorage.getItem('egc-my-number') ?? '')
  const n = Number(mine)
  const ready = !!n && (b?.current === n || b?.waiting?.includes(n))
  const stale = b && now - b.updatedAt > 30 * 60_000
  return (
    <main className="mx-auto max-w-md px-4 pb-10 pt-6 text-center">
      {user && role && <div className="mb-3 text-left"><HomeButton /></div>}
      <div className="flex items-center justify-center gap-2"><Mark size={40} /><h1 className="text-xl font-black text-forest">{b?.storeName ?? APP_NAME}・取餐進度</h1></div>
      {b === undefined ? <p className="mt-10 text-leaf">讀取中…</p> : !b ? <p className="mt-10 text-ink/60">目前沒有取餐資訊。</p> : (
        <>
          <div className="card mt-5 p-5">
            <div className="text-lg font-black text-leaf">{b.open ? '現在叫號' : '目前未營業'}</div>
            <div className="num text-8xl font-extrabold text-forest" data-testid="public-current">{b.current ? showNo(b.current) : '---'}</div>
          </div>
          <div className="card mt-3 p-4">
            <div className="label">其他可取餐號碼</div>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {(b.waiting ?? []).length ? b.waiting.map((x) => <span key={x} className="num rounded-xl bg-mist px-3 py-1 text-2xl font-extrabold text-forest">{showNo(x)}</span>) : <span className="text-ink/50">沒有</span>}
            </div>
          </div>
          <label className="card mt-3 block p-4 text-left">
            <span className="label">我的號碼（只存在這支手機）</span>
            <input inputMode="numeric" maxLength={3} className="field num mt-1 text-2xl" value={mine} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 3); setMine(v); localStorage.setItem('egc-my-number', v) }} />
            {!!n && <p className={`mt-2 text-lg font-black ${ready ? 'text-orange' : 'text-ink/60'}`}>{ready ? `${showNo(n)} 號可以取餐了！` : `${showNo(n)} 號還在準備中`}</p>}
          </label>
          <p className="mt-3 text-xs text-ink/50">更新於 {hhmm(b.updatedAt)}{stale ? '（資料可能已過時）' : ''}</p>
        </>
      )}
    </main>
  )
}

import { useCallback, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Ban, CheckCheck, CheckCircle2, ChevronLeft, Delete, Home, Megaphone, Pause, Play, RefreshCcw, RotateCcw, SkipForward, Undo2 } from 'lucide-react'
import { useApp, useNow } from '../app/store'
import { usePublishBoard, useToday } from '../app/hooks'
import { Gate } from '../components/Gate'
import { Banner, Brand, Confirm, Dot } from '../components/ui'
import { buzz, toast } from '../components/toastBus'
import { suggestNext, type Kind } from '../lib/counter'
import { CallError } from '../lib/service'
import { keypad, showNo } from '../lib/numerals'
import { durationLabel, hhmmss, waitLevel } from '../lib/time'
import type { CallEvent, PendingPickup } from '../lib/types'

export function RemotePage() {
  return <Gate allow={['admin', 'staff']} kind="remote"><Remote /></Gate>
}

const STATUS: Record<CallEvent['status'], { label: string; cls: string }> = {
  pending: { label: '等待播報', cls: 'bg-[#FDF1D6] text-[#7A5414]' },
  playing: { label: '播報中', cls: 'bg-orange text-white' },
  completed: { label: '已播報', cls: 'bg-mist text-forest' },
  cancelled: { label: '已取消', cls: 'bg-[#F1F1EF] text-ink/50' },
  failed: { label: '播報失敗', cls: 'bg-[#FBE9E5] text-danger' },
}
const REASON: Record<string, string> = {
  'audio-locked': '看板聲音未啟用', 'audio-unsupported': '看板不支援播放', expired: '斷線太久已過期，未播報', 'queue-cleared': '已清空待播',
  'cancelled-by-staff': '店員取消', 'recorded-missing': '錄音不完整，改用系統語音', 'speech-unsupported': '看板不支援語音',
}

function Remote() {
  const { be, svc, settings, counter, connected, role, user, deviceId } = useApp()
  const { date, events, pickups, primaryAlive, primaryDev, cycle, board, primary } = useToday()
  const now = useNow()
  const [input, setInput] = useState('')
  const busy = useRef(false)
  const [, force] = useState(0)
  const [confirm, setConfirm] = useState<null | 'clear' | 'restart' | 'wrap' | 'batch'>(null)
  const isAdmin = role === 'admin'

  const today = counter?.businessDate === date ? counter : null
  const next = today ? suggestNext(today) : settings.startNumber
  const queued = events.filter((e) => e.status === 'pending')
  const failed = events.filter((e) => e.status === 'failed' && now - (e.completedAt ?? 0) < 10 * 60_000).at(-1)
  const lastCalled = events.filter((e) => e.status !== 'cancelled').at(-1)?.number ?? null
  const paused = !!today?.paused
  const primaryOnline = primaryAlive && primaryDev?.online !== false
  const audioOk = primaryOnline && primaryDev?.audio === 'unlocked'
  const mode = be.mode

  usePublishBoard(connected, board.current, board.waiting)

  /** 防連點：同一時間只送出一個操作 */
  const run = useCallback(async (f: () => Promise<unknown>, okMsg?: string, dedupe = false) => {
    // 叫號按鈕：連點直接忽略；其他操作（已取餐、確認視窗）等前一個完成再執行
    if (busy.current && dedupe) return
    for (let i = 0; busy.current && i < 40; i++) await new Promise((r) => setTimeout(r, 50))
    if (!connected) { toast.err('目前離線，恢復連線後再操作'); return }
    busy.current = true; force((x) => x + 1)
    buzz()
    try {
      await f()
      if (okMsg) toast.ok(okMsg)
    } catch (e) {
      if (e instanceof CallError && e.code === 'reached-max') setConfirm('wrap')
      else toast.err(e instanceof CallError ? e.message : '同步失敗，請再按一次')
    } finally {
      setTimeout(() => { busy.current = false; force((x) => x + 1) }, 350)
    }
  }, [connected])

  const call = (kind: Kind, n: number | null) => run(async () => {
    const r = await svc.call(kind, n, user!.uid, settings)
    toast.ok(`${r.recall ? '重新叫號' : '已叫號'} ${showNo(r.number)}`)
    if (kind === 'specific') setInput('')
  }, undefined, true)
  const typed = input ? Number(input) : null
  const disabled = busy.current || !connected

  const waiting = useMemo(() => Object.values(pickups ?? {}).filter((x) => x.cycle === cycle && x.status === 'waiting').sort((a, b) => a.firstCalledAt - b.firstCalledAt), [pickups, cycle])
  const picked = useMemo(() => Object.values(pickups ?? {}).filter((x) => x.cycle === cycle && x.status === 'picked').sort((a, b) => (b.pickedAt ?? 0) - (a.pickedAt ?? 0)).slice(0, 5), [pickups, cycle])

  return (
    <main className="mx-auto max-w-lg px-3 pb-10 pt-[max(env(safe-area-inset-top),10px)]">
      <header className="flex items-center justify-between gap-2">
        <Link to="/" aria-label="首頁" className="btn btn-ghost !min-h-10 !px-2.5"><Home size={20} /></Link>
        <Brand name={settings.storeName} brand={`叫號遙控器・${user?.name ?? ''}`} logo={settings.logoDataUrl} small />
        <div className="ml-auto" />
      </header>

      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        <Dot ok={connected} label={connected ? (mode === 'local' ? '本機 Demo' : '已連線') : '離線'} />
        <Dot ok={primaryOnline} label={primaryOnline ? `看板在線（${primaryDev?.name ?? '主要播報'}）` : '看板離線'} />
        <Dot ok={audioOk && !paused} warn={paused} label={paused ? '已暫停播報' : audioOk ? '語音已啟用' : '語音未啟用'} />
      </div>

      <div className="mt-2 space-y-2">
        {mode === 'local' && <Banner tone="info">本機 Demo：只在「同一個瀏覽器」的分頁之間同步，不是跨裝置同步。設定 Firebase 後才能手機與電視連線。</Banner>}
        {!connected && <Banner tone="danger">網路中斷：叫號按鈕已停用，避免恢復連線後突然大量播報。</Banner>}
        {connected && !primaryOnline && <Banner>沒有主要播報看板在線，叫號不會發出聲音。請打開看板並按「開始營業／啟用語音」。</Banner>}
        {primaryOnline && !audioOk && <Banner tone="danger">看板畫面有更新，但<b>聲音尚未啟用</b>。請到看板點一下「啟用語音」。</Banner>}
        {failed && <Banner tone="danger" action={<button className="btn btn-ghost !min-h-9 !px-3 text-sm" onClick={() => call('recall', failed.number)}>重叫</button>}>{showNo(failed.number)} 號{REASON[failed.reason ?? ''] ?? '播報失敗'}</Banner>}
        {today?.open === false && <Banner action={<button className="btn btn-ghost !min-h-9 !px-3 text-sm" onClick={() => run(() => svc.setOpen(true, settings.startNumber), '已開始營業')}>開始營業</button>}>目前為「結束營業」狀態</Banner>}
      </div>

      <section className="card mt-3 grid grid-cols-3 divide-x divide-line text-center" aria-label="叫號狀態">
        <div className="py-3"><div className="text-xs font-bold text-leaf">目前叫號</div><div className="num text-4xl font-extrabold text-forest" data-testid="remote-current">{board.current ? showNo(board.current) : '---'}</div></div>
        <div className="py-3"><div className="text-xs font-bold text-leaf">下一號</div><div className="num text-4xl font-extrabold text-ink/80" data-testid="remote-next">{next ? showNo(next) : '999'}</div></div>
        <div className="py-3"><div className="text-xs font-bold text-leaf">等待播報</div><div className="num text-4xl font-extrabold text-orange" data-testid="queued">{queued.length}</div></div>
      </section>

      <button className="btn btn-primary mt-3 h-24 w-full !rounded-2xl text-3xl" disabled={disabled} onClick={() => call('next', null)} data-testid="btn-next">
        <SkipForward size={34} aria-hidden />下一號 <span className="num">{next ? showNo(next) : ''}</span>
      </button>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <button className="btn btn-yolk h-16 flex-col !gap-0.5 !px-1 text-[15px]" disabled={disabled || !lastCalled} onClick={() => lastCalled && call('recall', board.current ?? lastCalled)}><RefreshCcw size={22} aria-hidden />重新叫號</button>
        <button className="btn btn-ghost h-16 flex-col !gap-0.5 !px-1 text-[15px]" disabled={disabled || !lastCalled || (board.current ?? lastCalled ?? 0) <= 1} onClick={() => { const b = board.current ?? lastCalled ?? 0; if (b > 1) void call('previous', b - 1) }}><ChevronLeft size={22} aria-hidden />上一號</button>
        <button className="btn btn-ghost h-16 flex-col !gap-0.5 !px-1 text-[15px]" disabled={disabled || !board.current} onClick={() => board.current && run(() => svc.setPicked(date, cycle, board.current!, true), `${showNo(board.current!)} 已取餐`)}><CheckCircle2 size={22} aria-hidden />已取餐</button>
      </div>

      <section className="card mt-3 p-3" aria-label="指定叫號">
        <div className="flex items-center justify-between">
          <span className="label">指定叫號（001～999，可跳號）</span>
          <span className="num text-4xl font-extrabold text-forest" data-testid="typed">{input ? showNo(Number(input)) : '_ _ _'}</span>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'].map((k) => (
            <button key={k} className={`btn h-16 text-2xl ${k === 'clear' || k === 'back' ? 'btn-ghost text-lg' : 'btn-ghost num'}`} onClick={() => { buzz(8); setInput((s) => keypad(s, k)) }} aria-label={k === 'clear' ? '清除' : k === 'back' ? '退格' : k}>
              {k === 'clear' ? '清除' : k === 'back' ? <Delete size={24} aria-hidden /> : k}
            </button>
          ))}
        </div>
        <button className="btn mt-2 h-20 w-full !rounded-2xl bg-orange text-2xl text-white" disabled={disabled || !typed} onClick={() => typed && call('specific', typed)} data-testid="btn-call-now">
          <Megaphone size={28} aria-hidden />立即叫號 {typed ? <span className="num">{showNo(typed)}</span> : null}
        </button>
      </section>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {paused
          ? <button className="btn btn-primary h-14" disabled={disabled} onClick={() => run(() => svc.resume(settings.startNumber), '已恢復播報')}><Play size={20} aria-hidden />恢復播報</button>
          : <button className="btn btn-ghost h-14" disabled={disabled} onClick={() => run(() => svc.pause(settings.startNumber), '已暫停播報')}><Pause size={20} aria-hidden />暫停播報</button>}
        <button className="btn btn-ghost h-14" disabled={disabled || !queued.length} onClick={() => setConfirm('clear')}><Ban size={20} aria-hidden />清空待播（{queued.length}）</button>
      </div>

      <Section title={`待取餐（${waiting.length}）`} right={waiting.length > 1 ? <button className="btn btn-ghost !min-h-9 !px-3 text-sm" onClick={() => setConfirm('batch')}><CheckCheck size={16} aria-hidden />全部已取</button> : null}>
        {waiting.length === 0 ? <p className="text-sm text-ink/50">沒有待取餐</p> : (
          <ul className="space-y-2" data-testid="pickup-list">
            {waiting.map((x) => <PickupRow key={x.number} x={x} now={now} warn={settings.warnMin} alert={settings.alertMin}
              onRecall={() => call('recall', x.number)} onPicked={() => run(() => svc.setPicked(date, cycle, x.number, true), `${showNo(x.number)} 已取餐`)} disabled={disabled} />)}
          </ul>
        )}
        {picked.length > 0 && (
          <div className="mt-3 border-t border-line pt-2">
            <div className="label mb-1">剛完成取餐</div>
            <div className="flex flex-wrap gap-2">
              {picked.map((x) => <button key={x.number} className="btn btn-ghost !min-h-9 !px-3 text-sm" onClick={() => run(() => svc.setPicked(date, cycle, x.number, false), `${showNo(x.number)} 已改回待取餐`)}><Undo2 size={15} aria-hidden /><span className="num">{showNo(x.number)}</span> 取消完成</button>)}
            </div>
          </div>
        )}
      </Section>

      <Section title="最近叫號">
        <ul className="divide-y divide-line" data-testid="recent">
          {[...events].reverse().slice(0, 12).map((e) => (
            <li key={e.eventId} className="flex items-center gap-2 py-2">
              <span className="num w-14 text-2xl font-extrabold text-forest">{showNo(e.number)}</span>
              <span className={`chip ${STATUS[e.status].cls}`}>{STATUS[e.status].label}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-ink/60">{e.type === 'recall' ? '重新叫號・' : e.type === 'specific' ? '指定・' : ''}{hhmmss(e.createdAt)}{e.reason ? `・${REASON[e.reason] ?? e.reason}` : ''}</span>
              {e.status === 'pending' && <button className="btn btn-ghost !min-h-9 !px-2.5 text-sm" onClick={() => run(() => svc.cancel(date, e.eventId), '已取消')}>取消</button>}
              {(e.status === 'failed' || (e.status === 'cancelled' && e.reason === 'expired')) && <button className="btn btn-ghost !min-h-9 !px-2.5 text-sm" onClick={() => call('recall', e.number)}><RotateCcw size={15} aria-hidden />重叫</button>}
            </li>
          ))}
          {!events.length && <li className="py-2 text-sm text-ink/50">今天還沒有叫號</li>}
        </ul>
      </Section>

      <Section title="營業">
        <div className="grid grid-cols-2 gap-2">
          {today?.open !== false
            ? <button className="btn btn-ghost h-12" onClick={() => run(() => svc.setOpen(false, settings.startNumber), '已結束營業')}>結束營業</button>
            : <button className="btn btn-primary h-12" onClick={() => run(() => svc.setOpen(true, settings.startNumber), '已開始營業')}>開始營業</button>}
          <button className="btn btn-danger h-12" disabled={!isAdmin} onClick={() => setConfirm('restart')} title={isAdmin ? '' : '需要管理者'}><RotateCcw size={18} aria-hidden />每日重新開始</button>
        </div>
        {!isAdmin && <p className="mt-2 text-xs text-ink/55">重新開始需要管理者權限。換日（台北時間）會自動從 {showNo(settings.startNumber)} 開始。</p>}
        <p className="mt-2 text-xs text-ink/45">裝置：{deviceId}・主要播報：{primary?.deviceId ?? '無'}</p>
      </Section>

      <Confirm open={confirm === 'clear'} title="清空待播清單？" body={`尚未播報的 ${queued.length} 筆叫號會取消，不會播出。待取餐清單不受影響。`} okLabel="清空" danger onClose={() => setConfirm(null)}
        onOk={() => run(async () => { const n = await svc.clearQueue(date, queued); toast.ok(`已取消 ${n} 筆`) })} />
      <Confirm open={confirm === 'restart'} title="每日重新開始？" body={`號碼會從 ${showNo(settings.startNumber)} 重新開始。今天的叫號紀錄與統計都會保留。`} step2="確定要重新開始叫號嗎？這個動作無法復原。" okLabel="重新開始" danger onClose={() => setConfirm(null)}
        onOk={() => run(() => svc.restart(settings.startNumber), '已重新開始')} />
      <Confirm open={confirm === 'wrap'} title="已經叫到 999 號" body={`要開始新的一輪，從 ${showNo(settings.startNumber)} 號重新叫號嗎？`} okLabel="從頭開始" onClose={() => setConfirm(null)}
        onOk={() => run(() => svc.restart(settings.startNumber), '已開始新的一輪')} />
      <Confirm open={confirm === 'batch'} title="全部標為已取餐？" body={`${waiting.length} 個號碼會從看板移除。`} okLabel="全部已取" onClose={() => setConfirm(null)}
        onOk={() => run(async () => { for (const x of waiting) await svc.setPicked(date, cycle, x.number, true) }, '已全部完成取餐')} />
      <Link to="/" className="btn btn-ghost mt-4 w-full"><ArrowLeft size={18} aria-hidden />回首頁</Link>
    </main>
  )
}

function Section({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return <section className="card mt-3 p-3"><div className="mb-2 flex items-center justify-between"><h2 className="font-black text-forest">{title}</h2>{right}</div>{children}</section>
}

function PickupRow({ x, now, warn, alert, onRecall, onPicked, disabled }: { x: PendingPickup; now: number; warn: number; alert: number; onRecall: () => void; onPicked: () => void; disabled: boolean }) {
  const ms = now - x.firstCalledAt
  const lv = waitLevel(ms, warn, alert)
  const c = lv === 'alert' ? 'border-l-danger' : lv === 'warn' ? 'border-l-yolk' : 'border-l-leaf'
  return (
    <li className={`flex items-center gap-2 rounded-xl border border-line border-l-[6px] ${c} bg-white p-2`} data-level={lv}>
      <span className="num w-16 text-3xl font-extrabold text-forest">{showNo(x.number)}</span>
      <div className="min-w-0 flex-1 text-xs leading-5 text-ink/70">
        <div>等待 <b className="text-ink">{durationLabel(ms)}</b>{x.recallCount ? `・重叫 ${x.recallCount} 次` : ''}</div>
        <div>首次 {hhmmss(x.firstCalledAt)}・最近 {hhmmss(x.lastCalledAt)}</div>
      </div>
      <button className="btn btn-ghost !min-h-12 !px-3" disabled={disabled} onClick={onRecall} aria-label={`重新叫號 ${showNo(x.number)}`}><RefreshCcw size={20} aria-hidden /></button>
      <button className="btn btn-primary !min-h-12 !px-3" disabled={disabled} onClick={onPicked} aria-label={`${showNo(x.number)} 已取餐`}><CheckCircle2 size={20} aria-hidden /></button>
    </li>
  )
}

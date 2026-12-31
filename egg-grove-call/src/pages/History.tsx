import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { useApp, useValue } from '../app/store'
import { Gate } from '../components/Gate'
import { Section } from '../components/ui'
import { dailyStats, sortEvents } from '../lib/queue'
import { showNo } from '../lib/numerals'
import { businessDate, durationLabel, hhmmss } from '../lib/time'
import type { CallEvent, PendingPickup } from '../lib/types'

export function HistoryPage() {
  return <Gate allow={['admin', 'staff']} kind="remote"><History /></Gate>
}

const TYPE: Record<string, string> = { next: '下一號', specific: '指定', recall: '重新叫號', previous: '上一號' }
const ST: Record<string, string> = { pending: '等待播報', playing: '播報中', completed: '已播報', cancelled: '已取消', failed: '失敗' }

function History() {
  const { svc, be } = useApp()
  const [date, setDate] = useState(() => businessDate(be.db.now()))
  const evMap = useValue<Record<string, CallEvent>>(svc.paths.events(date))
  const pickups = useValue<Record<string, PendingPickup>>(svc.paths.pickups(date))
  const events = useMemo(() => sortEvents(evMap), [evMap])
  const s = useMemo(() => dailyStats(events, pickups), [events, pickups])
  const hours = Object.entries(s.byHour).map(([h, n]) => [Number(h), n] as const).sort((a, b) => a[0] - b[0])
  const max = Math.max(1, ...hours.map((x) => x[1]))
  const tiles: [string, string, string][] = [
    ['叫號事件', String(s.callEvents), '含重新叫號，不等於訂單數'],
    ['不同取餐號碼', String(s.distinctNumbers), '最接近實際訂單數（一單一號時）'],
    ['完成取餐', String(s.picked), '店員按「已取餐」的數量'],
    ['重複叫號', String(s.recalls), '同一號碼再叫的次數'],
    ['平均等待取餐', s.avgWaitMs == null ? '—' : durationLabel(s.avgWaitMs), '第一次叫號到完成取餐'],
    ['播報失敗／取消', `${s.failed}／${s.cancelled}`, ''],
  ]
  return (
    <main className="mx-auto max-w-3xl space-y-3 px-4 pb-10 pt-5">
      <div className="flex items-center gap-2"><Link to="/" className="btn btn-ghost !min-h-10 !px-2.5" aria-label="首頁"><ArrowLeft size={20} /></Link><h1 className="text-xl font-black text-forest">每日叫號紀錄</h1></div>
      <label className="block"><span className="label">營業日（台北時間）</span><input type="date" className="field mt-1 max-w-xs" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="stats">
        {tiles.map(([t, v, sub]) => <div key={t} className="card p-3"><div className="text-xs font-bold text-leaf">{t}</div><div className="num text-2xl font-extrabold text-forest">{v}</div>{sub && <div className="text-[11px] text-ink/50">{sub}</div>}</div>)}
      </div>
      <Section title="每小時叫號分布（不含重新叫號）">
        {hours.length === 0 ? <p className="text-sm text-ink/50">沒有資料</p> : (
          <ul className="space-y-1.5">
            {hours.map(([h, n]) => <li key={h} className="flex items-center gap-2 text-sm"><span className="num w-12 text-right">{String(h).padStart(2, '0')}:00</span><span className="h-4 rounded bg-leaf" style={{ width: `${(n / max) * 75}%` }} /><span className="num">{n}</span></li>)}
          </ul>
        )}
      </Section>
      <Section title={`事件（${events.length}）`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead><tr className="text-left text-xs text-leaf"><th className="py-1">序號</th><th>號碼</th><th>類型</th><th>時間</th><th>狀態</th><th>輪次</th></tr></thead>
            <tbody>
              {[...events].reverse().map((e) => <tr key={e.eventId} className="border-t border-line"><td className="num py-1.5">{e.sequence}</td><td className="num font-bold">{showNo(e.number)}</td><td>{TYPE[e.type]}</td><td className="num">{hhmmss(e.createdAt)}</td><td>{ST[e.status]}{e.reason ? `（${e.reason}）` : ''}</td><td>{e.cycle}</td></tr>)}
            </tbody>
          </table>
        </div>
      </Section>
    </main>
  )
}

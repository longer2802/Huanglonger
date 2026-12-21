// 簡潔圖表（純 SVG）：實際營收 vs 當日目標
import { useState, type PointerEvent } from 'react'
import { ceilMoney, type DayPoint } from '../lib/breakeven'
import { mdLabel } from '../lib/date'
import { fmt } from '../lib/format'

/** 每個營業日：長條＝實際營收；橫線＝當天開始時的營收目標 */
export function TargetChart({ series }: { series: DayPoint[] }) {
  const lastIdx = series.length - 1
  const [sel, setSel] = useState<number | null>(null)
  if (!series.length) return <p className="py-6 text-center text-sm text-muted">營業滿一天後會出現每日比較</p>
  const active = sel !== null && sel <= lastIdx ? sel : lastIdx
  const max = Math.max(1, ...series.map((p) => Math.max(p.revenue, p.target ?? 0))) * 1.08
  const W = 320
  const H = 120
  const n = Math.max(series.length, 7)
  const slot = W / n
  const bw = Math.max(4, Math.min(22, slot - 4))
  const y = (v: number) => H - (v / max) * H
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.floor(((e.clientX - r.left) / r.width) * n)
    if (i >= 0 && i <= lastIdx) setSel(i)
  }
  const a = series[active]
  const aTarget = a.target === null ? null : ceilMoney(a.target)
  const status = { closed: '公休日營收', today: '今天（營業中）', met: '達標', missed: '未達標' }[a.status]
  return (
    <figure className="m-0">
      <div className="mb-2 flex min-h-10 items-start justify-between gap-2 text-sm" aria-live="polite">
        <span className="text-ink-2">
          {mdLabel(a.date)}
          <span className={`block text-xs ${a.status === 'missed' ? 'text-neg' : 'text-muted'}`}>{status}</span>
        </span>
        <span className="text-right">
          <span className="num block font-semibold text-ink">實際 ${fmt(a.revenue)}</span>
          <span className="num block text-xs text-muted">{aTarget === null ? '非營業日' : `目標 $${fmt(aTarget)}`}</span>
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H + 16}`}
        className="block w-full touch-none select-none"
        role="img"
        aria-label="每日實際營收與目標比較"
        onPointerMove={pick}
        onPointerDown={pick}
      >
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--color-line)" strokeWidth="1" />
        {series.map((p, i) => {
          const cx = i * slot + slot / 2
          const h = Math.max(p.revenue > 0 ? 2 : 0, H - y(p.revenue))
          return (
            <g key={p.date} opacity={active !== i ? 0.75 : 1}>
              <rect
                x={cx - bw / 2}
                y={H - h}
                width={bw}
                height={h}
                rx={Math.min(4, bw / 2)}
                fill={p.status === 'missed' ? 'var(--color-neg)' : 'var(--color-brand-2)'}
              />
              {p.target !== null && (
                <line
                  x1={cx - bw / 2 - 3}
                  x2={cx + bw / 2 + 3}
                  y1={y(p.target)}
                  y2={y(p.target)}
                  stroke="var(--color-ink)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              )}
            </g>
          )
        })}
        {[...new Set([0, lastIdx])].map((i) => (
          <text key={i} x={i * slot + slot / 2} y={H + 13} textAnchor={i === 0 ? 'start' : 'end'} fontSize="10" fill="var(--color-muted)">
            {Number(series[i].date.slice(5, 7))}/{Number(series[i].date.slice(8))}
          </text>
        ))}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-brand-2" aria-hidden />
          實際營收（達標）
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-neg" aria-hidden />
          未達標
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded bg-ink" aria-hidden />
          當日目標
        </span>
      </figcaption>
    </figure>
  )
}

export function ProgressBar({
  value,
  color = 'var(--color-brand)',
  label,
  marker,
  track = 'bg-sunken',
}: {
  value: number
  color?: string
  label: string
  /** 依營業日進度應達到的位置（0–1） */
  marker?: number
  track?: string
}) {
  const p = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
  return (
    <div
      className={`relative h-2.5 rounded-full ${track}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(p * 100)}
    >
      <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${p * 100}%`, background: color }} />
      {marker !== undefined && marker > 0 && marker < 1 && (
        <span className="absolute -top-1 h-[18px] w-0.5 rounded bg-ink-2" style={{ left: `${marker * 100}%` }} aria-hidden />
      )}
    </div>
  )
}

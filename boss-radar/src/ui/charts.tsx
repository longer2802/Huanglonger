// 簡潔商業圖表（純 SVG，無外部圖表套件）
import { useState } from 'react'
import { fmt } from '../lib/finance'

/** 每日長條趨勢：點選或滑過顯示當日數值；虛線為平均 */
export function DailyBars({
  values,
  month,
  color = 'var(--color-brand-2)',
  label,
  lastDay,
}: {
  values: number[]
  month: string
  color?: string
  label: string
  /** 只平均到這一天（本月到今天） */
  lastDay: number
}) {
  const shown = values.slice(0, Math.max(1, lastDay))
  const lastWithData = shown.reduce((a, v, i) => (v > 0 ? i : a), -1)
  const [sel, setSel] = useState<number | null>(null)
  const active = sel ?? (lastWithData >= 0 ? lastWithData : null)
  const max = Math.max(1, ...values)
  const daysWith = shown.filter((v) => v > 0)
  const avg = daysWith.length ? daysWith.reduce((a, b) => a + b, 0) / daysWith.length : 0
  const W = 320
  const H = 120
  const n = values.length
  const gap = 2
  const bw = (W - gap * (n - 1)) / n
  const y = (v: number) => H - (v / max) * (H - 6)
  const m = Number(month.slice(5))
  return (
    <figure className="m-0">
      <div className="mb-2 flex items-baseline justify-between text-sm" aria-live="polite">
        <span className="text-muted">{active !== null ? `${m}/${active + 1} ${label}` : label}</span>
        <span className="num font-semibold text-ink">{active !== null ? `$${fmt(values[active])}` : '—'}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H + 18}`}
        className="block w-full touch-none select-none"
        role="img"
        aria-label={`${label}每日長條圖，日平均 $${fmt(avg)}`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const i = Math.floor(((e.clientX - r.left) / r.width) * n)
          if (i >= 0 && i < n) setSel(i)
        }}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const i = Math.floor(((e.clientX - r.left) / r.width) * n)
          if (i >= 0 && i < n) setSel(i)
        }}
      >
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--color-line)" strokeWidth="1" />
        {values.map((v, i) => {
          const x = i * (bw + gap)
          const h = Math.max(v > 0 ? 2 : 0, H - y(v))
          return (
            <rect
              key={i}
              x={x}
              y={H - h}
              width={bw}
              height={h}
              rx={Math.min(3, bw / 2)}
              fill={color}
              opacity={active === null || active === i ? 1 : 0.45}
            />
          )
        })}
        {avg > 0 && (
          <>
            <line x1="0" x2={W} y1={y(avg)} y2={y(avg)} stroke="var(--color-ink-2)" strokeWidth="1" strokeDasharray="3 3" />
            <text x={W} y={y(avg) - 4} textAnchor="end" fontSize="10" fill="var(--color-muted)">
              日均 ${fmt(avg)}
            </text>
          </>
        )}
        {[1, 10, 20, n].map((d) => (
          <text
            key={d}
            x={(d - 1) * (bw + gap) + bw / 2}
            y={H + 14}
            textAnchor={d === 1 ? 'start' : d === n ? 'end' : 'middle'}
            fontSize="10"
            fill="var(--color-muted)"
          >
            {m}/{d}
          </text>
        ))}
      </svg>
    </figure>
  )
}

/** 排行橫條：名稱＋數值文字＋單色長條 */
export function RankBars({
  rows,
  color = 'var(--color-brand-2)',
  empty,
}: {
  rows: { label: string; value: number; note?: string }[]
  color?: string
  empty: string
}) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  const total = rows.reduce((a, r) => a + r.value, 0)
  if (!rows.length) return <p className="py-4 text-center text-sm text-muted">{empty}</p>
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="min-w-0 truncate text-ink">
              {r.label}
              {r.note && <span className="ml-1.5 text-xs text-muted">{r.note}</span>}
            </span>
            <span className="num shrink-0 text-ink">
              ${fmt(r.value)}
              <span className="ml-1.5 text-xs text-muted">{total ? Math.round((r.value / total) * 100) : 0}%</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-sunken">
            <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function ProgressBar({ value, color = 'var(--color-brand)', label }: { value: number; color?: string; label: string }) {
  const p = Math.max(0, Math.min(1, value))
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}>
      <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${p * 100}%`, background: color }} />
    </div>
  )
}

import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router'

type Tone = 'forest' | 'sun' | 'coral' | 'sky' | 'cream' | 'wood'
const TONES: Record<Tone, { bg: string; fg: string; shade: string }> = {
  forest: { bg: '#287653', fg: '#FFF8E9', shade: '#164A33' },
  sun: { bg: '#FFD66B', fg: '#193E32', shade: '#C9A13E' },
  coral: { bg: '#FF8667', fg: '#FFFFFF', shade: '#C45E44' },
  sky: { bg: '#83C9F4', fg: '#193E32', shade: '#4E95C2' },
  cream: { bg: '#FFFDF7', fg: '#193E32', shade: '#D9CDB2' },
  wood: { bg: '#B97A48', fg: '#FFF8E9', shade: '#6F4224' },
}

export function Btn({ tone = 'forest', className = '', children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  const t = TONES[tone]
  return (
    <button {...p} className={`btn3d px-5 py-3 ${className}`} style={{ background: t.bg, color: t.fg, ['--shade' as string]: t.shade, ...p.style }}>
      {children}
    </button>
  )
}

export function LinkBtn({ to, tone = 'forest', className = '', children }: { to: string; tone?: Tone; className?: string; children: ReactNode }) {
  const t = TONES[tone]
  return (
    <Link to={to} className={`btn3d inline-flex items-center justify-center px-5 py-3 ${className}`} style={{ background: t.bg, color: t.fg, ['--shade' as string]: t.shade }}>
      {children}
    </Link>
  )
}

export function Page({ title, back = '/', children, actions }: { title: string; back?: string | null; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="min-h-full bg-cream">
      <header className="safe-t sticky top-0 z-20 bg-cream/95 backdrop-blur border-b border-forest/10">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          {back !== null && (
            <Link to={back} className="rounded-full bg-white px-3 py-2 text-sm font-bold shadow-sm ring-1 ring-forest/15" aria-label="返回">
              ← 返回
            </Link>
          )}
          <h1 className="flex-1 text-xl font-extrabold tracking-wide">{title}</h1>
          {actions}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-5 safe-b">{children}</main>
    </div>
  )
}

export function Chip({ active, onClick, children, color }: { active: boolean; onClick: () => void; children: ReactNode; color?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-2xl px-4 py-3 text-base font-bold transition ${active ? 'text-white shadow-md' : 'bg-white text-forest-deep ring-1 ring-forest/20'}`}
      style={active ? { background: color ?? '#287653' } : undefined}
    >
      {children}
    </button>
  )
}

export function Ring({ value, size = 64, color = '#287653', children }: { value: number; size?: number; color?: string; children?: ReactNode }) {
  const r = size / 2 - 6
  const c = 2 * Math.PI * r
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#193E32" strokeOpacity="0.12" strokeWidth="7" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth="7" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  )
}

export const PLAYER_COLORS = ['#EF5B5B', '#3E9FE0', '#F2B52C', '#8E6AD8']
export const PLAYER_NAMES = ['紅隊', '藍隊', '黃隊', '紫隊']

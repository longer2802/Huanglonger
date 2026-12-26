import { X } from 'lucide-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { create } from 'zustand'

export function cx(...a: (string | false | null | undefined)[]) {
  return a.filter(Boolean).join(' ')
}

export function IconButton({ label, onClick, children, disabled, active, className, dark }: { label: string; onClick?: () => void; children: ReactNode; disabled?: boolean; active?: boolean; className?: string; dark?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cx(
        'inline-flex h-11 min-w-11 items-center justify-center rounded-xl transition-colors disabled:opacity-35',
        dark ? 'text-white hover:bg-white/10' : 'text-ink hover:bg-black/5',
        active && (dark ? 'bg-white/15' : 'bg-brand/10 text-brand'),
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Button({ children, onClick, variant = 'primary', className, disabled, type = 'button', full }: { children: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent'; className?: string; disabled?: boolean; type?: 'button' | 'submit'; full?: boolean }) {
  const v = {
    primary: 'bg-brand text-white hover:bg-brand-dark',
    accent: 'bg-accent text-ink hover:brightness-95',
    secondary: 'bg-white text-ink border border-line hover:bg-black/[0.03]',
    ghost: 'text-ink hover:bg-black/5',
    danger: 'bg-white text-danger border border-danger/30 hover:bg-danger/5',
  }[variant]
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={cx('inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition disabled:opacity-40', v, full && 'w-full', className)}>
      {children}
    </button>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <div className="text-[13px] font-medium text-sub">{label}</div>
      {children}
      {hint && <div className="text-xs text-sub">{hint}</div>}
    </div>
  )
}

export function Slider({ label, value, min, max, step = 1, onChange, unit = '', format }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; unit?: string; format?: (v: number) => string }) {
  const id = useId()
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className="w-[4.8rem] shrink-0 text-[13px] text-sub">
        {label}
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="min-w-0 flex-1" />
      <span className="w-14 shrink-0 text-right text-[13px] tabular-nums">{format ? format(value) : `${Math.round(value * 100) / 100}${unit}`}</span>
    </div>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-black/[0.05] p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cx('flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg px-2 text-[13px] font-medium transition', value === o.value ? 'bg-white shadow-sm' : 'text-sub')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
      <span>
        <span className="text-[14px]">{label}</span>
        {hint && <span className="block text-xs text-sub">{hint}</span>}
      </span>
      <span className="relative inline-flex">
        <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-7 w-12 rounded-full bg-black/15 transition peer-checked:bg-brand" />
        <span className="absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
      </span>
    </label>
  )
}

export function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const hex = toHex(value)
  return (
    <label className="flex min-h-11 items-center justify-between gap-3">
      <span className="text-[13px] text-sub">{label}</span>
      <span className="flex items-center gap-2">
        <span className="text-xs text-sub tabular-nums uppercase">{hex}</span>
        <span className="relative h-9 w-9 overflow-hidden rounded-lg border border-line" style={{ background: value }}>
          <input type="color" aria-label={label} value={hex} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </span>
      </span>
    </label>
  )
}

function toHex(c: string) {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map((x) => x + x).join('').toLowerCase()
  const m = c.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const [r, g, b] = m[1].split(',').map((x) => Math.round(Number(x.trim())))
    return '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')
  }
  return '#000000'
}

export function Section({ title, children, defaultOpen = true, right }: { title: string; children: ReactNode; defaultOpen?: boolean; right?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="border-b border-line last:border-0">
      <div className="flex items-center">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-11 flex-1 items-center justify-between py-2 text-left text-[14px] font-semibold">
          {title}
          <span className={cx('text-sub transition', open ? 'rotate-180' : '')}>⌄</span>
        </button>
        {right}
      </div>
      {open && <div className="space-y-2 pb-4">{children}</div>}
    </section>
  )
}

export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className={cx('safe-bottom max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl bg-white sm:rounded-2xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-4 py-2">
          <h2 className="text-[16px] font-bold">{title}</h2>
          <IconButton label="關閉" onClick={onClose}>
            <X size={20} />
          </IconButton>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  )
}

// ───────── 提示訊息 ─────────
interface Toast {
  id: number
  text: string
  tone: 'info' | 'error' | 'success'
}
export const useToasts = create<{ list: Toast[]; push(text: string, tone?: Toast['tone']): void; drop(id: number): void }>((set, get) => ({
  list: [],
  push(text, tone = 'info') {
    const id = Date.now() + Math.random()
    set({ list: [...get().list, { id, text, tone }] })
    setTimeout(() => get().drop(id), tone === 'error' ? 5200 : 2800)
  },
  drop(id) {
    set({ list: get().list.filter((t) => t.id !== id) })
  },
}))
export const toast = (text: string, tone?: Toast['tone']) => useToasts.getState().push(text, tone)

export function Toasts() {
  const list = useToasts((s) => s.list)
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[max(12px,env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4">
      {list.map((t) => (
        <div key={t.id} className={cx('pointer-events-auto max-w-sm rounded-xl px-4 py-2.5 text-[14px] font-medium shadow-lg', t.tone === 'error' ? 'bg-danger text-white' : t.tone === 'success' ? 'bg-brand text-white' : 'bg-ink text-white')}>
          {t.text}
        </div>
      ))}
    </div>
  )
}

/** 品牌 Logo：「字」＋聲波，森林綠 */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#176B55" />
      <text x="29" y="45" textAnchor="middle" fontSize="36" fontWeight="900" fill="#fff" fontFamily="'PingFang TC','Noto Sans TC',sans-serif">
        字
      </text>
      <path d="M47 38 q5 6.5 0 13 M52 34 q8.5 10.5 0 21" stroke="#D4F56A" strokeWidth="3.6" fill="none" strokeLinecap="round" />
    </svg>
  )
}

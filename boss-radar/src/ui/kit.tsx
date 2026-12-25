// 共用 UI 元件（Design System）
import { useEffect, useState, type ButtonHTMLAttributes, type ComponentType, type HTMLAttributes, type ReactNode } from 'react'
import { ChevronRight, X, type LucideProps } from 'lucide-react'
import type { Cat } from '../lib/categories'
import { CAT_BG } from './tokens'
import { fmt } from '../lib/format'

type Icon = ComponentType<LucideProps>

export function Card({ children, className = '', ...rest }: { children: ReactNode; className?: string } & HTMLAttributes<HTMLElement>) {
  return (
    <section className={`rounded-[var(--radius-card)] border border-line bg-surface ${className}`} {...rest}>
      {children}
    </section>
  )
}

export function SectionTitle({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-end justify-between gap-2 px-1">
      <div>
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {sub && <p className="text-xs text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  )
}

type BtnKind = 'primary' | 'secondary' | 'ghost' | 'danger'
const BTN: Record<BtnKind, string> = {
  primary: 'bg-brand text-white active:bg-brand-2 disabled:bg-line disabled:text-muted',
  secondary: 'bg-surface text-ink border border-line active:bg-sunken disabled:text-muted',
  ghost: 'text-brand active:bg-brand-soft disabled:text-muted',
  danger: 'text-neg active:bg-neg-soft',
}

export function Button({
  kind = 'primary',
  icon: I,
  children,
  className = '',
  size = 'md',
  ...rest
}: {
  kind?: BtnKind
  icon?: Icon
  size?: 'md' | 'lg' | 'sm'
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const h = size === 'lg' ? 'h-14 text-[17px]' : size === 'sm' ? 'h-9 text-sm px-3' : 'h-12 text-[15px]'
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-[var(--radius-ctl)] px-4 font-semibold transition-colors ${h} ${BTN[kind]} ${className}`}
      {...rest}
    >
      {I && <I size={size === 'sm' ? 16 : 20} strokeWidth={2} aria-hidden />}
      {children}
    </button>
  )
}

export function Money({ value, className = '', signed = false }: { value: number | null | undefined; className?: string; signed?: boolean }) {
  if (value === null || value === undefined || !Number.isFinite(value)) return <span className={`num ${className}`}>—</span>
  const neg = value < 0
  return (
    <span className={`num whitespace-nowrap ${className}`}>
      {neg ? '−' : signed && value > 0 ? '+' : ''}${fmt(Math.abs(value))}
    </span>
  )
}

export function Metric({
  label,
  value,
  tone,
  hint,
  size = 'md',
}: {
  label: string
  value: number | null
  tone?: 'pos' | 'neg' | 'auto' | Cat
  hint?: string
  size?: 'md' | 'lg'
}) {
  const color =
    tone === 'auto'
      ? value !== null && value < 0
        ? 'text-neg'
        : 'text-ink'
      : tone === 'pos'
        ? 'text-pos'
        : tone === 'neg'
          ? 'text-neg'
          : 'text-ink'
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-[13px] text-muted">
        {tone && tone !== 'auto' && tone !== 'pos' && tone !== 'neg' && (
          <span className={`inline-block h-2 w-2 rounded-full ${CAT_BG[tone]}`} aria-hidden />
        )}
        {label}
      </p>
      <Money value={value} className={`block font-semibold ${size === 'lg' ? 'text-[32px] leading-tight' : 'text-xl'} ${color}`} />
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  )
}

export function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'warn' | 'neg' | 'brand' }) {
  const c = {
    muted: 'bg-sunken text-ink-2',
    warn: 'bg-warn-soft text-warn',
    neg: 'bg-neg-soft text-neg',
    brand: 'bg-brand-soft text-brand',
  }[tone]
  return <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${c}`}>{children}</span>
}

/** 設定頁清單列 */
export function ListRow({
  icon: I,
  label,
  hint,
  children,
  onClick,
  danger,
}: {
  icon?: Icon
  label: string
  hint?: string
  children?: ReactNode
  onClick?: () => void
  danger?: boolean
}) {
  const inner = (
    <>
      {I && (
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${danger ? 'bg-neg-soft text-neg' : 'bg-brand-soft text-brand'}`}>
          <I size={18} strokeWidth={1.9} aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] ${danger ? 'text-neg' : 'text-ink'}`}>{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      {children}
      {onClick && !children && <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />}
    </>
  )
  const cls = 'flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left'
  return onClick ? (
    <button className={`${cls} active:bg-sunken`} onClick={onClick}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

export function ListGroup({ title, children, footer }: { title?: string; children: ReactNode; footer?: string }) {
  return (
    <div>
      {title && <p className="mb-1.5 px-4 text-xs font-semibold tracking-wide text-muted">{title}</p>}
      <div className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">{children}</div>
      {footer && <p className="mt-1.5 px-4 text-xs leading-relaxed text-muted">{footer}</p>}
    </div>
  )
}

/** 千分位金額輸入 */
export function AmountInput({
  value,
  onChange,
  label,
  className = '',
  big = false,
  placeholder = '0',
  suffix,
}: {
  value: number | null
  onChange: (v: number | null) => void
  label: string
  className?: string
  big?: boolean
  placeholder?: string
  suffix?: string
}) {
  return (
    <span className={`flex items-baseline gap-1 ${className}`}>
      {!suffix && <span className={`text-muted ${big ? 'text-xl' : ''}`}>$</span>}
      <input
        inputMode="numeric"
        aria-label={label}
        value={value === null ? '' : fmt(value)}
        placeholder={placeholder}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d]/g, '')
          onChange(raw === '' ? null : Number(raw))
        }}
        className={`num w-full min-w-0 bg-transparent text-right font-semibold text-ink outline-none placeholder:text-line ${big ? 'text-[28px]' : 'text-[16px]'}`}
      />
      {suffix && <span className="text-muted">{suffix}</span>}
    </span>
  )
}

/** 可輸入小數的數字欄（百分比、天數等）；輸入中保留字串，避免「38.」被吃掉小數點 */
export function DecimalInput({
  value,
  onChange,
  label,
  className = '',
  suffix,
  allowNegative = false,
}: {
  value: number
  onChange: (v: number) => void
  label: string
  className?: string
  suffix?: string
  allowNegative?: boolean
}) {
  const [text, setText] = useState(String(value))
  const [last, setLast] = useState(value)
  if (value !== last) {
    // 外部改了數值（例如按快捷鍵）就同步顯示
    setLast(value)
    if (Number(text) !== value) setText(String(value))
  }
  return (
    <span className={`flex items-baseline gap-1 ${className}`}>
      <input
        inputMode="decimal"
        aria-label={label}
        value={text}
        placeholder="0"
        onChange={(e) => {
          let raw = e.target.value.replace(allowNegative ? /[^\d.-]/g : /[^\d.]/g, '')
          raw = raw.replace(/(?!^)-/g, '').replace(/(\..*)\./g, '$1')
          setText(raw)
          const n = Number(raw)
          if (raw !== '' && raw !== '-' && raw !== '.' && Number.isFinite(n)) {
            setLast(n)
            onChange(n)
          } else if (raw === '') {
            setLast(0)
            onChange(0)
          }
        }}
        className="num w-full min-w-0 bg-transparent text-right text-[16px] font-semibold text-ink outline-none placeholder:text-line"
      />
      {suffix && <span className="text-muted">{suffix}</span>}
    </span>
  )
}

export function Chips<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T | null | undefined
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-9 rounded-full border px-3 text-sm ${
            value === o.value ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink-2 active:bg-sunken'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-brand' : 'bg-line'}`}
    >
      <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  )
}

/** 底部抽屜 */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', k)
      document.body.style.overflow = prev
    }
  }, [onClose])
  return (
    <div className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/35" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="sheet-in flex max-h-[92dvh] w-full max-w-[520px] flex-col rounded-t-[20px] bg-bg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h3 className="text-[17px] font-semibold">{title}</h3>
          <button onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-sunken text-ink-2" aria-label="關閉">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {footer && <div className="pb-safe border-t border-line bg-surface px-4 pt-3">{footer}</div>}
      </div>
    </div>
  )
}

/** 置中確認視窗（確定／取消） */
export function Dialog({
  title,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  title: string
  children: ReactNode
  confirmLabel: string
  cancelLabel?: string
  onConfirm: () => void
  onCancel?: () => void
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && (onCancel ?? onConfirm)()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onCancel, onConfirm])
  return (
    <div className="fade-in fixed inset-0 z-[60] flex items-center justify-center bg-black/45 px-6">
      <div role="alertdialog" aria-modal="true" aria-label={title} className="w-full max-w-[360px] rounded-[20px] bg-surface p-5 shadow-xl">
        <h3 className="text-center text-[18px] font-bold">{title}</h3>
        <div className="mt-3 text-[15px]">{children}</div>
        <div className={`mt-5 grid gap-2 ${cancelLabel ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {cancelLabel && onCancel && (
            <Button kind="secondary" onClick={onCancel}>
              {cancelLabel}
            </Button>
          )}
          <Button onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  )
}

/** 表單欄位；group=true 用於選項群組（避免 label 包住按鈕造成誤觸） */
export function Field({ label, children, hint, group = false }: { label: string; children: ReactNode; hint?: string; group?: boolean }) {
  const inner = (
    <>
      <span className="mb-1 block text-[13px] font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </>
  )
  return group ? (
    <div role="group" aria-label={label} className="block">
      {inner}
    </div>
  ) : (
    <label className="block">{inner}</label>
  )
}

export const inputCls =
  'h-12 w-full rounded-[var(--radius-ctl)] border border-line bg-surface px-3 text-ink outline-none focus:border-brand'

export function Empty({ icon: I, title, hint, action }: { icon: Icon; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line px-6 py-10 text-center">
      <I size={28} className="text-muted" strokeWidth={1.6} aria-hidden />
      <p className="mt-2 font-semibold text-ink-2">{title}</p>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

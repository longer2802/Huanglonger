'use client'
import { useEffect, useId, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { agoLabel } from '@/lib/dates'
import type { Meta } from '@/lib/types'

type Variant = 'primary' | 'soft' | 'ghost' | 'danger' | 'leaf'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-white shadow-sm active:brightness-95',
  soft: 'bg-brand-soft text-brand active:brightness-95',
  ghost: 'bg-transparent text-sub border border-line active:bg-line/40',
  danger: 'bg-alert-soft text-alert active:brightness-95',
  leaf: 'bg-leaf-soft text-leaf active:brightness-95',
}

export function Btn({ variant = 'primary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...p}
      className={`min-h-12 px-4 rounded-2xl font-semibold text-[1rem] inline-flex items-center justify-center gap-2 transition disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    />
  )
}

export function Card({ children, className = '', ...p }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section {...p} className={`bg-card rounded-3xl border border-line p-4 shadow-[0_1px_2px_rgba(80,50,20,0.05)] ${className}`}>
      {children}
    </section>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between mt-6 mb-2 px-1">
      <h2 className="text-[1.15rem] font-bold">{children}</h2>
      {action}
    </div>
  )
}

export function Field({ label, hint, className = '', ...p }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="block text-[0.95rem] font-semibold text-sub mb-1">
        {label}
      </label>
      <input id={id} {...p} className={`w-full min-h-12 rounded-xl border border-line bg-white px-3 text-ink placeholder:text-faint ${className}`} />
      {hint && <p className="text-[0.85rem] text-faint mt-1">{hint}</p>}
    </div>
  )
}

export function Area({ label, ...p }: { label: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="block text-[0.95rem] font-semibold text-sub mb-1">
        {label}
      </label>
      <textarea id={id} rows={3} {...p} className="w-full rounded-xl border border-line bg-white px-3 py-2 text-ink placeholder:text-faint" />
    </div>
  )
}

export function Select({ label, options, ...p }: { label: string; options: { value: string; label: string }[] } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="block text-[0.95rem] font-semibold text-sub mb-1">
        {label}
      </label>
      <select id={id} {...p} className="w-full min-h-12 rounded-xl border border-line bg-white px-3 text-ink">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}

/** 從底部滑出的表單 */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="w-full max-w-lg mx-auto bg-bg rounded-t-3xl max-h-[92dvh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h2 className="text-[1.2rem] font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="關閉" className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-sub">
            <X size={24} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-4 space-y-4">{children}</div>
        {footer && <div className="px-5 pt-2 safe-bottom border-t border-line bg-bg">{footer}</div>}
      </div>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-center text-faint py-6 px-4 text-[0.95rem]">{children}</p>
}

/** 這筆資料是誰、什麼時候更新的 */
export function UpdatedBy({ m }: { m: Meta }) {
  if (!m.updatedBy) return null
  return (
    <p className="text-[0.8rem] text-faint mt-2">
      {m.updatedBy.name} 更新・{agoLabel(m.updatedAt)}
    </p>
  )
}

export function Chip({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'brand' | 'leaf' | 'alert' | 'sun' }) {
  const t = {
    plain: 'bg-line/60 text-sub',
    brand: 'bg-brand-soft text-brand',
    leaf: 'bg-leaf-soft text-leaf',
    alert: 'bg-alert-soft text-alert',
    sun: 'bg-sun-soft text-sun',
  }[tone]
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.85rem] font-semibold ${t}`}>{children}</span>
}

let toastTimer: ReturnType<typeof setTimeout> | undefined
/** 簡單的提示泡泡（不依賴 React 狀態，任何地方都能呼叫） */
export function toast(msg: string) {
  let el = document.getElementById('toast')
  if (!el) {
    el = document.createElement('div')
    el.id = 'toast'
    el.setAttribute('role', 'status')
    el.className = 'pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-28 z-[60] w-max max-w-[90vw] text-center rounded-2xl bg-ink text-white px-4 py-3 text-[0.95rem] shadow-lg transition-opacity'
    document.body.appendChild(el)
  }
  el.textContent = msg
  el.style.opacity = '1'
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el && (el.style.opacity = '0'), 2600)
}

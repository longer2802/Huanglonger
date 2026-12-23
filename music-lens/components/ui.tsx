'use client'
import type { ReactNode, ButtonHTMLAttributes } from 'react'

export function Btn({ variant = 'ghost', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'soft' }) {
  const v = {
    primary: 'bg-teal text-bg font-semibold active:bg-teal2',
    soft: 'bg-panel2 text-ink active:bg-line',
    ghost: 'text-dim active:text-ink',
    danger: 'bg-bad/15 text-bad active:bg-bad/25',
  }[variant]
  return <button type="button" {...p} className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 min-h-11 text-[15px] disabled:opacity-40 ${v} ${className}`} />
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-panel border border-line p-4 ${className}`}>{children}</div>
}

export function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) {
  return <p className={`text-[13px] leading-relaxed ${tone === 'warn' ? 'text-warn' : 'text-dim'}`}>{children}</p>
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/60" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="w-full max-w-lg mx-auto rounded-t-3xl bg-panel border-t border-line p-5 safe-bottom max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold mb-3">{title}</h2>
        {children}
      </div>
    </div>
  )
}

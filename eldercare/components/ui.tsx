'use client'
import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { CircleCheck, CircleDashed, Clock3, Info, TriangleAlert, X, type LucideIcon } from 'lucide-react'
import { agoLabel } from '@/lib/dates'
import type { Meta } from '@/lib/types'

/* ───────── 按鈕 ───────── */

type Variant = 'primary' | 'soft' | 'ghost' | 'danger' | 'leaf'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-white shadow-[var(--shadow-soft)] hover:bg-brand-hover',
  soft: 'bg-brand-soft text-brand hover:brightness-[0.97]',
  ghost: 'bg-card text-ink border border-line hover:bg-brand-soft/50', // 次要按鈕
  danger: 'bg-alert-soft text-alert hover:brightness-[0.97]',
  leaf: 'bg-leaf-soft text-leaf hover:brightness-[0.97]',
}

/** PrimaryButton／SecondaryButton：高度 ≥ 52px、圓角 15px、按下縮放 0.98 */
export function Btn({ variant = 'primary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...p}
      className={`press min-h-[3.1rem] px-5 rounded-[15px] font-semibold text-[1.03rem] inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
    />
  )
}

/** 純文字的小動作按鈕（例如區塊右上角「新增」「查看全部」） */
export function LinkBtn({ className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...p} className={`press min-h-12 px-2 -mr-2 rounded-xl text-brand font-semibold text-[0.98rem] inline-flex items-center gap-1 ${className}`} />
}

/* ───────── 版面 ───────── */

/** InfoCard：白底、20px 圓角、極淡陰影 */
export function Card({ children, className = '', ...p }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section {...p} className={`bg-card rounded-[var(--radius-card)] border border-line p-4 sm:p-5 shadow-[var(--shadow-soft)] ${className}`}>
      {children}
    </section>
  )
}

/** 各分頁頂端的標題列 */
export function AppHeader({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 pt-2 pb-1">
      <div className="min-w-0">
        <h1 className="text-[1.6rem] font-bold leading-tight">{title}</h1>
        {sub && <p className="text-sub text-[0.95rem] mt-0.5">{sub}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  )
}

/** SectionHeader */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between mt-7 mb-3 px-0.5">
      <h2 className="text-[1.18rem] font-semibold">{children}</h2>
      {action}
    </div>
  )
}

/** 分段切換（看診／用藥／開銷） */
export function Segmented<K extends string>({ label, items, value, onChange }: { label: string; items: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void }) {
  return (
    <div role="tablist" aria-label={label} className={`grid bg-line/60 rounded-[16px] p-1 mt-4`} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map(([k, text]) => (
        <button
          key={k}
          role="tab"
          type="button"
          aria-selected={value === k}
          onClick={() => onChange(k)}
          className={`press min-h-12 rounded-[13px] font-semibold text-[1rem] ${value === k ? 'bg-card text-brand shadow-[var(--shadow-soft)]' : 'text-sub'}`}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

/* ───────── 表單 ───────── */

const inputCls = 'w-full min-h-[3.1rem] rounded-[13px] border bg-card px-3.5 text-ink placeholder:text-faint/80 transition-colors focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20'

function Label({ id, label, required }: { id: string; label: string; required?: boolean }) {
  // 「必填」放在 <label> 外，讀屏軟體由 aria-required 得知，欄位名稱維持乾淨
  return (
    <div className="flex items-baseline gap-1 mb-1.5">
      <label htmlFor={id} className="text-[0.95rem] font-semibold text-ink">
        {label}
      </label>
      {required && (
        <span className="text-alert text-[0.9rem] font-semibold" aria-hidden>
          *必填
        </span>
      )}
    </div>
  )
}

/** FormField：標題在上、高度 ≥ 52px、錯誤訊息緊貼欄位 */
export function Field({ label, hint, error, required, className = '', ...p }: { label: string; hint?: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <div>
      <Label id={id} label={label} required={required} />
      <input id={id} aria-required={required || undefined} aria-invalid={!!error || undefined} aria-describedby={error || hint ? id + '-d' : undefined} {...p} className={`${inputCls} ${error ? 'border-alert' : 'border-line'} ${className}`} />
      {error ? (
        <p id={id + '-d'} className="text-[0.9rem] text-alert mt-1 flex items-center gap-1">
          <TriangleAlert size={15} /> {error}
        </p>
      ) : (
        hint && (
          <p id={id + '-d'} className="text-[0.9rem] text-faint mt-1">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

export function Area({ label, required, ...p }: { label: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId()
  return (
    <div>
      <Label id={id} label={label} required={required} />
      <textarea id={id} rows={3} {...p} className={`${inputCls} border-line py-2.5 leading-relaxed`} />
    </div>
  )
}

export function Select({ label, options, required, ...p }: { label: string; options: { value: string; label: string }[] } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId()
  return (
    <div>
      <Label id={id} label={label} required={required} />
      <select id={id} {...p} className={`${inputCls} border-line appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2220%22 height=%2220%22 fill=%22none%22 stroke=%22%2352665e%22 stroke-width=%222%22 stroke-linecap=%22round%22 viewBox=%220 0 24 24%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-no-repeat bg-[right_0.8rem_center] pr-10`}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}

/* ───────── 視窗 ───────── */

function useLockScroll(onEsc: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onEsc()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onEsc])
}

/** BottomSheet：手機從底部滑出，平板以上置中顯示 */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useLockScroll(onClose)
  return (
    <div className="anim-fade fixed inset-0 z-50 flex items-end md:items-center md:p-6 bg-[#203831]/40" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="anim-sheet w-full max-w-lg mx-auto bg-bg rounded-t-[24px] md:rounded-[24px] max-h-[92dvh] md:max-h-[86dvh] flex flex-col shadow-[var(--shadow-lift)]" onClick={(e) => e.stopPropagation()}>
        <div className="md:hidden mx-auto mt-2 h-1.5 w-10 rounded-full bg-line" aria-hidden />
        <div className="flex items-center justify-between px-5 pt-3 pb-2">
          <h2 className="text-[1.25rem] font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="關閉" className="press w-12 h-12 -mr-2 rounded-full flex items-center justify-center text-sub hover:bg-line/50">
            <X size={24} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-5 space-y-4">{children}</div>
        {footer && <div className="px-5 pt-3 safe-bottom border-t border-line bg-bg rounded-b-[24px]">{footer}</div>}
      </div>
    </div>
  )
}

/* ConfirmDialog：取代瀏覽器 confirm()，任何地方都能 await confirmDialog(...) */
interface Ask {
  title: string
  body?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  resolve: (ok: boolean) => void
}
let pushAsk: ((a: Ask) => void) | null = null
export function confirmDialog(o: Omit<Ask, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => (pushAsk ? pushAsk({ ...o, resolve }) : resolve(window.confirm(o.title))))
}
export function ConfirmHost() {
  const [ask, setAsk] = useState<Ask | null>(null)
  useEffect(() => {
    pushAsk = setAsk
    return () => {
      pushAsk = null
    }
  }, [])
  if (!ask) return null
  const done = (ok: boolean) => {
    ask.resolve(ok)
    setAsk(null)
  }
  return <ConfirmView ask={ask} done={done} />
}
function ConfirmView({ ask, done }: { ask: Ask; done: (ok: boolean) => void }) {
  useLockScroll(() => done(false))
  return (
    <div className="anim-fade fixed inset-0 z-[70] flex items-center justify-center p-5 bg-[#203831]/45" onClick={() => done(false)}>
      <div role="alertdialog" aria-modal="true" aria-label={ask.title} className="anim-pop w-full max-w-sm bg-card rounded-[22px] p-5 shadow-[var(--shadow-lift)]" onClick={(e) => e.stopPropagation()}>
        <div className="flex gap-3 items-start">
          {ask.danger && (
            <span className="w-11 h-11 rounded-full bg-alert-soft text-alert flex items-center justify-center shrink-0">
              <TriangleAlert size={22} />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-[1.15rem] font-bold leading-snug">{ask.title}</h2>
            {ask.body && <p className="text-sub mt-1">{ask.body}</p>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 mt-5">
          <Btn variant="ghost" onClick={() => done(false)}>
            {ask.cancelLabel ?? '取消'}
          </Btn>
          <Btn className={ask.danger ? '!bg-alert hover:!bg-alert' : ''} onClick={() => done(true)} autoFocus>
            {ask.confirmLabel ?? '確定'}
          </Btn>
        </div>
      </div>
    </div>
  )
}

/* ───────── 狀態與小元件 ───────── */

export function Empty({ children, icon: Icon }: { children: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="text-center text-sub py-7 px-4 text-[0.98rem] rounded-[var(--radius-card)] border border-dashed border-line bg-card/60">
      {Icon && (
        <span className="mx-auto mb-2 w-12 h-12 rounded-full bg-brand-soft text-brand flex items-center justify-center">
          <Icon size={24} />
        </span>
      )}
      {children}
    </div>
  )
}

/** 這筆資料是誰、什麼時候更新的 */
export function UpdatedBy({ m }: { m: Meta }) {
  if (!m.updatedBy) return null
  return (
    <p className="text-[0.88rem] text-faint mt-2">
      {m.updatedBy.name} 更新・{agoLabel(m.updatedAt)}
    </p>
  )
}

type Tone = 'plain' | 'brand' | 'leaf' | 'alert' | 'sun' | 'info'
const TONE: Record<Tone, string> = {
  plain: 'bg-line/60 text-sub',
  brand: 'bg-brand-soft text-brand',
  leaf: 'bg-leaf-soft text-leaf',
  alert: 'bg-alert-soft text-alert',
  sun: 'bg-sun-soft text-sun',
  info: 'bg-info-soft text-info',
}
export function Chip({ children, tone = 'plain' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.88rem] font-semibold ${TONE[tone]}`}>{children}</span>
}

/** StatusBadge：顏色＋圖示＋文字，不只靠顏色判斷 */
export type Status = 'done' | 'todo' | 'alert' | 'info' | 'none'
const STATUS: Record<Status, { tone: Tone; Icon: LucideIcon }> = {
  done: { tone: 'leaf', Icon: CircleCheck },
  todo: { tone: 'sun', Icon: Clock3 },
  alert: { tone: 'alert', Icon: TriangleAlert },
  info: { tone: 'info', Icon: Info },
  none: { tone: 'plain', Icon: CircleDashed },
}
export function StatusBadge({ status, children }: { status: Status; children: ReactNode }) {
  const { tone, Icon } = STATUS[status]
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.88rem] font-semibold whitespace-nowrap ${TONE[tone]}`}>
      <Icon size={15} strokeWidth={2.4} aria-hidden />
      {children}
    </span>
  )
}

/** LoadingSkeleton */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />
}

let toastTimer: ReturnType<typeof setTimeout> | undefined
/** Toast：簡單的提示泡泡（不依賴 React 狀態，任何地方都能呼叫） */
export function toast(msg: string) {
  let el = document.getElementById('toast')
  if (!el) {
    el = document.createElement('div')
    el.id = 'toast'
    el.setAttribute('role', 'status')
    el.className =
      'pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-[80] w-max max-w-[90vw] text-center rounded-[16px] bg-ink text-white px-5 py-3 text-[0.98rem] font-semibold shadow-[var(--shadow-lift)] transition-all duration-200'
    document.body.appendChild(el)
  }
  el.textContent = msg
  el.style.opacity = '1'
  el.style.transform = 'translate(-50%, 0)'
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    if (!el) return
    el.style.opacity = '0'
    el.style.transform = 'translate(-50%, 8px)'
  }, 2600)
}

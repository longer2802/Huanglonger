import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Home, Info, X } from 'lucide-react'
import { Link } from 'react-router'
import { create } from './toastBus'

export const APP_NAME = '移動叫號機'

/** App 圖示：手機＋叫號數字＋聲波（原創）；店家上傳 Logo 時改用店家 Logo */
export function Mark({ size = 40, src, alt = '' }: { size?: number; src?: string | null; alt?: string }) {
  if (src) return <img src={src} alt={alt} width={size} height={size} className="shrink-0 rounded-xl object-contain" style={{ width: size, height: size }} />
  return <AppIcon size={size} />
}

export function AppIcon({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden className="shrink-0">
      <rect width="512" height="512" rx="112" fill="#214E3B" />
      <rect x="118" y="104" width="176" height="304" rx="40" fill="#FFF9EE" />
      <rect x="138" y="150" width="136" height="204" rx="18" fill="#F6C453" />
      <rect x="182" y="124" width="48" height="10" rx="5" fill="#214E3B" opacity=".35" />
      <path d="M198 190h28v124h22v24h-72v-24h22v-92l-20 9v-25z" fill="#214E3B" />
      <path d="M346 214a60 60 0 0 1 0 84M384 176a114 114 0 0 1 0 160" fill="none" stroke="#FFF9EE" strokeWidth="26" strokeLinecap="round" />
    </svg>
  )
}

export function Brand({ name, brand, logo, small }: { name: string; brand: string; logo?: string | null; small?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Mark size={small ? 34 : 42} src={logo} alt={name} />
      <div className="min-w-0 leading-tight">
        <div className={`truncate font-black text-forest ${small ? 'text-[17px]' : 'text-xl'}`}>{name}</div>
        <div className="num text-xs font-bold tracking-wide text-leaf">{brand}</div>
      </div>
    </div>
  )
}

export function Dot({ ok, warn, label }: { ok: boolean; warn?: boolean; label: string }) {
  const c = ok ? 'bg-leaf' : warn ? 'bg-orange' : 'bg-danger'
  return <span className="inline-flex items-center gap-1.5 text-xs font-bold"><span className={`h-2.5 w-2.5 rounded-full ${c}`} aria-hidden />{label}</span>
}

export function Banner({ tone = 'warn', children, action }: { tone?: 'warn' | 'info' | 'danger'; children: ReactNode; action?: ReactNode }) {
  const s = tone === 'danger' ? 'bg-[#FBE9E5] text-danger border-[#E8C7BF]' : tone === 'info' ? 'bg-mist text-forest border-line' : 'bg-[#FDF1D6] text-[#7A5414] border-[#F0D99B]'
  const I = tone === 'info' ? Info : AlertTriangle
  return (
    <div role={tone === 'info' ? 'note' : 'alert'} className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm font-bold ${s}`}>
      <I size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}

export function Confirm({ open, title, body, okLabel = '確定', danger, onOk, onClose, step2 }: {
  open: boolean; title: string; body: ReactNode; okLabel?: string; danger?: boolean; onOk: () => void; onClose: () => void; step2?: string
}) {
  const [stage, setStage] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (open) { setStage(0); ref.current?.querySelector('button')?.focus() } }, [open])
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  const second = !!step2 && stage === 1
  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/40 p-3 sm:place-items-center" onClick={onClose}>
      <div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby="cf-t" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 id="cf-t" className="text-lg font-black">{second ? '再確認一次' : title}</h2>
        <div className="mt-2 text-[15px] text-ink/80">{second ? step2 : body}</div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button className="btn btn-ghost" onClick={onClose}>取消</button>
          <button className={`btn ${danger ? 'bg-danger text-white' : 'btn-primary'}`} onClick={() => { if (step2 && stage === 0) setStage(1); else { onOk(); onClose() } }}>
            {step2 && stage === 0 ? '下一步' : okLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export function Toasts() {
  const [list, setList] = useState<{ id: number; text: string; tone: 'ok' | 'err' | 'info' }[]>([])
  useEffect(() => create((t) => {
    setList((l) => [...l.slice(-2), t])
    setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), t.tone === 'err' ? 5000 : 2200)
  }), [])
  return (
    <div className="pointer-events-none fixed inset-x-0 top-2 z-[60] flex flex-col items-center gap-2 px-3" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} role="status" className={`pointer-events-auto flex max-w-md items-center gap-2 rounded-xl px-4 py-2.5 text-[15px] font-bold shadow-lg ${t.tone === 'err' ? 'bg-danger text-white' : t.tone === 'ok' ? 'bg-forest text-white' : 'bg-ink text-white'}`}>
          {t.tone === 'err' ? <X size={18} aria-hidden /> : t.tone === 'ok' ? <CheckCircle2 size={18} aria-hidden /> : <Info size={18} aria-hidden />}
          {t.text}
        </div>
      ))}
    </div>
  )
}

export function Section({ title, children, right, id }: { title: string; children: ReactNode; right?: ReactNode; id?: string }) {
  return (
    <section className="card p-4" aria-labelledby={id}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id={id} className="text-[17px] font-black text-forest">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  )
}

/** 每頁左上角的「首頁」按鈕（有文字，手機上一眼看得到） */
export function HomeButton({ className = '' }: { className?: string }) {
  return <Link to="/" className={`btn btn-ghost !min-h-11 shrink-0 !px-3 text-[15px] ${className}`} data-testid="home-btn"><Home size={18} aria-hidden />首頁</Link>
}

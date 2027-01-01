import { APP_ICON_SVG } from './appIcon'
import { Building2, ChevronLeft, ChevronRight, CircleDollarSign, HandCoins, Landmark, Package, Percent, UserRound, type LucideProps } from 'lucide-react'
import type { ComponentType } from 'react'
import { addMonths, monthLabel, type Cat, type Month } from '../lib/books'

export const CAT_ICON: Record<Cat, ComponentType<LucideProps>> = {
  income: Landmark,
  rent: Building2,
  loan: HandCoins,
  salary: UserRound,
  amort: Package,
  tax: Percent,
  other: CircleDollarSign,
}

/** 單色小圓點用來識別類別，文字一律用 ink */
export const CAT_DOT: Record<Cat, string> = {
  income: 'bg-[#2e6b4e]',
  rent: 'bg-[#4f6475]',
  loan: 'bg-[#8a6a3b]',
  salary: 'bg-[#5b5f97]',
  amort: 'bg-[#6f7d5a]',
  tax: 'bg-[#a3432f]',
  other: 'bg-[#747a75]',
}

export function Stepper({ label, value, onPrev, onNext, sub }: { label: string; value: string; onPrev: () => void; onNext: () => void; sub?: string }) {
  return (
    <div className="flex items-center justify-between gap-2" role="group" aria-label={label}>
      <button onClick={onPrev} aria-label={`上一個${label}`} className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-ink-2 active:bg-sunken">
        <ChevronLeft size={20} />
      </button>
      <div className="text-center">
        <p data-testid={`${label}-label`} className="text-[17px] font-semibold">{value}</p>
        {sub && <p className="text-xs text-muted">{sub}</p>}
      </div>
      <button onClick={onNext} aria-label={`下一個${label}`} className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-ink-2 active:bg-sunken">
        <ChevronRight size={20} />
      </button>
    </div>
  )
}

export function MonthStepper({ month, onChange, sub }: { month: Month; onChange: (m: Month) => void; sub?: string }) {
  return <Stepper label="月份" value={monthLabel(month)} sub={sub} onPrev={() => onChange(addMonths(month, -1))} onNext={() => onChange(addMonths(month, 1))} />
}

export const APP_NAME = '我的店家內帳'

/** 店家 Logo；沒上傳就用 App 圖示 */
export function Mark({ size = 36, src }: { size?: number; src?: string }) {
  if (src) return <img src={src} width={size} height={size} alt="店家 Logo" className="shrink-0 rounded-[22%] object-cover" style={{ width: size, height: size }} />
  return <img src={`data:image/svg+xml;utf8,${encodeURIComponent(APP_ICON_SVG)}`} width={size} height={size} alt="" aria-hidden className="shrink-0" />
}

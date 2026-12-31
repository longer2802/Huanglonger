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

export function Mark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <rect width="48" height="48" rx="12" fill="#1f4d3a" />
      <ellipse cx="24" cy="26" rx="11" ry="13" fill="#fff9ee" />
      <circle cx="24" cy="29" r="5.5" fill="#f6c453" />
      <path d="M24 8c3 2 4 5 3 8-3-1-4-4-3-8z" fill="#47745b" />
    </svg>
  )
}

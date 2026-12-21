// 分類圖示與顏色（Design tokens）
import { Banknote, Landmark, PackageX, Receipt, Truck, type LucideProps } from 'lucide-react'
import type { ComponentType } from 'react'
import type { Cat } from '../lib/categories'

type Icon = ComponentType<LucideProps>

export const CAT_ICON: Record<Cat, Icon> = {
  income: Banknote,
  purchase: Truck,
  expense: Receipt,
  loss: PackageX,
  nonop: Landmark,
}
export const CAT_TEXT: Record<Cat, string> = {
  income: 'text-c-income',
  purchase: 'text-c-purchase',
  expense: 'text-c-expense',
  loss: 'text-c-loss',
  nonop: 'text-c-nonop',
}
export const CAT_BG: Record<Cat, string> = {
  income: 'bg-c-income',
  purchase: 'bg-c-purchase',
  expense: 'bg-c-expense',
  loss: 'bg-c-loss',
  nonop: 'bg-c-nonop',
}


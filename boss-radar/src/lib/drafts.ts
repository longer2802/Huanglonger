import type { Cat } from './categories'
import { todayStr } from './date'
import type { DraftTxn } from './ledger-parser'

let seq = 0
/** 手動新增用的空白草稿 */
export const blankDraft = (cat: Cat | null = null, date = todayStr()): DraftTxn => ({
  key: `n${Date.now().toString(36)}${seq++}`,
  date,
  cat,
  sub: null,
  name: '',
  amount: null,
  paid: true,
  pending: ['分類無法判斷'],
})


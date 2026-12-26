'use client'
import { createContext, useContext, useEffect } from 'react'

/** 從「＋新增」或首頁快速記錄跳到某頁並直接打開新增表單 */
export type AddAction = 'visit' | 'med' | 'expense' | 'event' | 'help' | 'contact'
export type Seg = 'visits' | 'meds' | 'money'
export interface Intent {
  action?: AddAction
  seg?: Seg
  n: number
}
export const IntentCtx = createContext<{ intent: Intent; clear: () => void }>({ intent: { n: 0 }, clear: () => {} })

/** 收到指定的新增動作時執行一次 */
export function useIntentAction(action: AddAction, run: () => void) {
  const { intent, clear } = useContext(IntentCtx)
  useEffect(() => {
    if (intent.action === action) {
      clear()
      run()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent.n])
}
export const useIntent = () => useContext(IntentCtx)

'use client'
import { useState } from 'react'
import type { NewDoc } from '@/lib/store'
import type { ColName } from '@/lib/types'
import { useFam } from './useFamily'
import { confirmDialog, toast } from './ui'

/** 新增／修改／刪除一筆資料，統一處理錯誤與提示 */
export function useSave<C extends ColName>(col: C) {
  const { store, family, user } = useFam()
  const [busy, setBusy] = useState(false)
  const save = async (data: NewDoc<C>, id?: string) => {
    setBusy(true)
    try {
      await store.saveDoc(family.id, col, user, data, id)
      toast(id ? '已更新，家人會即時看到' : '已新增，家人會即時看到')
      return true
    } catch (e) {
      toast((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  const remove = async (id: string, what: string) => {
    if (!(await confirmDialog({ title: `確定要刪除「${what}」嗎？`, body: '刪除後所有家人都看不到，無法復原。', confirmLabel: '刪除', danger: true }))) return false
    try {
      await store.removeDoc(family.id, col, id)
      toast('已刪除')
      return true
    } catch (e) {
      toast((e as Error).message)
      return false
    }
  }
  return { save, remove, busy }
}

/** 移除 id 與更新紀錄等欄位，只留要存的資料 */
export function strip<T extends object>(x: T): T {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, updatedBy, updatedAt, ...rest } = x as T & { id?: string; updatedBy?: unknown; updatedAt?: unknown }
  return rest as T
}

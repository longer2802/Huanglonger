// 單筆紀錄編輯（確認頁與每日紀錄共用）：只保留分類確認、金額修正、日期與是否已含在成本模型
import { useState } from 'react'
import { Check, Trash2 } from 'lucide-react'
import { costIncluded, type Profile } from '../lib/breakeven'
import { CATS, CAT_ORDER, SUB_MAP, subsOf, type Cat, type Method } from '../lib/categories'
import { AmountInput, Button, Chips, Field, Sheet, Toggle, inputCls } from './kit'

export interface EditTxn {
  key: string
  date: string
  cat: Cat | null
  sub: string | null
  name: string
  vendor?: string
  amount: number | null
  method?: Method
  paid: boolean
  note?: string
  remember?: boolean
  inModel?: boolean
}

export function TxnSheet({
  value,
  profile,
  title,
  onSave,
  onDelete,
  onClose,
}: {
  value: EditTxn
  profile: Profile
  title: string
  onSave: (v: EditTxn) => void
  onDelete?: () => void
  onClose: () => void
}) {
  const [v, setV] = useState<EditTxn>(value)
  const [confirmDel, setConfirmDel] = useState(false)
  const set = (p: Partial<EditTxn>) => setV((x) => ({ ...x, ...p }))
  const subChanged = v.sub !== value.sub && v.sub !== null
  const valid = !!v.sub && v.amount !== null && v.amount > 0 && !!v.date
  const memoryKey = v.cat === 'purchase' ? v.vendor || v.name : v.name
  const costLike = (v.cat === 'expense' || v.cat === 'loss') && !!v.sub
  const included = costLike ? costIncluded({ cat: v.cat!, sub: v.sub!, inModel: v.inModel }, profile) : true

  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <div className="space-y-2 pb-1">
          <Button className="w-full" icon={Check} disabled={!valid} onClick={() => onSave({ ...v, remember: subChanged && v.remember })}>
            {valid ? '儲存這筆' : !v.sub ? '請選擇分類' : '請輸入金額'}
          </Button>
          {onDelete &&
            (confirmDel ? (
              <div className="grid grid-cols-2 gap-2">
                <Button kind="secondary" onClick={() => setConfirmDel(false)}>
                  取消
                </Button>
                <Button kind="danger" className="border border-neg" icon={Trash2} onClick={onDelete}>
                  確定刪除
                </Button>
              </div>
            ) : (
              <Button kind="danger" className="w-full" icon={Trash2} onClick={() => setConfirmDel(true)}>
                刪除這筆
              </Button>
            ))}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-[var(--radius-ctl)] border border-line bg-surface px-4 py-3">
          <span className="text-[13px] text-ink-2">金額</span>
          <AmountInput big label="金額" value={v.amount} onChange={(a) => set({ amount: a })} />
        </div>
        <Field label="名稱">
          <input className={inputCls} value={v.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} placeholder="例如：雞蛋、清潔用品" />
        </Field>
        <Field group label="大類">
          <Chips
            label="大類"
            value={v.cat}
            options={CAT_ORDER.map((c) => ({ value: c, label: CATS[c].label }))}
            onChange={(c) => set({ cat: c, sub: v.cat === c ? v.sub : subsOf(c)[0].key, inModel: undefined })}
          />
        </Field>
        {v.cat && (
          <Field group label="分類">
            <Chips label="分類" value={v.sub} options={subsOf(v.cat).map((s) => ({ value: s.key, label: s.label }))} onChange={(s) => set({ sub: s, inModel: undefined })} />
          </Field>
        )}
        {subChanged && memoryKey.trim() && (
          <label className="flex items-start gap-3 rounded-[var(--radius-ctl)] bg-brand-soft px-3 py-3 text-sm text-brand">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--color-brand)]" checked={!!v.remember} onChange={(e) => set({ remember: e.target.checked })} />
            <span>
              記住這個設定：以後提到「{memoryKey.trim()}」自動歸到「{SUB_MAP[v.sub!]?.label}」
            </span>
          </label>
        )}
        <Field label="日期">
          <input type="date" className={inputCls} value={v.date} onChange={(e) => e.target.value && set({ date: e.target.value })} />
        </Field>
        {v.cat === 'purchase' && (
          <p className="rounded-[var(--radius-ctl)] bg-sunken px-3 py-2.5 text-sm text-ink-2">進貨屬於變動成本，已由售價與成本（或成本率）涵蓋，不會再從盈虧扣一次。</p>
        )}
        {costLike && (
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-ctl)] border border-line bg-surface px-4 py-3">
            <span>
              <span className="block text-[15px]">{included ? '已包含在成本模型' : '額外費用'}</span>
              <span className="block text-xs text-muted">
                {included
                  ? v.cat === 'loss'
                    ? '已算在變動成本裡，不另外扣'
                    : '已算在每月固定成本裡，不另外扣'
                  : '原本的成本模型沒有算到，會提高本月兩平目標'}
              </span>
            </span>
            <Toggle label="已包含在成本模型" on={included} onChange={(on) => set({ inModel: on })} />
          </div>
        )}
        <Field label="備註（選填）">
          <input className={inputCls} value={v.note ?? ''} maxLength={200} onChange={(e) => set({ note: e.target.value || undefined })} />
        </Field>
      </div>
    </Sheet>
  )
}

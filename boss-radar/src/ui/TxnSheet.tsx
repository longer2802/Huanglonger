// 單筆交易編輯（確認頁與明細頁共用）
import { useState } from 'react'
import { Check, Trash2 } from 'lucide-react'
import { CATS, CAT_ORDER, METHODS, SUB_MAP, subsOf, type Cat, type Method } from '../lib/categories'
import type { Vendor } from '../lib/ledger-parser'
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
}

export function TxnSheet({
  value,
  vendors,
  title,
  onSave,
  onDelete,
  onClose,
}: {
  value: EditTxn
  vendors: Vendor[]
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
  const paidLabel = v.cat === 'income' ? ['已入帳', '未入帳'] : ['已付款', '未付款']
  const memoryKey = v.cat === 'purchase' ? v.vendor || v.name : v.name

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
            onChange={(c) => set({ cat: c, sub: v.cat === c ? v.sub : subsOf(c)[0].key, paid: c === 'income' ? v.paid : v.paid })}
          />
        </Field>
        {v.cat && (
          <Field group label="分類">
            <Chips label="分類" value={v.sub} options={subsOf(v.cat).map((s) => ({ value: s.key, label: s.label }))} onChange={(s) => set({ sub: s })} />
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
        {v.cat === 'purchase' && (
          <Field label="廠商" hint="同一家廠商會累積進貨紀錄與未付貨款">
            <input className={inputCls} list="vendor-list" value={v.vendor ?? ''} maxLength={40} onChange={(e) => set({ vendor: e.target.value })} placeholder="例如：雞蛋廠商" />
            <datalist id="vendor-list">
              {vendors.map((x) => (
                <option key={x.id} value={x.name} />
              ))}
            </datalist>
          </Field>
        )}
        <Field label="日期">
          <input type="date" className={inputCls} value={v.date} onChange={(e) => e.target.value && set({ date: e.target.value })} />
        </Field>
        <Field group label="付款方式">
          <Chips
            label="付款方式"
            value={v.method}
            options={(Object.keys(METHODS) as Method[]).map((m) => ({ value: m, label: METHODS[m] }))}
            onChange={(m) => set({ method: m })}
          />
        </Field>
        {v.cat !== 'loss' && v.cat !== 'nonop' && (
          <div className="flex items-center justify-between rounded-[var(--radius-ctl)] border border-line bg-surface px-4 py-3">
            <span>
              <span className="block text-[15px]">{v.paid ? paidLabel[0] : paidLabel[1]}</span>
              <span className="block text-xs text-muted">
                {v.cat === 'income' ? '未入帳的收入不計入收支結餘' : '未付款會列入應付廠商貨款，付清後才計入現金支出'}
              </span>
            </span>
            <Toggle label={paidLabel[0]} on={v.paid} onChange={(p) => set({ paid: p })} />
          </div>
        )}
        <Field label="備註（選填）">
          <input className={inputCls} value={v.note ?? ''} maxLength={200} onChange={(e) => set({ note: e.target.value || undefined })} />
        </Field>
      </div>
    </Sheet>
  )
}

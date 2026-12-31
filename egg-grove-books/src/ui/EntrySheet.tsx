import { useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { AmountInput, Button, Chips, Dialog, Field, Sheet, inputCls } from './kit'
import { CAT_LABEL, EXPENSE_CATS, monthLabel, type Cat, type Entry, type Month } from '../lib/books'
import { uid, update, useData } from '../lib/store'
import { toast } from './toast'
import { money } from '../lib/format'

export function EntrySheet({ month, entry, kind, onClose }: { month: Month; entry?: Entry; kind: 'income' | 'expense'; onClose: () => void }) {
  const data = useData()
  const [isIncome, setIsIncome] = useState(entry ? entry.cat === 'income' : kind === 'income')
  const [cat, setCat] = useState<Cat>(entry?.cat ?? (kind === 'income' ? 'income' : 'rent'))
  const [amount, setAmount] = useState<number | null>(entry?.amount ?? null)
  const [payee, setPayee] = useState(entry?.payee ?? '')
  const [note, setNote] = useState(entry?.note ?? '')
  const [confirmDel, setConfirmDel] = useState(false)
  const busy = useRef(false)
  const c: Cat = isIncome ? 'income' : cat === 'income' ? 'rent' : cat
  const err = !amount || amount <= 0 ? '請輸入金額' : c === 'salary' && !payee.trim() ? '請選擇或輸入薪水發給誰' : null

  const save = () => {
    if (err || busy.current) return
    busy.current = true
    const p = payee.trim()
    const next: Entry = {
      id: entry?.id ?? uid(), month, cat: c, amount: amount!, at: entry?.at ?? Date.now(),
      ...(c === 'salary' ? { payee: p } : {}), ...(note.trim() ? { note: note.trim() } : {}),
    }
    const ok = update((d) => ({
      ...d,
      entries: entry ? d.entries.map((x) => (x.id === entry.id ? next : x)) : [...d.entries, next],
      staff: c === 'salary' && p && !d.staff.includes(p) ? [...d.staff, p] : d.staff,
    }))
    if (ok) toast.ok(entry ? '已更新' : `已記錄${CAT_LABEL[c].replace('（存入）', '')} ${money(next.amount)}`)
    else toast.err('儲存失敗，請看畫面上方提示')
    onClose()
  }
  const del = () => {
    update((d) => ({ ...d, entries: d.entries.filter((x) => x.id !== entry!.id) }))
    toast.ok('已刪除')
    onClose()
  }

  return (
    <Sheet
      title={`${entry ? '修改' : '新增'}・${monthLabel(month)}`}
      onClose={onClose}
      footer={
        <div className="flex gap-2 pb-1">
          {entry && <Button kind="danger" icon={Trash2} onClick={() => setConfirmDel(true)} aria-label="刪除這筆">刪除</Button>}
          <Button className="flex-1" size="lg" disabled={!!err} onClick={save}>{err ?? '儲存'}</Button>
        </div>
      }
    >
      <div className="space-y-5">
        <Field label="收入還是支出" group>
          <Chips label="收入還是支出" value={isIncome ? 'in' : 'out'} onChange={(v) => setIsIncome(v === 'in')} options={[{ value: 'in', label: '收入（存入）' }, { value: 'out', label: '支出' }]} />
        </Field>
        {!isIncome && (
          <Field label="支出類別" group>
            <Chips label="支出類別" value={c} onChange={setCat} options={EXPENSE_CATS.map((x) => ({ value: x, label: CAT_LABEL[x] }))} />
          </Field>
        )}
        {c === 'salary' && (
          <Field label="發給誰" group hint="新名字會自動加入員工名單">
            {data.staff.length > 0 && (
              <div className="mb-2"><Chips label="員工" value={data.staff.includes(payee) ? payee : null} onChange={setPayee} options={data.staff.map((s) => ({ value: s, label: s }))} /></div>
            )}
            <input className={inputCls} aria-label="員工姓名" placeholder="輸入姓名" value={payee} onChange={(e) => setPayee(e.target.value.slice(0, 40))} />
          </Field>
        )}
        <Field label={isIncome ? '存入金額' : '金額'}>
          <div className="rounded-[var(--radius-ctl)] border border-line bg-surface px-3 py-2">
            <AmountInput big label={isIncome ? '存入金額' : '金額'} value={amount} onChange={setAmount} />
          </div>
        </Field>
        <Field label="備註（選填）">
          <input className={inputCls} aria-label="備註" placeholder={isIncome ? '例如：12 月營收存入' : '例如：房東、銀行名稱'} value={note} onChange={(e) => setNote(e.target.value.slice(0, 200))} />
        </Field>
      </div>
      {confirmDel && (
        <Dialog title="刪除這筆紀錄？" confirmLabel="刪除" cancelLabel="取消" onConfirm={del} onCancel={() => setConfirmDel(false)}>
          <p className="text-center text-ink-2">{CAT_LABEL[c]} {money(amount ?? 0)}，刪除後無法復原。</p>
        </Dialog>
      )}
    </Sheet>
  )
}

// 今日帳目：從首頁「今日營運目標」的「編輯」打開，列出今天的營業額、貨款與費用，點一筆即可修改或刪除
import { Plus, ReceiptText } from 'lucide-react'
import { SUB_MAP } from '../lib/categories'
import { mdLabel } from '../lib/date'
import { vendorName, type AppData, type Txn } from '../lib/store'
import { Badge, Button, Empty, Money, Sheet } from './kit'
import { CAT_BG } from './tokens'

export function TodayEntries({
  data,
  today,
  onClose,
  onEdit,
  onAdd,
}: {
  data: AppData
  today: string
  onClose: () => void
  onEdit: (t: Txn) => void
  onAdd: () => void
}) {
  const list = data.txns.filter((t) => t.date === today).sort((a, b) => order(a) - order(b) || a.createdAt - b.createdAt)
  const income = list.filter((t) => t.cat === 'income').reduce((a, t) => a + t.amount, 0)
  const purchase = list.filter((t) => t.cat === 'purchase').reduce((a, t) => a + t.amount, 0)
  const other = list.filter((t) => t.cat === 'expense' || t.cat === 'loss').reduce((a, t) => a + t.amount, 0)

  return (
    <Sheet
      title={`今日帳目・${mdLabel(today)}`}
      onClose={onClose}
      footer={
        <div className="grid grid-cols-[1fr_auto] gap-2 pb-3">
          <Button kind="secondary" icon={Plus} onClick={onAdd}>
            新增一筆
          </Button>
          <Button onClick={onClose}>完成</Button>
        </div>
      }
    >
      <dl className="grid grid-cols-3 gap-2 rounded-[var(--radius-card)] bg-surface p-3 text-center" aria-label="今日合計">
        <div>
          <dt className="text-xs text-muted">營業額</dt>
          <dd><Money value={income} className="text-[17px] font-bold text-pos" /></dd>
        </div>
        <div>
          <dt className="text-xs text-muted">貨款</dt>
          <dd><Money value={purchase} className="text-[17px] font-bold" /></dd>
        </div>
        <div>
          <dt className="text-xs text-muted">其他費用</dt>
          <dd><Money value={other} className="text-[17px] font-bold" /></dd>
        </div>
      </dl>

      {list.length === 0 ? (
        <div className="mt-4">
          <Empty icon={ReceiptText} title="今天還沒有紀錄" hint="按下方「新增一筆」，或回首頁用語音／文字記錄。" />
        </div>
      ) : (
        <>
          <p className="mt-4 mb-2 px-1 text-[13px] text-ink-2">點一筆即可修改金額、分類，或刪除。</p>
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-surface" aria-label="今日明細">
            {list.map((t) => (
              <li key={t.id}>
                <button onClick={() => onEdit(t)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-sunken" aria-label={`修改 ${label(data, t)} ${t.amount} 元`}>
                  <span className={`h-8 w-1 shrink-0 rounded-full ${CAT_BG[t.cat]}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">{label(data, t)}</span>
                    <span className="mt-0.5 flex gap-1">
                      <Badge>{SUB_MAP[t.sub]?.label ?? '未分類'}</Badge>
                    </span>
                  </span>
                  <Money value={t.amount} className={`text-[16px] font-semibold ${t.cat === 'income' ? 'text-pos' : 'text-ink'}`} />
                  <span className="text-sm text-brand">修改</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  )
}

const ORDER: Record<string, number> = { income: 0, purchase: 1, expense: 2, loss: 3, nonop: 4 }
const order = (t: Txn) => ORDER[t.cat] ?? 9
const label = (data: AppData, t: Txn) => (t.cat === 'purchase' ? vendorName(data, t) : undefined) ?? t.name

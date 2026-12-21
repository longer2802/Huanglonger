// 廠商管理：本月進貨、未付貨款、別名、常用分類、月結／現結、付清
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, CircleCheck, Plus, Store } from 'lucide-react'
import { METHODS, SUB_MAP, subsOf, type Method } from '../lib/categories'
import { mdLabel, monthLabel, monthOf, shiftMonth, todayStr } from '../lib/date'
import { vendorStats } from '../lib/finance'
import { newId, type AppData, type Txn, type Vendor } from '../lib/store'
import { Badge, Button, Card, Chips, Empty, Field, Money, Sheet, inputCls } from '../ui/kit'

export function Vendors({
  data,
  onSaveVendor,
  onPay,
  onEditTxn,
}: {
  data: AppData
  onSaveVendor: (v: Vendor) => void
  onPay: (ids: string[]) => void
  onEditTxn: (t: Txn) => void
}) {
  const cur = todayStr().slice(0, 7)
  const [month, setMonth] = useState(cur)
  const [open, setOpen] = useState<Vendor | null>(null)
  const stats = useMemo(() => vendorStats(data, month), [data, month])
  const totalMonth = stats.reduce((a, s) => a + s.monthPurchase, 0)
  const totalUnpaid = stats.reduce((a, s) => a + s.unpaid, 0)
  const earliest = data.txns.reduce((a, t) => (monthOf(t.date) < a ? monthOf(t.date) : a), cur)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-line bg-surface p-1">
        <button className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 disabled:opacity-30" onClick={() => setMonth(shiftMonth(month, -1))} disabled={month <= earliest} aria-label="上個月">
          <ChevronLeft size={22} />
        </button>
        <span className="text-[17px] font-semibold">{monthLabel(month)}</span>
        <button className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 disabled:opacity-30" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= cur} aria-label="下個月">
          <ChevronRight size={22} />
        </button>
      </div>

      <Card className="grid grid-cols-2 gap-4 p-4">
        <div>
          <p className="text-[13px] text-muted">當月進貨貨款</p>
          <Money value={totalMonth} className="text-2xl font-semibold" />
        </div>
        <div>
          <p className="text-[13px] text-muted">未付貨款（累計）</p>
          <Money value={totalUnpaid} className={`text-2xl font-semibold ${totalUnpaid ? 'text-warn' : ''}`} />
        </div>
      </Card>

      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">廠商 <span className="text-sm font-normal text-muted">{stats.length} 家</span></h2>
        <Button kind="ghost" size="sm" icon={Plus} onClick={() => setOpen({ id: '', name: '', aliases: [], sub: 'food', terms: 'cash', createdAt: Date.now() })}>
          新增廠商
        </Button>
      </div>

      {stats.length === 0 ? (
        <Empty icon={Store} title="還沒有廠商" hint="記帳時提到的進貨廠商會自動建立在這裡" />
      ) : (
        <Card className="divide-y divide-line">
          {stats.map((s) => {
            const v = data.vendors.find((x) => x.id === s.vendorId)!
            return (
              <button key={s.vendorId} onClick={() => setOpen(v)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-sunken">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                  <Store size={18} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{s.name}</span>
                  <span className="mt-0.5 flex flex-wrap gap-1">
                    <Badge>{SUB_MAP[v.sub]?.label ?? '未分類'}</Badge>
                    {v.terms === 'monthly' && <Badge tone="brand">月結</Badge>}
                    {s.unpaid > 0 && <Badge tone="warn">未付 ${s.unpaid.toLocaleString('zh-TW')}</Badge>}
                  </span>
                </span>
                <span className="text-right">
                  <Money value={s.monthPurchase} className="block text-[16px] font-semibold" />
                  <span className="text-xs text-muted">{s.monthCount} 筆</span>
                </span>
              </button>
            )
          })}
        </Card>
      )}

      {open && (
        <VendorSheet
          vendor={open}
          data={data}
          month={month}
          onClose={() => setOpen(null)}
          onSave={(v) => {
            onSaveVendor(v.id ? v : { ...v, id: newId() })
            setOpen(null)
          }}
          onPay={onPay}
          onEditTxn={(t) => {
            setOpen(null)
            onEditTxn(t)
          }}
        />
      )}
    </div>
  )
}

function VendorSheet({
  vendor,
  data,
  month,
  onClose,
  onSave,
  onPay,
  onEditTxn,
}: {
  vendor: Vendor
  data: AppData
  month: string
  onClose: () => void
  onSave: (v: Vendor) => void
  onPay: (ids: string[]) => void
  onEditTxn: (t: Txn) => void
}) {
  const [v, setV] = useState(vendor)
  const [aliases, setAliases] = useState(vendor.aliases.join('、'))
  const txns = data.txns.filter((t) => t.vendorId === vendor.id).sort((a, b) => b.date.localeCompare(a.date))
  const unpaid = txns.filter((t) => !t.paid)
  const monthTx = txns.filter((t) => monthOf(t.date) === month)
  const dup = data.vendors.some((x) => x.id !== v.id && x.name.trim() === v.name.trim())
  const valid = v.name.trim() && !dup

  return (
    <Sheet
      title={vendor.id ? vendor.name : '新增廠商'}
      onClose={onClose}
      footer={
        <Button
          className="mb-1 w-full"
          disabled={!valid}
          onClick={() =>
            onSave({ ...v, name: v.name.trim(), aliases: aliases.split(/[、,，\s]+/).map((a) => a.trim()).filter(Boolean) })
          }
        >
          {dup ? '已有同名廠商' : '儲存廠商資料'}
        </Button>
      }
    >
      <div className="space-y-4">
        {vendor.id && (
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[13px] text-muted">未付貨款</p>
                <Money value={unpaid.reduce((a, t) => a + t.amount, 0)} className={`text-2xl font-semibold ${unpaid.length ? 'text-warn' : ''}`} />
              </div>
              {unpaid.length > 0 && (
                <Button size="sm" icon={CircleCheck} onClick={() => onPay(unpaid.map((t) => t.id))}>
                  全部付清
                </Button>
              )}
            </div>
            <p className="mt-1 text-xs text-muted">付清只會記錄付款日期，不會再計入一次進貨成本。</p>
            {unpaid.length > 0 && (
              <ul className="mt-3 divide-y divide-line border-t border-line">
                {unpaid.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <button className="min-w-0 flex-1 truncate text-left" onClick={() => onEditTxn(t)}>
                      {mdLabel(t.date)} {t.name}
                    </button>
                    <Money value={t.amount} className="font-semibold" />
                    <Button kind="ghost" size="sm" onClick={() => onPay([t.id])}>
                      付清
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        <Field label="廠商名稱">
          <input className={inputCls} value={v.name} maxLength={40} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="例如：大明蛋行" />
        </Field>
        <Field label="別名" hint="口述時提到這些字，也會自動對應到這家廠商（用頓號分隔）">
          <input className={inputCls} value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="例如：雞蛋、蛋行" />
        </Field>
        <Field group label="常用交易分類">
          <Chips label="常用交易分類" value={v.sub} options={subsOf('purchase').map((s) => ({ value: s.key, label: s.label }))} onChange={(s) => setV({ ...v, sub: s })} />
        </Field>
        <Field group label="結帳方式" hint="月結廠商的進貨預設為未付款，會列入應付貨款">
          <Chips
            label="結帳方式"
            value={v.terms}
            options={[
              { value: 'cash' as const, label: '現結' },
              { value: 'monthly' as const, label: '月結' },
            ]}
            onChange={(t) => setV({ ...v, terms: t })}
          />
        </Field>
        <Field group label="常用付款方式">
          <Chips
            label="常用付款方式"
            value={v.method}
            options={(Object.keys(METHODS) as Method[]).filter((m) => m !== 'delivery').map((m) => ({ value: m, label: METHODS[m] }))}
            onChange={(m) => setV({ ...v, method: m })}
          />
        </Field>

        {vendor.id && (
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-ink-2">
              {monthLabel(month)}進貨紀錄（{monthTx.length} 筆，合計 <Money value={monthTx.reduce((a, t) => a + t.amount, 0)} />）
            </p>
            {monthTx.length ? (
              <Card className="divide-y divide-line">
                {monthTx.map((t) => (
                  <button key={t.id} onClick={() => onEditTxn(t)} className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm active:bg-sunken">
                    <span className="min-w-0 truncate">
                      {mdLabel(t.date)} {t.name}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {!t.paid && <Badge tone="warn">未付</Badge>}
                      <Money value={t.amount} className="font-semibold" />
                    </span>
                  </button>
                ))}
              </Card>
            ) : (
              <p className="text-sm text-muted">這個月沒有進貨</p>
            )}
          </div>
        )}
      </div>
    </Sheet>
  )
}

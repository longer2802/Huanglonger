import { useRef, useState } from 'react'
import { Download, ImagePlus, Package, Store, Plus, ShieldCheck, Trash2, Upload, UserRound, X } from 'lucide-react'
import { AmountInput, Button, Card, Dialog, Field, ListGroup, ListRow, Money, Sheet, inputCls } from '../ui/kit'
import { amortProgress, isMonth, monthLabel, monthOf, parseData, emptyData, type AmortItem, type Data } from '../lib/books'
import { replaceAll, uid, update, useData } from '../lib/store'
import { money } from '../lib/format'
import { toast } from '../ui/toast'
import { APP_NAME, Mark } from '../ui/common'

export function SettingsPage() {
  const data = useData()
  const [name, setName] = useState('')
  const [amort, setAmort] = useState<AmortItem | 'new' | null>(null)
  const [pending, setPending] = useState<Data | null>(null)
  const [wipe, setWipe] = useState(0)
  const file = useRef<HTMLInputElement>(null)
  const now = monthOf()

  const addStaff = () => {
    const n = name.trim()
    if (!n) return
    if (data.staff.includes(n)) { toast.err('名單裡已經有這個人'); return }
    update((d) => ({ ...d, staff: [...d.staff, n] }))
    setName('')
  }
  const backup = () => {
    const blob = new Blob([JSON.stringify({ app: 'egg-grove-books', exportedAt: new Date().toISOString(), data }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `內帳備份-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    toast.ok('已下載備份檔，請存到雲端硬碟或傳給自己')
  }
  const pick = async (f: File | undefined) => {
    if (!f) return
    try {
      const r = parseData(JSON.parse(await f.text()))
      if (!r.ok) { toast.err(r.error); return }
      setPending(r.data)
    } catch { toast.err('讀不到這個檔案，請選擇內帳的備份檔') }
    if (file.current) file.current.value = ''
  }

  return (
    <div className="space-y-6">
      <ProfileGroup />

      <ListGroup title="員工名單（記薪水時可直接點選）">
        {data.staff.map((s) => (
          <ListRow key={s} icon={UserRound} label={s}>
            <button aria-label={`移除 ${s}`} onClick={() => update((d) => ({ ...d, staff: d.staff.filter((x) => x !== s) }))} className="flex h-9 w-9 items-center justify-center rounded-full text-muted active:bg-sunken"><X size={18} /></button>
          </ListRow>
        ))}
        <div className="flex gap-2 p-3">
          <input className={inputCls} aria-label="新增員工姓名" placeholder="輸入姓名" value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} onKeyDown={(e) => e.key === 'Enter' && addStaff()} />
          <Button icon={Plus} onClick={addStaff} disabled={!name.trim()}>加入</Button>
        </div>
      </ListGroup>
      <p className="-mt-4 px-4 text-xs text-muted">移除名單不會刪除已記錄的薪水。</p>

      <ListGroup title="攤提項目（每月自動列入支出）" footer="例如：設備 36 萬分 24 個月攤提，每月自動算 15,000 元支出，不用每月手動輸入。">
        {data.amort.map((a) => {
          const p = amortProgress(a, now)
          return (
            <ListRow key={a.id} icon={Package} label={a.name} hint={`${money(a.total)}・${a.months} 期・${monthLabel(a.start)} 起至 ${monthLabel(p.end)}${p.active ? `・本月第 ${p.period} 期` : p.period > p.months ? '・已攤提完' : '・尚未開始'}`} onClick={() => setAmort(a)} />
          )
        })}
        <ListRow icon={Plus} label="新增攤提項目" onClick={() => setAmort('new')} />
      </ListGroup>

      <ListGroup title="資料與備份" footer="資料只存在這台手機（或電腦）的瀏覽器，不會上傳到任何伺服器。換手機或清除瀏覽器資料前，請先下載備份。">
        <ListRow icon={ShieldCheck} label="資料存放位置" hint="這台裝置的瀏覽器（本機）" />
        <ListRow icon={Download} label="下載備份檔" hint={`${data.entries.length} 筆收支、${data.amort.length} 個攤提、${Object.keys(data.counts).length} 次盤點`} onClick={backup} />
        <ListRow icon={Upload} label="從備份檔還原" hint="會取代這台裝置目前的資料" onClick={() => file.current?.click()} />
        <ListRow icon={Trash2} label="清除全部資料" danger onClick={() => setWipe(1)} />
      </ListGroup>
      <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="選擇備份檔" onChange={(e) => pick(e.target.files?.[0])} />

      {amort && <AmortSheet item={amort === 'new' ? null : amort} onClose={() => setAmort(null)} />}
      {pending && (
        <Dialog title="用備份取代目前資料？" confirmLabel="還原" cancelLabel="取消" onCancel={() => setPending(null)} onConfirm={() => { replaceAll(pending); setPending(null); toast.ok('已從備份還原') }}>
          <p className="text-center text-ink-2">備份內有 {pending.entries.length} 筆收支、{pending.amort.length} 個攤提項目。目前這台裝置的資料會被取代，建議先下載一份目前的備份。</p>
        </Dialog>
      )}
      {wipe === 1 && (
        <Dialog title="清除全部資料？" confirmLabel="下一步" cancelLabel="取消" onCancel={() => setWipe(0)} onConfirm={() => setWipe(2)}>
          <p className="text-center text-ink-2">所有收支、攤提、預備金設定與盤點紀錄都會刪除。</p>
        </Dialog>
      )}
      {wipe === 2 && (
        <Dialog title="再確認一次" confirmLabel="確定清除" cancelLabel="取消" onCancel={() => setWipe(0)} onConfirm={() => { replaceAll(emptyData()); setWipe(0); toast.ok('已清除全部資料') }}>
          <p className="text-center text-neg">清除後無法復原。如果沒有備份檔，資料就找不回來了。</p>
        </Dialog>
      )}
    </div>
  )
}

function AmortSheet({ item, onClose }: { item: AmortItem | null; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '')
  const [total, setTotal] = useState<number | null>(item?.total ?? null)
  const [months, setMonths] = useState<number | null>(item?.months ?? 12)
  const [start, setStart] = useState(item?.start ?? monthOf())
  const [del, setDel] = useState(false)
  const err = !name.trim() ? '請輸入項目名稱' : !total ? '請輸入總金額' : !months || months > 600 ? '期數 1～600' : !isMonth(start) ? '請選擇開始月份' : null
  const per = total && months ? Math.floor(total / months) : 0
  const save = () => {
    if (err) return
    const next: AmortItem = { id: item?.id ?? uid(), name: name.trim(), total: total!, months: months!, start }
    update((d) => ({ ...d, amort: item ? d.amort.map((a) => (a.id === item.id ? next : a)) : [...d.amort, next] }))
    toast.ok(item ? '已更新攤提項目' : '已新增攤提項目')
    onClose()
  }
  return (
    <Sheet
      title={item ? '修改攤提項目' : '新增攤提項目'}
      onClose={onClose}
      footer={<div className="flex gap-2 pb-1">{item && <Button kind="danger" icon={Trash2} onClick={() => setDel(true)}>刪除</Button>}<Button size="lg" className="flex-1" disabled={!!err} onClick={save}>{err ?? '儲存'}</Button></div>}
    >
      <div className="space-y-4">
        <Field label="項目名稱"><input className={inputCls} aria-label="項目名稱" placeholder="例如：冷凍櫃、裝潢、煎台" value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} /></Field>
        <Field label="總金額">
          <div className="rounded-[var(--radius-ctl)] border border-line bg-surface px-3 py-2"><AmountInput big label="總金額" value={total} onChange={setTotal} /></div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="分幾個月">
            <div className="flex h-12 items-center rounded-[var(--radius-ctl)] border border-line bg-surface px-3"><AmountInput label="分幾個月" value={months} onChange={setMonths} suffix="個月" /></div>
          </Field>
          <Field label="從哪個月開始"><input type="month" className={inputCls} aria-label="開始月份" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        </div>
        {per > 0 && (
          <Card className="bg-brand-soft p-4 text-sm text-ink-2">
            每月攤提 <Money value={per} className="font-semibold text-ink" />
            {total! % months! !== 0 && <>，最後一期 <Money value={total! - per * (months! - 1)} className="font-semibold text-ink" /></>}
          </Card>
        )}
      </div>
      {del && (
        <Dialog title="刪除這個攤提項目？" confirmLabel="刪除" cancelLabel="取消" onCancel={() => setDel(false)} onConfirm={() => { update((d) => ({ ...d, amort: d.amort.filter((a) => a.id !== item!.id) })); toast.ok('已刪除'); onClose() }}>
          <p className="text-center text-ink-2">刪除後，所有月份都不再列入這個攤提（包含過去的月份）。</p>
        </Dialog>
      )}
    </Sheet>
  )
}

/** 把圖片縮成 256×256 的 PNG（置中裁切），存在本機不會太大 */
async function shrinkImage(f: File, px = 256): Promise<string> {
  const url = URL.createObjectURL(f)
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url })
    const c = document.createElement('canvas')
    c.width = c.height = px
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    c.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, px, px)
    return c.toDataURL('image/png')
  } finally { URL.revokeObjectURL(url) }
}

function ProfileGroup() {
  const data = useData()
  const p = data.profile
  const [name, setName] = useState(p?.name ?? '')
  const file = useRef<HTMLInputElement>(null)
  const save = (next: { name?: string; logo?: string | null }) => {
    const n = (next.name ?? name).trim().slice(0, 30)
    const logo = next.logo === null ? undefined : next.logo ?? p?.logo
    update((d) => ({ ...d, profile: n || logo ? { name: n, ...(logo ? { logo } : {}) } : undefined }))
  }
  const pickLogo = async (f: File | undefined) => {
    if (!f) return
    try { save({ logo: await shrinkImage(f) }); toast.ok('已更新 Logo') } catch { toast.err('讀不到這張圖片，請換一張 JPG 或 PNG') }
    if (file.current) file.current.value = ''
  }
  return (
    <ListGroup title="店家資料" footer="店名和 Logo 會顯示在每一頁最上方，只存在這台裝置。">
      <div className="flex items-center gap-3 p-3" data-testid="profile">
        <Mark size={56} src={p?.logo} />
        <div className="flex min-w-0 flex-1 flex-wrap gap-2">
          <Button size="sm" kind="secondary" icon={ImagePlus} onClick={() => file.current?.click()}>{p?.logo ? '更換 Logo' : '上傳 Logo'}</Button>
          {p?.logo && <Button size="sm" kind="secondary" onClick={() => { save({ logo: null }); toast.ok('已移除 Logo') }}>移除</Button>}
        </div>
      </div>
      <div className="flex gap-2 p-3">
        <label className="relative flex-1">
          <Store size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input className={`${inputCls} pl-9`} aria-label="店名" placeholder={`店名（沒填就顯示「${APP_NAME}」）`} value={name} maxLength={30}
            onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { save({}); toast.ok('已儲存店名') } }} />
        </label>
        <Button onClick={() => { save({}); toast.ok('已儲存店名') }} disabled={name.trim() === (p?.name ?? '')}>儲存</Button>
      </div>
      <input ref={file} type="file" accept="image/*" className="hidden" aria-label="選擇 Logo 圖片" onChange={(e) => pickLogo(e.target.files?.[0])} />
    </ListGroup>
  )
}

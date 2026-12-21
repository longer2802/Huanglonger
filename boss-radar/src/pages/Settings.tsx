// 設定：清單式設計
import { useRef, useState } from 'react'
import {
  Boxes, Brain, Building, CalendarDays, Download, FileDown, Hash, Info, Lock, Mic, Receipt, Trash2, Upload, Users, Wallet, Zap,
} from 'lucide-react'
import { SUB_MAP } from '../lib/categories'
import { monthLabel, todayStr } from '../lib/date'
import { speechCtor } from '../lib/speech'
import { emptyData, fromCSV, fromJSON, mergeImport, settingsFor, toCSV, toJSON, type AppData, type MonthSettings } from '../lib/store'
import { AmountInput, ListGroup, ListRow, Money } from '../ui/kit'

export function Settings({
  data,
  update,
  replaceAll,
  toast,
}: {
  data: AppData
  update: (fn: (d: AppData) => AppData) => void
  replaceAll: (d: AppData) => void
  toast: (s: string) => void
}) {
  const month = todayStr().slice(0, 7)
  const s = settingsFor(data, month)
  const set = (patch: Partial<MonthSettings>) =>
    update((d) => ({ ...d, sample: false, months: { ...d.months, [month]: { ...settingsFor(d, month), ...patch } } }))
  const fileRef = useRef<HTMLInputElement>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const fixed = s.rent + s.utilities + s.payroll + s.otherFixed

  const download = (name: string, text: string, type: string) => {
    const url = URL.createObjectURL(new Blob([text], { type }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const onFile = async (f: File) => {
    try {
      const text = await f.text()
      if (/\.json$/i.test(f.name) || text.trim().startsWith('{')) {
        replaceAll(fromJSON(text))
        toast('已從 JSON 還原全部資料')
      } else {
        const imp = fromCSV(text)
        update((d) => mergeImport(d, imp))
        toast(`已匯入 ${imp.txns.length} 筆交易`)
      }
    } catch (err) {
      toast(err instanceof Error ? `匯入失敗：${err.message}` : '匯入失敗')
    }
  }

  const money = (label: string, key: keyof MonthSettings, icon: typeof Wallet, hint?: string) => (
    <ListRow icon={icon} label={label} hint={hint}>
      <AmountInput className="w-32" label={label} value={(s[key] as number | null) ?? null} onChange={(v) => set({ [key]: key.startsWith('inv') ? v : v ?? 0 })} placeholder={key.startsWith('inv') ? '未填' : '0'} />
    </ListRow>
  )

  return (
    <div className="space-y-6">
      <ListGroup title="商店">
        <ListRow icon={Building} label="店名">
          <input
            value={data.shopName}
            maxLength={40}
            onChange={(e) => update((d) => ({ ...d, shopName: e.target.value }))}
            placeholder="我的小店"
            aria-label="店名"
            className="w-40 bg-transparent text-right text-ink outline-none placeholder:text-muted"
          />
        </ListRow>
      </ListGroup>

      <ListGroup title={`${monthLabel(month)}固定開銷預算`} footer="用於月底預測與損益兩平估算。若當月已記帳租金、薪資、水電，系統取預算與實際較大者，不會重複扣除。下個月自動沿用。">
        {money('房租', 'rent', Building)}
        {money('水電瓦斯', 'utilities', Zap)}
        {money('人事薪資', 'payroll', Users)}
        {money('其他固定支出', 'otherFixed', Receipt)}
        <ListRow label="固定開銷合計">
          <Money value={fixed} className="text-[17px] font-semibold" />
        </ListRow>
      </ListGroup>

      <ListGroup title="營運參數">
        {money('平均客單價', 'avgTicket', Wallet, '換算還差幾單')}
        <ListRow icon={CalendarDays} label="本月預計營業天數">
          <AmountInput className="w-24" label="本月預計營業天數" suffix="天" value={s.openDays} onChange={(v) => set({ openDays: Math.min(31, v ?? 0) })} />
        </ListRow>
      </ListGroup>

      <ListGroup title="庫存（計算實際營業利潤用）" footer="營業利潤＝營收 −（期初庫存＋本月進貨 − 期末庫存）− 營業費用。兩者都填寫才會計算；未填寫時系統只顯示收支結餘，不宣稱為淨利。">
        {money('期初庫存', 'invStart', Boxes)}
        {money('期末庫存', 'invEnd', Boxes)}
      </ListGroup>

      <ListGroup title="分類記憶" footer="在確認頁修改分類並勾選「記住」時會建立。廠商的常用分類請到「廠商」頁設定。">
        {data.rules.length === 0 ? (
          <ListRow icon={Brain} label="尚無記住的分類" />
        ) : (
          data.rules.map((r) => (
            <ListRow key={r.keyword} icon={Brain} label={`「${r.keyword}」`} hint={`→ ${SUB_MAP[r.sub]?.label}`}>
              <button
                className="flex h-9 w-9 items-center justify-center rounded-lg text-neg active:bg-neg-soft"
                aria-label={`刪除「${r.keyword}」的分類記憶`}
                onClick={() => update((d) => ({ ...d, rules: d.rules.filter((x) => x.keyword !== r.keyword) }))}
              >
                <Trash2 size={18} />
              </button>
            </ListRow>
          ))
        )}
      </ListGroup>

      <ListGroup title="資料與備份" footer="資料只存在這支手機的瀏覽器中，換手機或清除瀏覽器資料前請先匯出 JSON 備份。">
        <ListRow icon={Download} label="匯出完整備份（JSON）" onClick={() => download(`boss-radar-backup-${todayStr()}.json`, toJSON(data), 'application/json')} />
        <ListRow icon={FileDown} label="匯出交易明細（CSV）" hint="可用 Excel 開啟" onClick={() => download(`boss-radar-transactions-${todayStr()}.csv`, toCSV(data), 'text/csv;charset=utf-8')} />
        <ListRow icon={Upload} label="匯入備份" hint="JSON 取代全部資料；CSV 新增交易" onClick={() => fileRef.current?.click()} />
        {confirmClear ? (
          <div className="grid grid-cols-2 gap-2 p-3">
            <button className="h-11 rounded-[var(--radius-ctl)] border border-line font-medium" onClick={() => setConfirmClear(false)}>
              取消
            </button>
            <button className="h-11 rounded-[var(--radius-ctl)] bg-neg font-semibold text-white" onClick={() => replaceAll(emptyData())}>
              確定清除全部
            </button>
          </div>
        ) : (
          <ListRow icon={Trash2} danger label="清除這支手機上的全部資料" onClick={() => setConfirmClear(true)} />
        )}
      </ListGroup>
      <input
        ref={fileRef}
        type="file"
        accept=".json,.csv,application/json,text/csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void onFile(f)
          e.target.value = ''
        }}
      />

      <ListGroup title="關於">
        <ListRow icon={Mic} label="語音辨識" hint={speechCtor() ? '此瀏覽器支援網頁語音辨識（由瀏覽器廠商提供）' : '此瀏覽器不支援，請用鍵盤麥克風或文字輸入'} />
        <ListRow icon={Lock} label="隱私" hint="免登入、不上傳伺服器；營收與廠商資料只存在本機" />
        <ListRow icon={Hash} label="版本" hint="Boss Radar 2.0" />
        <ListRow icon={Info} label="記帳解析" hint="規則式解析，不使用付費 AI API" />
      </ListGroup>
    </div>
  )
}

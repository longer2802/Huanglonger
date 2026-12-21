// 基本設定：損益模型（固定成本、變動成本、營業日、目標）＋ 進階設定（預設收合）＋ 備份
import { useRef, useState, type ReactNode } from 'react'
import {
  Brain, Building, CalendarDays, ChevronDown, Download, FileDown, Hash, Lock, Mic, Percent, Store, Target, Trash2, Upload, Wallet, Wand2,
} from 'lucide-react'
import { businessDays, fixedTotal, marginOf, type Profile } from '../lib/breakeven'
import { SUB_MAP, subsOf } from '../lib/categories'
import { todayStr } from '../lib/date'
import { fmt, pct } from '../lib/format'
import { speechCtor } from '../lib/speech'
import { emptyData, fromCSV, fromJSON, mergeImport, overridesFor, profileFor, toCSV, toJSON, type AppData } from '../lib/store'
import { Button, ListGroup, ListRow, Sheet, Toggle } from '../ui/kit'
import { DaysForm, FixedForm, GoalForm, VariableForm } from '../ui/ModelForms'

type Part = 'fixed' | 'variable' | 'days' | 'goal'
const TITLES: Record<Part, string> = { fixed: '每月固定成本', variable: '變動成本', days: '營業日', goal: '營運目標' }

export function Settings({
  data,
  month,
  update,
  saveProfile,
  replaceAll,
  openWizard,
  toast,
}: {
  data: AppData
  month: string
  update: (fn: (d: AppData) => AppData) => void
  saveProfile: (p: Profile) => void
  replaceAll: (d: AppData) => void
  openWizard: () => void
  toast: (s: string) => void
}) {
  const p = profileFor(data, month)
  const ov = overridesFor(data, month)
  const [edit, setEdit] = useState<{ part: Part; p: Profile } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const mg = marginOf(p)
  const D = businessDays(p, month, ov).length
  const weekCount = p.weekdays.filter(Boolean).length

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

  const setIncluded = (sub: string, on: boolean) => {
    const set = new Set(p.inModelSubs)
    if (on) set.add(sub)
    else set.delete(sub)
    saveProfile({ ...p, inModelSubs: [...set] })
  }

  const editValid = edit ? (edit.part !== 'variable' || marginOf(edit.p).ok) && (edit.part !== 'days' || businessDays(edit.p, month, ov).length > 0) : false

  return (
    <div className="space-y-6">
      <ListGroup title="商店">
        <ListRow icon={Store} label="店名">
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

      <ListGroup title="損益模型（本月起生效）" footer="修改只影響本月與之後的月份，過去月份保留當時的設定。">
        <ListRow icon={Building} label="每月固定成本" hint={`$${fmt(fixedTotal(p))}`} onClick={() => setEdit({ part: 'fixed', p })} />
        <ListRow
          icon={Percent}
          label="變動成本"
          hint={
            !mg.ok
              ? mg.reason
              : p.mode === 'unit'
                ? `每份售價 $${fmt(p.price)}、成本 $${fmt(p.unitCost)}・毛利率 ${pct(mg.m, 1)}`
                : `變動成本率 ${p.costRate}%・毛利率 ${pct(mg.m, 1)}`
          }
          onClick={() => setEdit({ part: 'variable', p })}
        />
        <ListRow icon={CalendarDays} label="營業日" hint={`每週 ${weekCount} 天・本月 ${D} 天${p.holidaysOpen ? '' : '・國定假日公休'}`} onClick={() => setEdit({ part: 'days', p })} />
        <ListRow
          icon={Target}
          label="營運目標"
          hint={p.goal === 'profit' ? `每月淨賺 $${fmt(p.targetProfit)}` : '損益兩平'}
          onClick={() => setEdit({ part: 'goal', p })}
        />
        <ListRow icon={Wand2} label="重新跑一次設定精靈" onClick={openWizard} />
      </ListGroup>

      <Collapse title="進階設定" hint="成本模型範圍、分類記憶、廠商記憶">
        <ListGroup
          title="已包含在每月固定成本的支出"
          footer="勾選的支出記帳時不再另外扣（避免重複計算）。沒勾選的視為額外費用，會提高本月兩平目標。個別交易可在明細中單獨調整。"
        >
          {subsOf('expense').map((s) => (
            <ListRow key={s.key} label={s.label}>
              <Toggle label={`${s.label}已含在固定成本`} on={p.inModelSubs.includes(s.key)} onChange={(v) => setIncluded(s.key, v)} />
            </ListRow>
          ))}
          <ListRow label="損耗（報廢、過期、做壞）已含在變動成本" hint="關閉時，損耗會當成額外費用">
            <Toggle label="損耗已含在變動成本" on={p.lossInModel} onChange={(v) => saveProfile({ ...p, lossInModel: v })} />
          </ListRow>
        </ListGroup>

        <ListGroup title="分類記憶" footer="在確認頁修改分類並勾選「記住」時建立。">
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

        <ListGroup title="廠商記憶" footer="語音記帳提到這些名稱或別名時會自動歸類。歷史紀錄完整保留。">
          {data.vendors.length === 0 ? (
            <ListRow icon={Wallet} label="尚無廠商" />
          ) : (
            data.vendors.map((v) => (
              <ListRow key={v.id} icon={Wallet} label={v.name} hint={[SUB_MAP[v.sub]?.label, v.aliases.length ? `別名：${v.aliases.join('、')}` : ''].filter(Boolean).join('・')} />
            ))
          )}
        </ListGroup>
      </Collapse>

      <ListGroup title="資料與備份" footer="資料只存在這支手機的瀏覽器中，換手機或清除瀏覽器資料前請先匯出 JSON 備份。">
        <ListRow icon={Download} label="匯出完整備份（JSON）" onClick={() => download(`boss-radar-backup-${todayStr()}.json`, toJSON(data), 'application/json')} />
        <ListRow
          icon={FileDown}
          label="匯出每日紀錄（CSV）"
          hint="可用 Excel 開啟"
          onClick={() => download(`boss-radar-transactions-${todayStr()}.csv`, toCSV(data), 'text/csv;charset=utf-8')}
        />
        <ListRow icon={Upload} label="匯入備份" hint="JSON 取代全部資料；CSV 新增紀錄" onClick={() => fileRef.current?.click()} />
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
        <ListRow icon={Mic} label="語音記帳" hint={speechCtor() ? '此瀏覽器支援網頁語音辨識（由瀏覽器廠商提供）' : '此瀏覽器不支援，請用鍵盤麥克風或文字輸入'} />
        <ListRow icon={Lock} label="隱私" hint="免登入、不上傳伺服器；資料只存在本機" />
        <ListRow icon={Hash} label="版本" hint="Boss Radar 3.0・損益兩平與每日動態目標" />
      </ListGroup>

      {edit && (
        <Sheet
          title={TITLES[edit.part]}
          onClose={() => setEdit(null)}
          footer={
            <div className="pb-1">
              <Button
                className="w-full"
                disabled={!editValid}
                onClick={() => {
                  saveProfile(edit.p)
                  setEdit(null)
                  toast('已更新，目標已重新計算')
                }}
              >
                儲存
              </Button>
            </div>
          }
        >
          {edit.part === 'fixed' && <FixedForm p={edit.p} onChange={(x) => setEdit({ ...edit, p: x })} />}
          {edit.part === 'variable' && <VariableForm p={edit.p} onChange={(x) => setEdit({ ...edit, p: x })} />}
          {edit.part === 'days' && <DaysForm p={edit.p} onChange={(x) => setEdit({ ...edit, p: x })} month={month} overrides={ov} />}
          {edit.part === 'goal' && <GoalForm p={edit.p} onChange={(x) => setEdit({ ...edit, p: x })} />}
        </Sheet>
      )}
    </div>
  )
}

function Collapse({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between rounded-[var(--radius-card)] border border-line bg-surface px-4 py-2.5 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block text-[15px]">{title}</span>
          <span className="block text-xs text-muted">{hint}</span>
        </span>
        <ChevronDown size={18} className="text-muted transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="mt-4 space-y-6">{children}</div>
    </details>
  )
}

// 損益模型表單：固定成本、變動成本、營業日、營運目標（設定精靈與基本設定共用）
import { TriangleAlert } from 'lucide-react'
import {
  FIXED_ITEMS, businessDays, fixedTotal, marginOf, type DayOverrides, type Profile,
} from '../lib/breakeven'
import { HOLIDAY_YEARS } from '../lib/holidays'
import { fmt, pct } from '../lib/format'
import { AmountInput, Chips, DecimalInput, ListGroup, ListRow, Money, Toggle } from './kit'

type Props = { p: Profile; onChange: (p: Profile) => void }

export function FixedForm({ p, onChange }: Props) {
  return (
    <ListGroup footer="每個月不論賣多少都要付的錢。沒有的項目留 0 即可。">
      {FIXED_ITEMS.map(({ key, label, hint }) => (
        <ListRow key={key} label={label} hint={hint}>
          <AmountInput
            className="w-32"
            label={label}
            value={p.fixed[key] || null}
            onChange={(v) => onChange({ ...p, fixed: { ...p.fixed, [key]: v ?? 0 } })}
          />
        </ListRow>
      ))}
      <ListRow label="每月固定成本合計">
        <Money value={fixedTotal(p)} className="text-[17px] font-bold" />
      </ListRow>
    </ListGroup>
  )
}

export function VariableForm({ p, onChange }: Props) {
  const mg = marginOf(p)
  return (
    <div className="space-y-4">
      <div>
        <Chips
          label="變動成本計算方式"
          value={p.mode}
          onChange={(mode) => onChange({ ...p, mode })}
          options={[
            { value: 'unit', label: 'A. 每份售價與成本' },
            { value: 'rate', label: 'B. 變動成本率' },
          ]}
        />
        <p className="mt-2 text-xs leading-relaxed text-muted">
          變動成本＝食材、包裝耗材、隨銷售變動的手續費及其他直接成本。兩種方式擇一計算，不會重複扣除。
          {p.mode === 'rate' && ' 商品種類多、每份成本難估時，用 B 比較方便。'}
        </p>
      </div>
      <ListGroup>
        <ListRow label={p.mode === 'unit' ? '平均每份售價' : '平均客單價（選填）'} hint={p.mode === 'rate' ? '填了才能換算「要賣幾份」' : undefined}>
          <AmountInput className="w-28" label="平均每份售價" value={p.price || null} onChange={(v) => onChange({ ...p, price: v ?? 0 })} />
        </ListRow>
        {p.mode === 'unit' ? (
          <ListRow label="平均每份變動成本">
            <AmountInput className="w-28" label="平均每份變動成本" value={p.unitCost || null} onChange={(v) => onChange({ ...p, unitCost: v ?? 0 })} />
          </ListRow>
        ) : (
          <ListRow label="平均變動成本率" hint="例如食材包材約占營收 38%">
            <DecimalInput className="w-24" label="平均變動成本率" suffix="%" value={p.costRate} onChange={(v) => onChange({ ...p, costRate: v })} />
          </ListRow>
        )}
        <ListRow label="貢獻毛利率" hint={mg.ok && mg.perUnit !== null ? `每賣一份約可貢獻 $${fmt(mg.perUnit)} 支付固定成本` : undefined}>
          <span className={`num text-[17px] font-bold ${mg.ok ? 'text-ink' : 'text-neg'}`}>{mg.ok ? pct(mg.m, 1) : '—'}</span>
        </ListRow>
      </ListGroup>
      {!mg.ok && <ErrorNote text={mg.reason} />}
    </div>
  )
}

const WEEK = ['日', '一', '二', '三', '四', '五', '六']

export function DaysForm({ p, onChange, month, overrides }: Props & { month: string; overrides?: DayOverrides }) {
  const days = businessDays(p, month, overrides).length
  return (
    <div className="space-y-4">
      <div role="group" aria-label="每週營業日">
        <p className="mb-2 px-1 text-[13px] font-medium text-ink-2">每週營業日（點選切換）</p>
        <div className="grid grid-cols-7 gap-1.5">
          {WEEK.map((w, i) => (
            <button
              key={w}
              aria-pressed={p.weekdays[i]}
              aria-label={`星期${w}${p.weekdays[i] ? '營業' : '公休'}`}
              onClick={() => onChange({ ...p, weekdays: p.weekdays.map((x, j) => (j === i ? !x : x)) })}
              className={`flex h-14 flex-col items-center justify-center rounded-[var(--radius-ctl)] border text-[15px] font-semibold ${
                p.weekdays[i] ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-muted'
              }`}
            >
              {w}
              <span className="text-[10px] font-normal">{p.weekdays[i] ? '營業' : '公休'}</span>
            </button>
          ))}
        </div>
      </div>
      <ListGroup footer={`內建 ${HOLIDAY_YEARS} 國定假日（不含補假）。臨時公休或加開營業，請到「每日紀錄」點選日期調整。`}>
        <ListRow label="國定假日照常營業">
          <Toggle label="國定假日照常營業" on={p.holidaysOpen} onChange={(v) => onChange({ ...p, holidaysOpen: v })} />
        </ListRow>
        <ListRow label="本月預計營業天數" hint="依上方設定與本月臨時調整自動計算">
          <span className="num text-[17px] font-bold">{days} 天</span>
        </ListRow>
      </ListGroup>
    </div>
  )
}

export function GoalForm({ p, onChange }: Props) {
  return (
    <div className="space-y-4">
      <Chips
        label="營運目標"
        value={p.goal}
        onChange={(goal) => onChange({ ...p, goal })}
        options={[
          { value: 'breakeven', label: '損益兩平（不賺不賠）' },
          { value: 'profit', label: '自訂每月盈利' },
        ]}
      />
      {p.goal === 'profit' && (
        <ListGroup footer="每日目標會把這筆利潤一起算進去。">
          <ListRow label="每月希望淨賺">
            <AmountInput className="w-32" label="每月希望淨賺" value={p.targetProfit || null} onChange={(v) => onChange({ ...p, targetProfit: v ?? 0 })} />
          </ListRow>
        </ListGroup>
      )}
    </div>
  )
}

export function ErrorNote({ text }: { text: string }) {
  return (
    <p role="alert" className="flex gap-2 rounded-[var(--radius-ctl)] bg-neg-soft px-3 py-2.5 text-sm text-neg">
      <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
      {text}
    </p>
  )
}

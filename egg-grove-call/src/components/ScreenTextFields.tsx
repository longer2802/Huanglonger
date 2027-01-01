import { useState } from 'react'
import { Shuffle } from 'lucide-react'
import { THEME_IDS, THEMES, lines, type ThemeChoice } from '../lib/screenText'

/** 一行一則的文字清單（叫號標題、輪播訊息） */
export function LinesField({ label, hint, value, onChange, max = 10, len = 40, testId }: { label: string; hint?: string; value: string[]; onChange: (v: string[]) => void; max?: number; len?: number; testId?: string }) {
  const [text, setText] = useState(value.join('\n'))
  return (
    <label className="block"><span className="label">{label}</span>
      <textarea className="field mt-1 !h-auto min-h-[88px] py-2 leading-relaxed" rows={3} value={text} data-testid={testId} aria-label={label}
        onChange={(e) => { setText(e.target.value); onChange(lines(e.target.value, max, len)) }} />
      {hint && <span className="mt-1 block text-xs text-ink/60">{hint}</span>}
    </label>
  )
}

/** 配色：色票＋每次叫號隨機換色 */
export function ThemePicker({ value, onChange }: { value: ThemeChoice; onChange: (v: ThemeChoice) => void }) {
  return (
    <div>
      <span className="label">配色</span>
      <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label="配色">
        {THEME_IDS.map((id) => {
          const v = THEMES[id].vars
          return (
            <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)}
              className={`flex items-center gap-2 rounded-xl border-2 px-2.5 py-1.5 text-sm font-bold ${value === id ? 'border-forest' : 'border-line'}`}>
              <span className="grid h-6 w-6 place-items-center rounded-md text-[11px] font-black" style={{ background: v['--color-cream'], color: v['--color-forest'], boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.12)' }}>08</span>{THEMES[id].name}
            </button>
          )
        })}
        <button type="button" role="radio" aria-checked={value === 'random'} onClick={() => onChange('random')}
          className={`flex items-center gap-2 rounded-xl border-2 px-2.5 py-1.5 text-sm font-bold ${value === 'random' ? 'border-forest' : 'border-line'}`}>
          <Shuffle size={18} aria-hidden />每次叫號隨機換色
        </button>
      </div>
    </div>
  )
}

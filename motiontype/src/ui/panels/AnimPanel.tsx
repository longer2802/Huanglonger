import { useState } from 'react'
import { ANIMS, ENTER_TYPES, EXIT_TYPES, IDLE_TYPES } from '../../engine/anim'
import { EASING_LABELS } from '../../engine/math'
import type { AnimSpec, AnimStep, AnimType, CounterSpec, Easing, Layer } from '../../engine/types'
import { useEditor } from '../../store/editor'
import { findNumberToken } from '../../templates'
import { ColorInput, Field, Section, Segmented, Slider, Toggle } from '../kit'

function useTarget(): Layer | null {
  return useEditor((s) => {
    const p = s.project
    if (!p) return null
    return p.layers.find((l) => l.id === s.selected) ?? p.layers.find((l) => l.kind === 'text' && l.role === 'main') ?? p.layers[0] ?? null
  })
}

export function AnimPanel() {
  const layer = useTarget()
  const project = useEditor((s) => s.project)
  const { updateLayer, update } = useEditor()
  const [advanced, setAdvanced] = useState(false)
  if (!layer || !project) return <p className="p-4 text-sub">沒有可設定的圖層</p>
  const a = layer.anim
  const setAnim = (patch: Partial<AnimSpec>, key: string) => updateLayer(layer.id, { anim: { ...a, ...patch } }, key)
  const setStep = (phase: 'enter' | 'idle' | 'exit', patch: Partial<AnimStep>, key = phase) => setAnim({ [phase]: { ...a[phase], ...patch } }, key + Object.keys(patch).join())
  const intensity = a.enter.intensity ?? 1
  return (
    <div className="px-4 pb-6">
      <div className="flex items-center justify-between pt-3">
        <div className="text-[13px] text-sub">
          設定對象：<b className="text-ink">{layer.name}</b>
        </div>
        <Segmented
          label="模式"
          value={advanced ? 'adv' : 'simple'}
          onChange={(v) => setAdvanced(v === 'adv')}
          options={[
            { value: 'simple', label: '簡易' },
            { value: 'adv', label: '進階' },
          ]}
        />
      </div>

      <div className="mt-3 space-y-1">
        <Slider label="速度" value={a.speed ?? 1} min={0.3} max={3} step={0.05} onChange={(v) => setAnim({ speed: v }, 'speed')} format={(v) => `${v.toFixed(2)}×`} />
        <Slider
          label="強度"
          value={intensity}
          min={0}
          max={2}
          step={0.05}
          onChange={(v) => setAnim({ enter: { ...a.enter, intensity: v }, idle: { ...a.idle, intensity: v } }, 'intensity')}
          format={(v) => `${Math.round(v * 100)}%`}
        />
        <Slider label="作品秒數" value={project.duration / 1000} min={1} max={30} step={0.5} onChange={(v) => update((p) => ({ ...p, duration: v * 1000 }), 'duration')} unit="s" />
      </div>

      <Section title="進場動畫">
        <AnimGrid types={ENTER_TYPES} value={a.enter.type} onChange={(t) => setStep('enter', { type: t, stagger: ANIMS[t].perChar ? (a.enter.stagger || 60) : 0, ease: ANIMS[t].ease })} />
        {advanced && <StepEditor step={a.enter} onChange={(p) => setStep('enter', p)} stagger />}
      </Section>
      <Section title="停留動畫（循環）" defaultOpen={advanced}>
        <AnimGrid types={IDLE_TYPES} value={a.idle.type} onChange={(t) => setStep('idle', { type: t, duration: a.idle.duration || 1200 })} />
        {advanced && <StepEditor step={a.idle} onChange={(p) => setStep('idle', p)} loops label="週期" />}
      </Section>
      <Section title="退場動畫" defaultOpen={advanced}>
        <AnimGrid types={EXIT_TYPES} value={a.exit.type} onChange={(t) => setStep('exit', { type: t, duration: a.exit.duration || 400 })} />
        {advanced && <StepEditor step={a.exit} onChange={(p) => setStep('exit', p)} stagger />}
      </Section>

      {advanced && (
        <Section title="出現時間">
          <Slider label="開始" value={layer.start / 1000} min={0} max={project.duration / 1000} step={0.1} onChange={(v) => updateLayer(layer.id, { start: v * 1000 }, 'start')} unit="s" />
          <Slider label="結束" value={(layer.end || project.duration) / 1000} min={0.1} max={project.duration / 1000} step={0.1} onChange={(v) => updateLayer(layer.id, { end: v * 1000 >= project.duration ? 0 : v * 1000 }, 'end')} unit="s" />
        </Section>
      )}

      {layer.kind === 'text' && (
        <Section title="殘影" defaultOpen={!!a.trail}>
          <Toggle label="開啟殘影" checked={!!a.trail} onChange={(v) => setAnim({ trail: v ? { count: 4, gap: 60, opacity: 0.55, dx: 0, dy: 10 } : undefined }, 'trail')} />
          {a.trail && (
            <>
              <Slider label="層數" value={a.trail.count} min={1} max={8} onChange={(v) => setAnim({ trail: { ...a.trail!, count: v } }, 'tr-c')} />
              <Slider label="間隔" value={a.trail.gap} min={20} max={200} onChange={(v) => setAnim({ trail: { ...a.trail!, gap: v } }, 'tr-g')} unit="ms" />
              <Slider label="水平位移" value={a.trail.dx ?? 0} min={-60} max={60} onChange={(v) => setAnim({ trail: { ...a.trail!, dx: v } }, 'tr-x')} />
              <Slider label="垂直位移" value={a.trail.dy ?? 0} min={-60} max={60} onChange={(v) => setAnim({ trail: { ...a.trail!, dy: v } }, 'tr-y')} />
              <Toggle label="殘影用單一顏色" checked={!!a.trail.color} onChange={(v) => setAnim({ trail: { ...a.trail!, color: v ? '#D4F56A' : undefined } }, 'tr-col')} />
              {a.trail.color && <ColorInput label="殘影顏色" value={a.trail.color} onChange={(c) => setAnim({ trail: { ...a.trail!, color: c } }, 'tr-cc')} />}
            </>
          )}
        </Section>
      )}

      {layer.kind === 'text' && layer.role === 'main' && !layer.counter && <EmphasisEditor layer={layer} />}
      {layer.kind === 'text' && <CounterEditor layerId={layer.id} counter={layer.counter} />}
    </div>
  )
}

function AnimGrid({ types, value, onChange }: { types: AnimType[]; value: AnimType; onChange: (t: AnimType) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
      {types.map((t) => (
        <button key={t} type="button" aria-pressed={value === t} onClick={() => onChange(t)} className={`min-h-10 rounded-lg border px-1 text-[13px] ${value === t ? 'border-brand bg-brand/10 font-semibold text-brand' : 'border-line bg-white'}`}>
          {ANIMS[t].label}
        </button>
      ))}
    </div>
  )
}

function StepEditor({ step, onChange, stagger, loops, label = '長度' }: { step: AnimStep; onChange: (p: Partial<AnimStep>) => void; stagger?: boolean; loops?: boolean; label?: string }) {
  return (
    <div className="mt-2 space-y-1 rounded-xl bg-black/[0.03] p-2">
      <Slider label={label} value={step.duration} min={50} max={6000} step={10} onChange={(v) => onChange({ duration: v })} unit="ms" />
      <Slider label="延遲" value={step.delay ?? 0} min={0} max={4000} step={10} onChange={(v) => onChange({ delay: v })} unit="ms" />
      {stagger && <Slider label="逐字間隔" value={step.stagger ?? 0} min={0} max={300} step={5} onChange={(v) => onChange({ stagger: v })} unit="ms" />}
      {loops && <Slider label="循環次數" value={step.loops ?? 0} min={0} max={10} onChange={(v) => onChange({ loops: v })} format={(v) => (v === 0 ? '無限' : `${v} 次`)} />}
      <Field label="速度曲線">
        <select aria-label="速度曲線" value={step.ease ?? 'easeOut'} onChange={(e) => onChange({ ease: e.target.value as Easing })} className="min-h-11 w-full rounded-xl border border-line bg-white px-3">
          {(Object.keys(EASING_LABELS) as Easing[]).map((k) => (
            <option key={k} value={k}>
              {EASING_LABELS[k]}
            </option>
          ))}
        </select>
      </Field>
    </div>
  )
}

function EmphasisEditor({ layer }: { layer: Extract<Layer, { kind: 'text' }> }) {
  const { updateLayer } = useEditor()
  const e = layer.emphasis?.[0]
  const set = (patch: Partial<NonNullable<typeof e>> | null) =>
    updateLayer(layer.id, { emphasis: patch === null ? [] : [{ match: '', color: '#FF2D2D', scale: 1.35, anim: 'slam', delay: 500, ...e, ...patch }] }, 'emph')
  return (
    <Section title="關鍵字強調" defaultOpen={!!e}>
      <p className="text-xs text-sub">指定的字會獨立放大、換色，並有自己的進場動畫（例如「100個App」自己重砸）。</p>
      <div className="flex gap-2">
        <input aria-label="關鍵字" value={e?.match ?? ''} placeholder="輸入要強調的字" onChange={(ev) => set({ match: ev.target.value })} className="min-h-11 min-w-0 flex-1 rounded-xl border border-line px-3" />
        <button
          type="button"
          className="min-h-11 rounded-xl border border-line px-3 text-[13px]"
          onClick={() => {
            const tok = findNumberToken(layer.text)
            if (tok) set({ match: tok })
          }}
        >
          自動找數字
        </button>
      </div>
      {e && (
        <>
          <ColorInput label="強調顏色" value={e.color ?? '#FF2D2D'} onChange={(c) => set({ color: c, fill: undefined })} />
          <Slider label="放大" value={e.scale ?? 1} min={1} max={2.2} step={0.05} onChange={(v) => set({ scale: v })} format={(v) => `${v.toFixed(2)}×`} />
          <Field label="強調動畫">
            <select aria-label="強調動畫" value={e.anim ?? 'none'} onChange={(ev) => set({ anim: ev.target.value as AnimType })} className="min-h-11 w-full rounded-xl border border-line bg-white px-3">
              {(['none', 'slam', 'stamp', 'burst', 'zoom', 'bounce', 'popChars', 'spin', 'jelly'] as AnimType[]).map((t) => (
                <option key={t} value={t}>
                  {ANIMS[t].label}
                </option>
              ))}
            </select>
          </Field>
          <Slider label="強調延遲" value={e.delay ?? 400} min={0} max={3000} step={50} onChange={(v) => set({ delay: v })} unit="ms" />
          <button type="button" className="min-h-10 text-[13px] text-danger" onClick={() => set(null)}>
            移除關鍵字強調
          </button>
        </>
      )}
    </Section>
  )
}

const DEFAULT_COUNTER: CounterSpec = { from: 0, to: 100, decimals: 0, thousands: true, prefix: '', suffix: '', duration: 2000, ease: 'expoOut' }

function CounterEditor({ layerId, counter }: { layerId: string; counter?: CounterSpec }) {
  const { updateLayer } = useEditor()
  const set = (patch: Partial<CounterSpec> | null) => updateLayer(layerId, { counter: patch === null ? undefined : { ...DEFAULT_COUNTER, ...counter, ...patch } }, 'counter')
  return (
    <Section title="動態數字" defaultOpen={!!counter}>
      <Toggle label="把這個圖層變成動態數字" checked={!!counter} onChange={(v) => set(v ? {} : null)} />
      {counter && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field label="起始數字">
              <input type="number" inputMode="decimal" value={counter.from} onChange={(e) => set({ from: Number(e.target.value) || 0 })} className="min-h-11 w-full rounded-xl border border-line px-3" />
            </Field>
            <Field label="結束數字">
              <input type="number" inputMode="decimal" value={counter.to} onChange={(e) => set({ to: Number(e.target.value) || 0 })} className="min-h-11 w-full rounded-xl border border-line px-3" />
            </Field>
            <Field label="前綴（如 $、NT$）">
              <input value={counter.prefix} onChange={(e) => set({ prefix: e.target.value.slice(0, 6) })} className="min-h-11 w-full rounded-xl border border-line px-3" />
            </Field>
            <Field label="後綴（如 %、萬、人）">
              <input value={counter.suffix} onChange={(e) => set({ suffix: e.target.value.slice(0, 6) })} className="min-h-11 w-full rounded-xl border border-line px-3" />
            </Field>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              ['百分比', { suffix: '%', prefix: '' }],
              ['新台幣', { prefix: 'NT$', suffix: '' }],
              ['美元', { prefix: '$', suffix: '' }],
              ['萬', { suffix: '萬', prefix: '' }],
            ].map(([l, p]) => (
              <button key={l as string} type="button" className="min-h-9 rounded-full border border-line px-3 text-[13px]" onClick={() => set(p as Partial<CounterSpec>)}>
                {l as string}
              </button>
            ))}
          </div>
          <Slider label="小數位數" value={counter.decimals} min={0} max={3} onChange={(v) => set({ decimals: v })} />
          <Toggle label="千分位逗號" checked={counter.thousands} onChange={(v) => set({ thousands: v })} />
          <Slider label="跑完時間" value={counter.duration} min={200} max={10000} step={100} onChange={(v) => set({ duration: v })} unit="ms" />
          <Field label="速度曲線">
            <select aria-label="數字速度曲線" value={counter.ease} onChange={(e) => set({ ease: e.target.value as Easing })} className="min-h-11 w-full rounded-xl border border-line bg-white px-3">
              {(Object.keys(EASING_LABELS) as Easing[]).map((k) => (
                <option key={k} value={k}>
                  {EASING_LABELS[k]}
                </option>
              ))}
            </select>
          </Field>
          <Toggle label="顯示進度條" checked={!!counter.bar} onChange={(v) => set({ bar: v ? { color: '#D4F56A', track: 'rgba(255,255,255,0.15)', height: 16 } : undefined })} />
          {counter.bar && <ColorInput label="進度條顏色" value={counter.bar.color} onChange={(c) => set({ bar: { ...counter.bar!, color: c } })} />}
          <p className="text-xs text-sub">播放方式（只跑一次、循環、停在最後）請在「背景」→「播放」設定。</p>
        </>
      )}
    </Section>
  )
}

/**
 * 步驟 3｜參數設定。基本：營業時間、各站作業時間、各時段單量。
 * 進階：內用／外帶／外送比例與經過的站、時間變動、進單方式、結束方式。
 */
import { AlertTriangle, ChevronLeft, Clock, Dices, Play, SlidersHorizontal, Trash2, Workflow } from "lucide-react";
import { useState } from "react";
import { validateConfig } from "../engine/validate";
import { CHANNELS, CHANNEL_LABELS, type DemandSlot, type ProjectConfig, type Station } from "../engine/types";
import { clockToSec } from "../lib/time";
import { NumField, Section, Segmented, TextField, stationColor } from "./ui";

interface Props {
  config: ProjectConfig;
  onChange: (c: ProjectConfig) => void;
  onPrev: () => void;
  onRun: () => void;
  onGoStep: (s: 1 | 2) => void;
}

const hhmm = (sec: number) => `${String(Math.floor(sec / 3600) % 24).padStart(2, "0")}:${String(Math.floor((sec % 3600) / 60)).padStart(2, "0")}`;

function buildSlots(c: ProjectConfig, minutes: 30 | 60): DemandSlot[] {
  const open = clockToSec(c.openTime);
  const close = clockToSec(c.closeTime);
  if (!(close > open)) return c.demand;
  const old = new Map(c.demand.map((d) => [d.start, d]));
  const out: DemandSlot[] = [];
  for (let s = open; s < close; s += minutes * 60) {
    const e = Math.min(close, s + minutes * 60);
    const prev = old.get(hhmm(s));
    out.push({ start: hhmm(s), end: hhmm(e), orders: prev && prev.end === hhmm(e) ? prev.orders : 0 });
  }
  return out;
}

export default function ParamsPage({ config: c, onChange, onPrev, onRun, onGoStep }: Props) {
  const [tab, setTab] = useState<"basic" | "advanced">("basic");
  const set = (patch: Partial<ProjectConfig>) => onChange({ ...c, ...patch });
  const setStation = (j: number, patch: Partial<Station>) => set({ stations: c.stations.map((s, k) => (k === j ? { ...s, ...patch } : s)) });
  const setStd = (j: number, stdSec: number) => {
    const s = c.stations[j];
    if (!Number.isFinite(stdSec)) return setStation(j, { stdSec });
    setStation(j, { stdSec, minSec: Math.min(s.minSec, stdSec), maxSec: Math.max(s.maxSec, stdSec) });
  };
  const setSlot = (i: number, patch: Partial<DemandSlot>) => set({ demand: c.demand.map((d, k) => (k === i ? { ...d, ...patch } : d)) });
  const v = validateConfig(c);
  const total = c.demand.reduce((n, d) => n + (d.orders || 0), 0) + (c.arrivalMode === "burst" ? c.burst.count || 0 : 0);
  const mix = CHANNELS.reduce((n, ch) => n + (c.channelMix[ch] || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={tab} onChange={setTab} options={[{ value: "basic", label: "基本設定" }, { value: "advanced", label: "進階設定" }]} />
        <span className="text-xs text-slate-500">{tab === "basic" ? "營業時間、每站做一張單要多久、每個時段有多少單。" : "內用、外帶、外送比例與流程，以及模擬方式。"}</span>
      </div>

      {tab === "basic" ? (
        <>
          <Section title="營業資料" icon={<Clock className="h-5 w-5" />}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="col-span-2">
                <TextField label="店名／方案名稱" value={c.name} onChange={(name) => set({ name })} />
              </div>
              <TextField label="營業開始" type="time" value={c.openTime} onChange={(openTime) => set({ openTime })} />
              <TextField label="營業結束" type="time" value={c.closeTime} onChange={(closeTime) => set({ closeTime })} />
              <NumField label="目標出餐時間" value={c.targetSec / 60} min={1} step={0.5} suffix="分鐘" hint="從接單到交到客人手上" onChange={(m) => set({ targetSec: Math.round(m * 60) })} />
            </div>
          </Section>

          <Section title="各站作業時間（做一張單）" icon={<Workflow className="h-5 w-5" />}>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {c.stations.map((s, j) => (
                <div key={s.id} className="flex items-end gap-2 rounded-xl border border-cream-200 bg-cream-50 p-2.5">
                  <span className="mb-2.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: stationColor(j) }}>
                    {j + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <NumField label={s.name} value={s.stdSec} min={1} suffix="秒" onChange={(x) => setStd(j, x)} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">走路時間不用算進來，模擬會依工作區的實際距離自動計算。</p>
          </Section>

          <Section title={`各時段單量（合計 ${total} 單）`} icon={<Clock className="h-5 w-5" />}>
            <div className="mb-3 flex flex-wrap items-end gap-2">
              <Segmented label="時段長度" value={c.slotMinutes} onChange={(slotMinutes) => set({ slotMinutes, demand: buildSlots(c, slotMinutes) })} options={[{ value: 60, label: "每 60 分鐘" }, { value: 30, label: "每 30 分鐘" }]} />
              <button className="btn-ghost" onClick={() => set({ demand: buildSlots(c, c.slotMinutes) })}>
                依營業時間重新產生時段
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {c.demand.map((d, i) => (
                <div key={i} className="rounded-xl border border-cream-200 bg-cream-50 p-2">
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-600">
                    <span className="num">
                      {d.start}～{d.end}
                    </span>
                    <button className="text-slate-400 hover:text-red-600" aria-label={`刪除 ${d.start} 時段`} onClick={() => set({ demand: c.demand.filter((_, k) => k !== i) })}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <input type="number" inputMode="numeric" min={0} className="field num" aria-label={`${d.start} 到 ${d.end} 的單量`} value={Number.isFinite(d.orders) ? d.orders : ""} onChange={(e) => setSlot(i, { orders: e.target.value === "" ? NaN : Number(e.target.value) })} />
                </div>
              ))}
            </div>
          </Section>
        </>
      ) : (
        <>
          <Section title={`內用、外帶、外送比例（合計 ${mix}%）`} icon={<SlidersHorizontal className="h-5 w-5" />}>
            <div className="grid max-w-lg grid-cols-3 gap-3">
              {CHANNELS.map((ch) => (
                <NumField key={ch} label={CHANNEL_LABELS[ch]} value={c.channelMix[ch]} min={0} suffix="%" onChange={(x) => set({ channelMix: { ...c.channelMix, [ch]: x } })} />
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">每張單依這個比例隨機決定是哪一種（同一個亂數種子結果固定）。內用做好後會送到桌位；外帶在櫃檯交付；外送交給外送員。</p>
            <h3 className="mb-2 mt-4 text-sm font-bold text-forest-800">各通路經過哪些站</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[360px] text-sm">
                <thead className="text-left text-xs text-slate-500">
                  <tr>
                    <th className="py-1">工作站</th>
                    {CHANNELS.map((ch) => (
                      <th key={ch} className="text-center">
                        {CHANNEL_LABELS[ch]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {c.stations.map((s, j) => (
                    <tr key={s.id} className="border-t border-cream-200">
                      <td className="py-1.5 font-semibold">
                        {j + 1}. {s.name}
                      </td>
                      {CHANNELS.map((ch) => (
                        <td key={ch} className="text-center">
                          <input type="checkbox" className="h-5 w-5 accent-forest-600" aria-label={`${CHANNEL_LABELS[ch]}經過${s.name}`} checked={s.channels[ch]} onChange={(e) => setStation(j, { channels: { ...s.channels, [ch]: e.target.checked } })} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section title="作業時間變動與警戒" icon={<Workflow className="h-5 w-5" />}>
            <Segmented label="作業時間" value={c.timeVariation} onChange={(timeVariation) => set({ timeVariation })} options={[{ value: "triangular", label: "在最短～最長之間變動" }, { value: "fixed", label: "每張都一樣" }]} />
            <div className="mt-3 space-y-2">
              {c.stations.map((s, j) => (
                <div key={s.id} className="grid grid-cols-3 gap-2 rounded-xl border border-cream-200 bg-cream-50 p-2 sm:grid-cols-[140px_1fr_1fr_1fr]">
                  <div className="col-span-3 self-center text-sm font-semibold sm:col-span-1">
                    {j + 1}. {s.name}
                    <span className="num ml-1 text-xs font-normal text-slate-500">標準 {s.stdSec} 秒</span>
                  </div>
                  {c.timeVariation === "triangular" ? (
                    <>
                      <NumField label="最短" value={s.minSec} min={1} suffix="秒" onChange={(minSec) => setStation(j, { minSec })} />
                      <NumField label="最長" value={s.maxSec} min={1} suffix="秒" onChange={(maxSec) => setStation(j, { maxSec })} />
                    </>
                  ) : (
                    <div className="col-span-2 self-center text-xs text-slate-400">每張都用標準秒數</div>
                  )}
                  <NumField label="積單警戒" value={s.alertQueue} min={1} suffix="單" onChange={(alertQueue) => setStation(j, { alertQueue })} />
                </div>
              ))}
            </div>
          </Section>

          <Section title="模擬方式" icon={<SlidersHorizontal className="h-5 w-5" />}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Segmented label="進單方式" value={c.arrivalMode} onChange={(arrivalMode) => set({ arrivalMode })} options={[{ value: "random", label: "隨機進單" }, { value: "uniform", label: "平均進單" }, { value: "burst", label: "瞬間爆單" }]} />
              <Segmented label="打烊時" value={c.endMode} onChange={(endMode) => set({ endMode })} options={[{ value: "finishRemaining", label: "做完剩下的單" }, { value: "stopAtClose", label: "打烊即停止" }]} />
            </div>
            {c.arrivalMode === "burst" ? (
              <div className="mt-3 grid max-w-md grid-cols-2 gap-2 rounded-xl bg-amber-50 p-3">
                <TextField label="爆單時間" type="time" value={c.burst.time} onChange={(time) => set({ burst: { ...c.burst, time } })} />
                <NumField label="同時湧入" value={c.burst.count} min={1} suffix="單" onChange={(count) => set({ burst: { ...c.burst, count } })} />
                <p className="col-span-2 text-xs text-amber-800">各時段照常進單，另外在這個時間點一次湧入這些單。</p>
              </div>
            ) : null}
            <div className="mt-3 flex max-w-xs items-end gap-1.5">
              <NumField label="亂數種子（同一個數字＝同一組訂單）" value={c.seed} onChange={(seed) => set({ seed })} />
              <button className="btn-ghost h-10 shrink-0 px-2.5" aria-label="換一個亂數種子" onClick={() => set({ seed: Math.floor(Math.random() * 1e8) })}>
                <Dices className="h-4 w-4" />
              </button>
            </div>
          </Section>
        </>
      )}

      <section className="card sticky bottom-2 z-10 border-forest-200 shadow-lg">
        {v.errors.length ? (
          <div className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            <p className="mb-1 flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-4 w-4" /> 請先修正 {v.errors.length} 個問題才能開始模擬
            </p>
            <ul className="list-disc space-y-0.5 pl-5">
              {v.errors.slice(0, 5).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            {v.step === 1 || v.step === 2 ? (
              <button className="mt-1 text-xs font-semibold underline" onClick={() => onGoStep(v.step as 1 | 2)}>
                到「{v.step === 1 ? "工作區規劃" : "人員配置"}」修正
              </button>
            ) : (
              <button className="mt-1 text-xs font-semibold underline" onClick={() => setTab(tab === "basic" ? "advanced" : "basic")}>
                切換到「{tab === "basic" ? "進階設定" : "基本設定"}」看看
              </button>
            )}
          </div>
        ) : v.warnings.length ? (
          <ul className="mb-3 list-disc space-y-0.5 rounded-lg bg-amber-50 p-3 pl-7 text-xs text-amber-800">
            {v.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button className="btn-ghost" onClick={onPrev}>
            <ChevronLeft className="h-4 w-4" /> 人員配置
          </button>
          <span className="text-sm text-slate-600">
            {c.stations.length} 站・{c.staff.length} 人・{c.openTime}～{c.closeTime}・預計 {total} 單
          </span>
          <button className="btn-primary px-5 py-2.5 text-base" disabled={v.errors.length > 0} onClick={onRun}>
            <Play className="h-5 w-5" /> 開始模擬
          </button>
        </div>
      </section>
    </div>
  );
}

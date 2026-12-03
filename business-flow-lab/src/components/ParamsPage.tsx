/**
 * 步驟 3｜參數設定。基本：營業時間、各站作業時間、各時段單量。
 * 進階：內用／外帶／外送比例與經過的站、時間變動、進單方式、結束方式。
 */
import { AlertTriangle, ChevronLeft, Clock, Dices, Play, Plus, SlidersHorizontal, Trash2, Workflow, Zap } from "lucide-react";
import { useState } from "react";
import { validateConfig } from "../engine/validate";
import { CHANNELS, CHANNEL_LABELS, type DemandSlot, type ProjectConfig, type SpecialEvent, type Station } from "../engine/types";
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
    out.push({ start: hhmm(s), end: hhmm(e), orders: prev && prev.end === hhmm(e) ? prev.orders : 0, preorders: prev && prev.end === hhmm(e) ? prev.preorders : undefined });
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
  const preTotal = c.demand.reduce((n, d) => n + (d.preorders || 0), 0);
  const events = c.events ?? [];
  const eventTotal = events.reduce((n, ev) => n + (ev.count || 0), 0);
  const total = c.demand.reduce((n, d) => n + (d.orders || 0), 0) + preTotal + eventTotal;
  const setEvent = (i: number, patch: Partial<SpecialEvent>) => set({ events: events.map((ev, k) => (k === i ? { ...ev, ...patch } : ev)) });
  const addEvent = (kind: SpecialEvent["kind"]) => {
    const ids = new Set(events.map((e) => e.id));
    let n = events.length + 1;
    while (ids.has(`E${n}`)) n++;
    const mid = c.demand.reduce<DemandSlot | null>((m, d) => (!m || (d.orders || 0) > (m.orders || 0) ? d : m), null)?.start ?? c.openTime;
    set({ events: [...events, kind === "rush" ? { id: `E${n}`, kind, time: mid, count: 15, spreadMin: 5 } : { id: `E${n}`, kind, time: mid, count: 10, spreadMin: 2, channel: "delivery" }] });
  };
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

          <Section title={`各時段單量（合計 ${total} 單${preTotal ? `，含前一天預訂 ${preTotal}` : ""}${eventTotal ? `、特殊狀況 ${eventTotal}` : ""}）`} icon={<Clock className="h-5 w-5" />}>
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
                  <span className="text-[11px] text-slate-500">當天單量</span>
                  <input type="number" inputMode="numeric" min={0} className="field num" aria-label={`${d.start} 到 ${d.end} 的單量`} value={Number.isFinite(d.orders) ? d.orders : ""} onChange={(e) => setSlot(i, { orders: e.target.value === "" ? NaN : Number(e.target.value) })} />
                  <span className="mt-1 block text-[11px] text-slate-500">前一天網路預訂</span>
                  <input type="number" inputMode="numeric" min={0} className="field num" placeholder="0" aria-label={`${d.start} 到 ${d.end} 的前一天網路預訂單`} value={d.preorders ?? ""} onChange={(e) => setSlot(i, { preorders: e.target.value === "" ? undefined : Number(e.target.value) })} />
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

          <Section
            title={`特殊狀況模擬（${events.length} 個，共 ${eventTotal} 單）`}
            icon={<Zap className="h-5 w-5" />}
            right={
              <div className="flex gap-1.5">
                <button className="btn-ghost px-2 py-1 text-xs" onClick={() => addEvent("rush")}>
                  <Plus className="h-3.5 w-3.5" /> 現場爆單
                </button>
                <button className="btn-ghost px-2 py-1 text-xs" onClick={() => addEvent("online")}>
                  <Plus className="h-3.5 w-3.5" /> 網路訂單湧入
                </button>
              </div>
            }
          >
            {events.length ? (
              <div className="space-y-2">
                {events.map((ev, i) => (
                  <div key={ev.id} className={`grid grid-cols-2 items-end gap-2 rounded-xl p-2.5 sm:grid-cols-[150px_110px_1fr_1fr_120px_auto] ${ev.kind === "rush" ? "bg-amber-50" : "bg-sky-50"}`}>
                    <label className="block">
                      <span className="label">狀況</span>
                      <select className="field" aria-label={`第 ${i + 1} 個特殊狀況類型`} value={ev.kind} onChange={(e) => setEvent(i, e.target.value === "online" ? { kind: "online", channel: ev.channel ?? "delivery" } : { kind: "rush", channel: undefined })}>
                        <option value="rush">現場爆單</option>
                        <option value="online">網路訂單湧入</option>
                      </select>
                    </label>
                    <TextField label="開始時間" type="time" value={ev.time} onChange={(time) => setEvent(i, { time })} />
                    <NumField label="湧入單量" value={ev.count} min={1} suffix="單" onChange={(count) => setEvent(i, { count })} />
                    <NumField label="幾分鐘內進來" value={ev.spreadMin} min={0} suffix="分" onChange={(spreadMin) => setEvent(i, { spreadMin })} />
                    {ev.kind === "online" ? (
                      <label className="block">
                        <span className="label">網路單類型</span>
                        <select className="field" aria-label={`第 ${i + 1} 個特殊狀況通路`} value={ev.channel ?? "delivery"} onChange={(e) => setEvent(i, { channel: e.target.value as SpecialEvent["channel"] })}>
                          <option value="delivery">外送平台</option>
                          <option value="takeout">線上點餐自取</option>
                        </select>
                      </label>
                    ) : (
                      <span className="pb-2 text-xs text-amber-800">依內用／外帶比例</span>
                    )}
                    <button className="btn-danger h-10 px-2" aria-label={`刪除第 ${i + 1} 個特殊狀況`} onClick={() => set({ events: events.filter((_, k) => k !== i) })}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">沒有特殊狀況。可以加上「現場爆單」（例如 12:00 團客湧入）或「網路訂單湧入」（例如外送平台促銷），看看流程撐不撐得住。</p>
            )}
            <p className="mt-2 text-xs text-slate-500">特殊狀況的單會「另外加」在各時段單量之上；分析頁會個別列出每個狀況的出單時間與消化時間。</p>
          </Section>

          <Section title="模擬方式" icon={<SlidersHorizontal className="h-5 w-5" />}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Segmented label="進單方式" value={c.arrivalMode} onChange={(arrivalMode) => set({ arrivalMode })} options={[{ value: "random", label: "隨機進單" }, { value: "uniform", label: "平均進單" }]} />
              <Segmented label="打烊時" value={c.endMode} onChange={(endMode) => set({ endMode })} options={[{ value: "finishRemaining", label: "做完剩下的單" }, { value: "stopAtClose", label: "打烊即停止" }]} />
            </div>
            <div className="mt-3 max-w-xs">
              <NumField label="前一天預訂單：取餐前幾分鐘開始做" value={c.preorderLeadMin ?? 20} min={0} suffix="分" onChange={(preorderLeadMin) => set({ preorderLeadMin })} />
            </div>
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

import { AlertTriangle, ArrowDown, ArrowUp, Clock, Dices, Factory, Play, Plus, Settings2, Trash2, Users, Workflow } from "lucide-react";
import { useState } from "react";
import { INDUSTRY_LABELS, STATION_ICONS, newStation, preset } from "../engine/presets";
import { validateConfig } from "../engine/validate";
import type { DemandSlot, IndustryKey, ProjectConfig, StaffMember, Station } from "../engine/types";
import { clockToSec } from "../lib/time";
import { NumField, Section, Segmented, StationIcon, TextField } from "./ui";

interface Props {
  config: ProjectConfig;
  onChange: (c: ProjectConfig) => void;
  onRun: () => void;
}

const hhmm = (sec: number) => `${String(Math.floor(sec / 3600) % 24).padStart(2, "0")}:${String(Math.floor((sec % 3600) / 60)).padStart(2, "0")}`;

/** 依營業時間與時段長度產生客流時段；已經有的時段保留原本的進單量。 */
function buildSlots(c: ProjectConfig, minutes: 30 | 60): DemandSlot[] {
  const open = clockToSec(c.openTime);
  const close = clockToSec(c.closeTime);
  if (!(close > open)) return c.demand;
  const old = new Map(c.demand.map((d) => [d.start, d]));
  const slots: DemandSlot[] = [];
  for (let s = open; s < close; s += minutes * 60) {
    const e = Math.min(close, s + minutes * 60);
    const prev = old.get(hhmm(s));
    slots.push({ start: hhmm(s), end: hhmm(e), orders: prev && prev.end === hhmm(e) ? prev.orders : 0 });
  }
  return slots;
}

function nextStaffId(staff: StaffMember[]) {
  let n = staff.length + 1;
  const used = new Set(staff.map((p) => p.id));
  while (used.has(`P${String(n).padStart(2, "0")}`)) n++;
  return `P${String(n).padStart(2, "0")}`;
}

export default function SettingsPage({ config: c, onChange, onRun }: Props) {
  const set = (patch: Partial<ProjectConfig>) => onChange({ ...c, ...patch });
  const v = validateConfig(c);
  const [pendingTemplate, setPendingTemplate] = useState<IndustryKey | null>(null);
  const [tab, setTab] = useState<"basic" | "advanced">("basic");
  const totalOrders = c.demand.reduce((n, d) => n + (d.orders || 0), 0) + (c.arrivalMode === "burst" ? c.burst.count || 0 : 0);

  const setStation = (i: number, patch: Partial<Station>) => {
    const stations = c.stations.map((s, k) => (k === i ? { ...s, ...patch } : s));
    set({ stations });
  };
  const setStationCount = (n: number) => {
    const target = Math.max(1, Math.min(10, Math.round(n || 1)));
    let stations = c.stations.slice(0, target);
    while (stations.length < target) stations = [...stations, newStation(stations.length)];
    const ids = new Set(stations.map((s) => s.id));
    let staff = c.staff.map((p) => (p.homeStationId && !ids.has(p.homeStationId) ? { ...p, homeStationId: null } : p)).map((p) => ({ ...p, supportStationIds: p.supportStationIds.filter((x) => ids.has(x)) }));
    for (const s of stations) if (!staff.some((p) => p.homeStationId === s.id)) staff = [...staff, { id: nextStaffId(staff), name: `${s.name}人員`, homeStationId: s.id, supportStationIds: [] }];
    set({ stations, staff, totalStaff: c.totalStaff === c.staff.length ? staff.length : Math.max(c.totalStaff, staff.length), materialStationId: ids.has(c.materialStationId) ? c.materialStationId : stations[0].id });
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= c.stations.length) return;
    const stations = [...c.stations];
    [stations[i], stations[j]] = [stations[j], stations[i]];
    set({ stations });
  };
  const removeStation = (i: number) => {
    if (c.stations.length <= 1) return;
    const id = c.stations[i].id;
    const stations = c.stations.filter((_, k) => k !== i);
    const staff = c.staff.filter((p) => p.homeStationId !== id).map((p) => ({ ...p, supportStationIds: p.supportStationIds.filter((x) => x !== id) }));
    set({ stations, staff, materialStationId: c.materialStationId === id ? stations[0].id : c.materialStationId });
  };
  const addStation = () => {
    if (c.stations.length >= 10) return;
    const s = newStation(c.stations.length);
    const staff = [...c.staff, { id: nextStaffId(c.staff), name: `${s.name}人員`, homeStationId: s.id, supportStationIds: [] }];
    set({ stations: [...c.stations, s], staff, totalStaff: Math.max(c.totalStaff, staff.length) });
  };
  /** 基本設定只填標準秒數：最短／最長跟著調整，避免出現「最短大於標準」的錯誤。 */
  const setStdSec = (i: number, stdSec: number) => {
    const st = c.stations[i];
    if (c.timeVariation === "fixed" || !Number.isFinite(stdSec)) return setStation(i, { stdSec, minSec: c.timeVariation === "fixed" ? stdSec : st.minSec, maxSec: c.timeVariation === "fixed" ? stdSec : st.maxSec });
    setStation(i, { stdSec, minSec: Math.min(st.minSec, stdSec), maxSec: Math.max(st.maxSec, stdSec) });
  };
  const stationStaffCount = (id: string) => c.staff.filter((p) => p.homeStationId === id).length;
  const setStationStaff = (id: string, n: number) => {
    const want = Math.max(0, Math.min(20, Math.round(n || 0)));
    const mine = c.staff.filter((p) => p.homeStationId === id);
    let staff = [...c.staff];
    if (want > mine.length) {
      for (let k = mine.length; k < want; k++) staff = [...staff, { id: nextStaffId(staff), name: `員工${staff.length + 1}`, homeStationId: id, supportStationIds: [] }];
    } else {
      const drop = new Set(mine.slice(want).map((p) => p.id));
      staff = staff.filter((p) => !drop.has(p.id));
    }
    // 總人數原本就等於已配置人數時（基本設定的情況），跟著一起變
    set({ staff, totalStaff: c.totalStaff === c.staff.length ? staff.length : Math.max(c.totalStaff, staff.length) });
  };
  const setStaff = (i: number, patch: Partial<StaffMember>) => set({ staff: c.staff.map((p, k) => (k === i ? { ...p, ...patch } : p)) });
  const setSlot = (i: number, patch: Partial<DemandSlot>) => set({ demand: c.demand.map((d, k) => (k === i ? { ...d, ...patch } : d)) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "basic", label: "基本設定" },
            { value: "advanced", label: "進階設定" },
          ]}
        />
        <span className="text-xs text-slate-500">{tab === "basic" ? "填店的類別、營業時間和每站的人力與時間就能開始模擬；其他參數先用範本的預設值。" : "成本、客流量、設備、排隊容量、人員細節等。"}</span>
      </div>

      {tab === "basic" ? (
        <>
      <Section title="店家基本資料" icon={<Settings2 className="h-5 w-5" />}>
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="label">產業類型（套用範本會換掉目前所有參數）</span>
            <select className="field w-44" value={pendingTemplate ?? c.industry} onChange={(e) => setPendingTemplate(e.target.value as IndustryKey)}>
              {Object.entries(INDUSTRY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {pendingTemplate && pendingTemplate !== c.industry ? (
            <>
              <button type="button" className="btn-primary" onClick={() => { onChange({ ...preset(pendingTemplate), seed: c.seed }); setPendingTemplate(null); }}>
                套用「{INDUSTRY_LABELS[pendingTemplate]}」範本
              </button>
              <button type="button" className="btn-ghost" onClick={() => setPendingTemplate(null)}>
                取消
              </button>
            </>
          ) : null}
        </div>
        <p className="mb-3 rounded-lg bg-cream-100 px-3 py-2 text-xs text-slate-500">範本數字都是示範用，可以自由修改，不代表真實店家的營運數據。</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="col-span-2">
            <TextField label="模擬專案名稱" value={c.name} onChange={(name) => set({ name })} />
          </div>
          <TextField label="營業開始時間" type="time" value={c.openTime} onChange={(openTime) => set({ openTime })} />
          <TextField label="營業結束時間" type="time" value={c.closeTime} onChange={(closeTime) => set({ closeTime })} />
          <NumField label="工作站數量（1～10 站）" value={c.stations.length} min={1} onChange={setStationCount} />
        </div>
      </Section>

      <Section title={`各工作站（${c.stations.length} 站）`} icon={<Workflow className="h-5 w-5" />}>
        <p className="mb-3 text-xs text-slate-500">每張訂單依序經過每一站。這裡只要填每站做什麼、幾個人、每張單要做多久；設備、排隊容量等細節在「進階設定」。</p>
        <div className="space-y-3">
          {c.stations.map((s, i) => (
            <div key={s.id} className="rounded-xl border border-cream-200 bg-cream-50 p-3">
              <div className="mb-2 flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-600 text-sm font-bold text-white">{i + 1}</span>
                <StationIcon name={s.icon} className="h-5 w-5 shrink-0 text-forest-600" />
                <input className="field h-9 min-w-0 flex-1 font-semibold" aria-label={`第 ${i + 1} 站名稱`} value={s.name} onChange={(e) => setStation(i, { name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="col-span-2">
                  <TextField label="工作內容" value={s.task} onChange={(task) => setStation(i, { task })} />
                </div>
                <NumField label="配置人員數量" value={stationStaffCount(s.id)} min={0} suffix="人" onChange={(n) => setStationStaff(s.id, n)} />
                <NumField label="每張單作業時間" value={s.stdSec} min={1} suffix="秒" onChange={(v) => setStdSec(i, v)} />
              </div>
            </div>
          ))}
        </div>
      </Section>
        </>
      ) : (
        <>
      <Section title="成本、目標與模擬方式" icon={<Settings2 className="h-5 w-5" />}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <NumField label="總工作人員數量" value={c.totalStaff} min={1} suffix="人" onChange={(totalStaff) => set({ totalStaff })} />
          <NumField label="平均每張訂單金額" value={c.avgTicket} min={0} suffix="元" onChange={(avgTicket) => set({ avgTicket })} />
          <NumField label="原物料成本率" value={c.materialRate} min={0} suffix="%" onChange={(materialRate) => set({ materialRate })} />
          <NumField label="每小時人事成本（每人）" value={c.hourlyWage} min={0} suffix="元" onChange={(hourlyWage) => set({ hourlyWage })} />
          <NumField label="每日固定營運成本" value={c.fixedDailyCost} min={0} suffix="元" onChange={(fixedDailyCost) => set({ fixedDailyCost })} />
          <NumField label="目標出單時間" value={c.targetSec} min={1} suffix="秒" onChange={(targetSec) => set({ targetSec })} />
          <div className="flex items-end gap-1.5">
            <NumField label="模擬亂數種子" value={c.seed} onChange={(seed) => set({ seed })} />
            <button type="button" className="btn-ghost h-10 shrink-0 px-2.5" aria-label="換一個亂數種子" onClick={() => set({ seed: Math.floor(Math.random() * 1e8) })}>
              <Dices className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Segmented label="作業秒數" value={c.timeVariation} onChange={(timeVariation) => set({ timeVariation })} options={[{ value: "fixed", label: "固定標準秒數" }, { value: "triangular", label: "最短～最長之間隨機" }]} />
          <Segmented label="營業結束" value={c.endMode} onChange={(endMode) => set({ endMode })} options={[{ value: "stopAtClose", label: "打烊即停止" }, { value: "finishRemaining", label: "做完剩餘訂單" }]} />
          <label className="block">
            <span className="label">原物料成本認列站（訂單進入這站時認列）</span>
            <select className="field" value={c.materialStationId} onChange={(e) => set({ materialStationId: e.target.value })}>
              {c.stations.map((s, i) => (
                <option key={s.id} value={s.id}>
                  {i + 1}. {s.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Section>

      <Section
        title={`工作站細節（${c.stations.length} 站）`}
        icon={<Workflow className="h-5 w-5" />}
        right={
          <button type="button" className="btn-ghost" onClick={addStation} disabled={c.stations.length >= 10}>
            <Plus className="h-4 w-4" />
            新增工作站
          </button>
        }
      >
        <p className="mb-3 text-xs text-slate-500">可調整順序、刪除或新增工作站。實際同時處理量＝設備數與人員數的較小值，例如 2 人但只有 1 組設備，產能不會變 2 倍。</p>
        <div className="space-y-3">
          {c.stations.map((s, i) => (
            <div key={s.id} className="rounded-xl border border-cream-200 bg-cream-50 p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-forest-600 text-sm font-bold text-white">{i + 1}</span>
                <StationIcon name={s.icon} className="h-5 w-5 text-forest-600" />
                <span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span>
                <div className="flex gap-1">
                  <button type="button" className="btn-ghost px-2" aria-label="往前移" onClick={() => move(i, -1)} disabled={i === 0}>
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button type="button" className="btn-ghost px-2" aria-label="往後移" onClick={() => move(i, 1)} disabled={i === c.stations.length - 1}>
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button type="button" className="btn-danger px-2" aria-label="刪除這站" onClick={() => removeStation(i)} disabled={c.stations.length <= 1}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                <label className="block">
                  <span className="label">圖示</span>
                  <select className="field" value={s.icon} onChange={(e) => setStation(i, { icon: e.target.value })}>
                    {STATION_ICONS.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
                </label>
                {c.timeVariation === "triangular" ? (
                  <>
                    <NumField label="最短作業秒數" value={s.minSec} min={1} suffix="秒" onChange={(minSec) => setStation(i, { minSec })} />
                    <NumField label="最長作業秒數" value={s.maxSec} min={1} suffix="秒" onChange={(maxSec) => setStation(i, { maxSec })} />
                  </>
                ) : null}
                <NumField label="設備可同時處理數量" value={s.equipment} min={1} suffix="組" onChange={(equipment) => setStation(i, { equipment })} />
                <NumField label="每筆訂單所需人員" value={s.staffPerOrder} min={1} suffix="人" onChange={(staffPerOrder) => setStation(i, { staffPerOrder })} />
                <NumField label="等候區容量" value={s.queueCapacity} min={0} suffix="單" hint="0＝不限" onChange={(queueCapacity) => setStation(i, { queueCapacity })} />
                <NumField label="移動至下一站" value={s.moveSec} min={0} suffix="秒" onChange={(moveSec) => setStation(i, { moveSec })} />
                <NumField label="積單警戒數量" value={s.alertQueue} min={1} suffix="單" onChange={(alertQueue) => setStation(i, { alertQueue })} />
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title={`分時段客流量（合計 ${totalOrders} 單）`} icon={<Clock className="h-5 w-5" />}>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <Segmented label="時段長度" value={c.slotMinutes} onChange={(slotMinutes) => set({ slotMinutes })} options={[{ value: 60, label: "每 60 分鐘" }, { value: 30, label: "每 30 分鐘" }]} />
          <button type="button" className="btn-ghost" onClick={() => set({ demand: buildSlots(c, c.slotMinutes) })}>
            依營業時間重新產生時段
          </button>
          <Segmented label="進單模式" value={c.arrivalMode} onChange={(arrivalMode) => set({ arrivalMode })} options={[{ value: "uniform", label: "平均進單" }, { value: "random", label: "隨機進單" }, { value: "burst", label: "瞬間爆單" }]} />
        </div>
        {c.arrivalMode === "burst" ? (
          <div className="mb-3 grid max-w-md grid-cols-2 gap-2 rounded-xl bg-amber-50 p-3">
            <TextField label="爆單時間" type="time" value={c.burst.time} onChange={(time) => set({ burst: { ...c.burst, time } })} />
            <NumField label="同時進入張數" value={c.burst.count} min={1} suffix="單" onChange={(count) => set({ burst: { ...c.burst, count } })} />
            <p className="col-span-2 text-xs text-amber-800">各時段照常平均進單，另外在這個時間點同時湧入這些訂單。</p>
          </div>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="py-1">開始</th>
                <th className="py-1">結束</th>
                <th className="py-1">進單量</th>
                <th className="py-1" />
              </tr>
            </thead>
            <tbody>
              {c.demand.map((d, i) => (
                <tr key={i}>
                  <td className="py-1 pr-2">
                    <input type="time" className="field" aria-label="時段開始" value={d.start} onChange={(e) => setSlot(i, { start: e.target.value })} />
                  </td>
                  <td className="py-1 pr-2">
                    <input type="time" className="field" aria-label="時段結束" value={d.end} onChange={(e) => setSlot(i, { end: e.target.value })} />
                  </td>
                  <td className="py-1 pr-2">
                    <input type="number" inputMode="numeric" className="field num" aria-label="進單量" min={0} value={Number.isFinite(d.orders) ? d.orders : ""} onChange={(e) => setSlot(i, { orders: e.target.value === "" ? NaN : Number(e.target.value) })} />
                  </td>
                  <td className="py-1">
                    <button type="button" className="btn-danger px-2" aria-label="刪除時段" onClick={() => set({ demand: c.demand.filter((_, k) => k !== i) })}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button
          type="button"
          className="btn-ghost mt-2"
          onClick={() => {
            const last = c.demand[c.demand.length - 1];
            const s = last ? clockToSec(last.end) : clockToSec(c.openTime);
            set({ demand: [...c.demand, { start: hhmm(s), end: hhmm(s + c.slotMinutes * 60), orders: 0 }] });
          }}
        >
          <Plus className="h-4 w-4" />
          新增時段
        </button>
      </Section>

      <Section title={`人員配置（已配置 ${c.staff.length} / 總人數 ${c.totalStaff} 人）`} icon={<Users className="h-5 w-5" />}>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <Segmented label="配置模式" value={c.staffMode} onChange={(staffMode) => set({ staffMode })} options={[{ value: "fixed", label: "固定工作站" }, { value: "flex", label: "機動支援" }]} />
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              const staff = [...c.staff, { id: nextStaffId(c.staff), name: "機動人員", homeStationId: null, supportStationIds: c.stations.map((s) => s.id) }];
              set({ staff, staffMode: "flex", totalStaff: Math.max(c.totalStaff, staff.length) });
            }}
          >
            <Plus className="h-4 w-4" />
            新增機動人員
          </button>
        </div>
        <p className="mb-2 text-xs text-slate-500">每位人員有唯一 ID，同一時間只會在一個工作站作業。{c.staffMode === "flex" ? "機動支援模式：人員會先做自己站的事，有空時支援勾選的工作站。" : "固定工作站模式：每位人員只在自己的工作站作業。"}</p>
        <div className="space-y-2">
          {c.staff.map((p, i) => (
            <div key={i} className="rounded-xl border border-cream-200 bg-cream-50 p-2.5">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-[90px_1fr_1fr_auto]">
                <TextField label="人員 ID" value={p.id} onChange={(id) => setStaff(i, { id })} />
                <TextField label="姓名／稱呼" value={p.name} onChange={(name) => setStaff(i, { name })} />
                <label className="block">
                  <span className="label">固定工作站</span>
                  <select className="field" value={p.homeStationId ?? ""} onChange={(e) => setStaff(i, { homeStationId: e.target.value || null })}>
                    <option value="">機動（沒有固定站）</option>
                    {c.stations.map((s, k) => (
                      <option key={s.id} value={s.id}>
                        {k + 1}. {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-end">
                  <button type="button" className="btn-danger px-2" aria-label={`刪除人員 ${p.id}`} onClick={() => set({ staff: c.staff.filter((_, k) => k !== i) })}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {c.staffMode === "flex" ? (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-slate-500">可支援：</span>
                  {c.stations
                    .filter((s) => s.id !== p.homeStationId)
                    .map((s) => {
                      const on = p.supportStationIds.includes(s.id);
                      return (
                        <button key={s.id} type="button" aria-pressed={on} onClick={() => setStaff(i, { supportStationIds: on ? p.supportStationIds.filter((x) => x !== s.id) : [...p.supportStationIds, s.id] })} className={`chip border ${on ? "border-forest-600 bg-forest-600 text-white" : "border-slate-300 bg-white text-slate-600"}`}>
                          {c.stations.indexOf(s) + 1}. {s.name}
                        </button>
                      );
                    })}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </Section>

        </>
      )}

      <section className="card sticky bottom-2 z-10 border-forest-200 shadow-lg">
        {v.errors.length ? (
          <div className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            <p className="mb-1 flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-4 w-4" />
              請先修正 {v.errors.length} 個問題才能開始模擬
            </p>
            {tab === "basic" ? (
              <button type="button" className="mb-1 text-xs font-semibold underline" onClick={() => setTab("advanced")}>
                有些項目在「進階設定」，點這裡切換
              </button>
            ) : null}
            <ul className="list-disc space-y-0.5 pl-5">
              {v.errors.slice(0, 6).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        ) : v.warnings.length ? (
          <ul className="mb-3 list-disc space-y-0.5 rounded-lg bg-amber-50 p-3 pl-7 text-xs text-amber-800">
            {v.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-sm text-slate-600">
            <Factory className="h-4 w-4" />
            {c.stations.length} 站・{c.staff.length} 人・{c.openTime}～{c.closeTime}・預計 {totalOrders} 單
          </p>
          <button type="button" className="btn-primary px-5 py-2.5 text-base" disabled={v.errors.length > 0} onClick={onRun}>
            <Play className="h-5 w-5" />
            開始模擬
          </button>
        </div>
      </section>
    </div>
  );
}

/**
 * 步驟 2｜人員配置：一般成年人的體型與步行速度、每位人員的崗位與支援範圍。
 * 平面圖顯示每個人閒置時站的位置（圓點大小＝肩寬）。
 */
import { ChevronLeft, ChevronRight, Plus, RotateCcw, Trash2, UserRound, Users } from "lucide-react";
import { useMemo } from "react";
import { stationItems } from "../engine/layout";
import { ADULT_BODY, nextStaffId } from "../engine/presets";
import { prepare } from "../engine/simulate";
import type { ProjectConfig, StaffMember } from "../engine/types";
import FloorPlan from "./FloorPlan";
import { NumField, Section, Segmented, TextField, stationColor } from "./ui";

interface Props {
  config: ProjectConfig;
  onChange: (c: ProjectConfig) => void;
  onPrev: () => void;
  onNext: () => void;
}

export default function StaffPage({ config: c, onChange, onPrev, onNext }: Props) {
  const set = (patch: Partial<ProjectConfig>) => onChange({ ...c, ...patch });
  const setStaff = (i: number, patch: Partial<StaffMember>) => set({ staff: c.staff.map((p, k) => (k === i ? { ...p, ...patch } : p)) });
  const homes = useMemo(() => {
    try {
      return prepare(c).homes;
    } catch {
      return new Map();
    }
  }, [c]);
  const b = c.body;
  const adult = b.shoulderCm === ADULT_BODY.shoulderCm && b.depthCm === ADULT_BODY.depthCm && b.walkCmPerSec === ADULT_BODY.walkCmPerSec;
  const staffIndex = (p: StaffMember) => c.stations.findIndex((s) => s.id === p.homeStationId);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Section title="人員站位" icon={<Users className="h-5 w-5" />}>
          <div className="overflow-hidden rounded-xl border border-cream-200 bg-cream-50">
            <FloorPlan layout={c.layout} stations={c.stations} dim label="人員站位平面圖">
              {({ fs }) =>
                c.staff.map((p) => {
                  const h = homes.get(p.id);
                  if (!h) return null;
                  const color = stationColor(staffIndex(p));
                  return (
                    <g key={p.id}>
                      <ellipse cx={h.x} cy={h.y} rx={b.shoulderCm / 2} ry={b.depthCm / 2} fill={color} stroke="#fff" strokeWidth={fs / 8} />
                      <text x={h.x} y={h.y + fs * 0.32} textAnchor="middle" fontSize={fs * 0.85} fontWeight="800" fill="#fff">
                        {p.id.replace(/^P0?/, "")}
                      </text>
                    </g>
                  );
                })
              }
            </FloorPlan>
          </div>
          <p className="mt-2 text-xs text-slate-500">橢圓＝一個人的真實大小（肩寬 {b.shoulderCm} × 厚度 {b.depthCm} 公分），位置是沒事時站的崗位；號碼是人員編號。</p>
        </Section>

        <Section
          title="人員體型與步行"
          icon={<UserRound className="h-5 w-5" />}
          right={
            adult ? (
              <span className="chip bg-forest-50 text-forest-700">一般成年人</span>
            ) : (
              <button className="btn-ghost px-2 py-1 text-xs" onClick={() => set({ body: { ...ADULT_BODY } })}>
                <RotateCcw className="h-3 w-3" /> 恢復成年人預設
              </button>
            )
          }
        >
          <div className="grid grid-cols-3 gap-2">
            <NumField label="肩寬" value={b.shoulderCm} min={30} suffix="cm" onChange={(shoulderCm) => set({ body: { ...b, shoulderCm } })} />
            <NumField label="身體厚度" value={b.depthCm} min={15} suffix="cm" onChange={(depthCm) => set({ body: { ...b, depthCm } })} />
            <NumField label="端餐行走" value={b.walkCmPerSec / 100} step={0.1} min={0.3} suffix="m/秒" onChange={(v) => set({ body: { ...b, walkCmPerSec: Math.round(v * 100) } })} />
          </div>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-500">
            <li>預設是一般成年人：肩寬 45 公分、身體厚度 25 公分，端著餐點每秒走 1 公尺。</li>
            <li>走路會繞過機具，並盡量避開正在作業的同事；走道太窄只能擠過去時就會記錄。</li>
            <li>兩人中心距離小於 (肩寬＋厚度)÷2 算「碰撞」（側身也會撞到），小於肩寬＋10 公分算「擦身」（要側身讓路）。</li>
          </ul>
          <h3 className="mb-2 mt-4 text-sm font-bold text-forest-800">各站人力與機具</h3>
          <ul className="space-y-1 text-sm">
            {c.stations.map((s, j) => {
              const items = stationItems(c.layout, s.id).length;
              const people = c.staff.filter((p) => p.homeStationId === s.id).length;
              const support = c.staffMode === "flex" ? c.staff.filter((p) => p.homeStationId !== s.id && p.supportStationIds.includes(s.id)).length : 0;
              const note = people + support === 0 ? "沒有人可以做" : people < items && !support ? `有 ${items - people} 台機具沒人用` : people > items ? `人比機具多 ${people - items} 位，會有人等機具` : "";
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: stationColor(j) }}>
                    {j + 1}
                  </span>
                  <span className="font-semibold">{s.name}</span>
                  <span className="num text-slate-500">
                    {people} 人{support ? `＋${support} 支援` : ""}・{items} 台
                  </span>
                  {note ? <span className={`text-xs ${people + support === 0 ? "text-red-600" : "text-amber-700"}`}>{note}</span> : null}
                </li>
              );
            })}
          </ul>
        </Section>
      </div>

      <Section
        title={`人員名單（${c.staff.length} 人）`}
        icon={<Users className="h-5 w-5" />}
        right={
          <button className="btn-ghost" onClick={() => set({ staff: [...c.staff, { id: nextStaffId(c.staff), name: `員工${c.staff.length + 1}`, homeStationId: c.stations[0]?.id ?? null, supportStationIds: [] }] })}>
            <Plus className="h-4 w-4" /> 新增人員
          </button>
        }
      >
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <Segmented label="配置模式" value={c.staffMode} onChange={(staffMode) => set({ staffMode })} options={[{ value: "fixed", label: "固定崗位" }, { value: "flex", label: "機動支援" }]} />
          <p className="max-w-md text-xs text-slate-500">{c.staffMode === "flex" ? "機動支援：自己站沒事時，會走去支援勾選的工作站（走路時間會算進去）。" : "固定崗位：每個人只做自己那一站。"}</p>
        </div>
        <div className="space-y-2">
          {c.staff.map((p, i) => (
            <div key={i} className="rounded-xl border border-cream-200 bg-cream-50 p-2.5">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-[90px_1fr_1fr_auto]">
                <TextField label="人員 ID" value={p.id} onChange={(id) => setStaff(i, { id })} />
                <TextField label="稱呼" value={p.name} onChange={(name) => setStaff(i, { name })} />
                <label className="block">
                  <span className="label">崗位</span>
                  <select className="field" value={p.homeStationId ?? ""} onChange={(e) => setStaff(i, { homeStationId: e.target.value || null, supportStationIds: p.supportStationIds.filter((x) => x !== e.target.value) })}>
                    <option value="">機動（沒有固定崗位）</option>
                    {c.stations.map((s, k) => (
                      <option key={s.id} value={s.id}>
                        {k + 1}. {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-end">
                  <button className="btn-danger px-2" aria-label={`刪除人員 ${p.id}`} onClick={() => set({ staff: c.staff.filter((_, k) => k !== i) })}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {c.staffMode === "flex" ? (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-slate-500">有空時支援：</span>
                  {c.stations
                    .filter((s) => s.id !== p.homeStationId)
                    .map((s) => {
                      const on = p.supportStationIds.includes(s.id);
                      return (
                        <button key={s.id} aria-pressed={on} onClick={() => setStaff(i, { supportStationIds: on ? p.supportStationIds.filter((x) => x !== s.id) : [...p.supportStationIds, s.id] })} className={`chip border ${on ? "border-forest-600 bg-forest-600 text-white" : "border-slate-300 bg-white text-slate-600"}`}>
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

      <div className="flex justify-between">
        <button className="btn-ghost" onClick={onPrev}>
          <ChevronLeft className="h-4 w-4" /> 工作區規劃
        </button>
        <button className="btn-primary px-5 py-2.5 text-base" onClick={onNext}>
          下一步：參數設定 <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

/**
 * 步驟 1｜工作區規劃：場地大小、流程工作站、機具與桌位擺放。
 * 屬於某站的機具台數＝那一站同時能處理的訂單數；桌位是內用送餐的目的地。
 */
import { ArrowDown, ArrowUp, ChevronRight, Copy, Download, LayoutGrid, Plus, RotateCw, Trash2, Wand2, Workflow } from "lucide-react";
import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { EQUIPMENT_LIBRARY, checkLayout, footprint, itemId, rectOf, stationEquipment, stationItems, suggestLayout, type FloorLayout, type LayoutItem } from "../engine/layout";
import { STATION_ICONS, newStation } from "../engine/presets";
import type { ProjectConfig } from "../engine/types";
import { downloadText } from "../lib/store";
import FloorPlan, { toPlan } from "./FloorPlan";
import { ICON_LABELS, NumField, Section, Stat, StationIcon, TextField, stationColor } from "./ui";

interface Props {
  config: ProjectConfig;
  onChange: (c: ProjectConfig) => void;
  onNext: () => void;
}

const SNAP = 5;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;
const GROUPS = Array.from(new Set(EQUIPMENT_LIBRARY.map((e) => e.group)));

export default function LayoutPage({ config: c, onChange, onNext }: Props) {
  const layout = c.layout;
  const W = layout.widthCm;
  const H = layout.depthCm;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<LayoutItem[] | null>(null);
  const [confirm, setConfirm] = useState<"suggest" | "clear" | null>(null);
  const [addTo, setAddTo] = useState<string>("");
  const [custom, setCustom] = useState({ name: "", w: 100, d: 60 });
  const [notice, setNotice] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);

  const items = draft ?? layout.items;
  const view = { ...layout, items };
  const check = useMemo(() => checkLayout(view), [view]);
  const badIds = new Set(check.issues.filter((x) => x.kind !== "narrow").flatMap((x) => x.ids));
  const warnIds = new Set(check.issues.filter((x) => x.kind === "narrow").flatMap((x) => x.ids));
  const selected = items.find((it) => it.id === selectedId) ?? null;

  const setLayout = (l: FloorLayout) => onChange({ ...c, layout: l });
  const commit = (next: LayoutItem[]) => setLayout({ ...layout, items: next });
  const updateItem = (id: string, patch: Partial<LayoutItem>) => commit(layout.items.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  const clampItem = (it: LayoutItem): LayoutItem => {
    const f = footprint(it);
    return { ...it, x: Math.min(Math.max(0, it.x), Math.max(0, W - f.w)), y: Math.min(Math.max(0, it.y), Math.max(0, H - f.h)) };
  };
  const freeSpot = (w: number, d: number) => {
    const rects = layout.items.map(rectOf);
    for (let y = 0; y + d <= H; y += 10) for (let x = 0; x + w <= W; x += 10) if (!rects.some((r) => x < r.x2 + 10 && x + w > r.x1 - 10 && y < r.y2 + 10 && y + d > r.y1 - 10)) return { x, y };
    return { x: Math.max(0, (W - w) / 2), y: Math.max(0, (H - d) / 2) };
  };
  const addItem = (base: Omit<LayoutItem, "id" | "x" | "y" | "rot">) => {
    const p = freeSpot(base.w, base.d);
    const it: LayoutItem = { ...base, id: itemId(), x: p.x, y: p.y, rot: 0 };
    commit([...layout.items, it]);
    setSelectedId(it.id);
    setNotice(`已放入「${it.name}」，拖曳到想要的位置`);
  };

  // ---- 拖曳 ----
  const onItemDown = (e: ReactPointerEvent, it: LayoutItem) => {
    e.stopPropagation();
    const p = toPlan(svgRef.current, e);
    drag.current = { id: it.id, dx: p.x - it.x, dy: p.y - it.y, moved: false };
    setSelectedId(it.id);
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent) => {
    const dr = drag.current;
    if (!dr) return;
    const p = toPlan(svgRef.current, e);
    dr.moved = true;
    setDraft((draft ?? layout.items).map((it) => (it.id === dr.id ? clampItem({ ...it, x: snap(p.x - dr.dx), y: snap(p.y - dr.dy) }) : it)));
  };
  const onUp = () => {
    if (drag.current?.moved && draft) commit(draft);
    drag.current = null;
    setDraft(null);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (!selected) return;
    const step = e.shiftKey ? 50 : SNAP;
    const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (delta[e.key]) {
      e.preventDefault();
      updateItem(selected.id, clampItem({ ...selected, x: selected.x + delta[e.key][0], y: selected.y + delta[e.key][1] }));
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      commit(layout.items.filter((it) => it.id !== selected.id));
      setSelectedId(null);
    } else if (e.key.toLowerCase() === "r") updateItem(selected.id, clampItem({ ...selected, rot: selected.rot === 90 ? 0 : 90 }));
  };

  // ---- 工作站 ----
  const setStation = (j: number, patch: Partial<ProjectConfig["stations"][number]>) => onChange({ ...c, stations: c.stations.map((s, k) => (k === j ? { ...s, ...patch } : s)) });
  const moveStation = (j: number, d: -1 | 1) => {
    const k = j + d;
    if (k < 0 || k >= c.stations.length) return;
    const stations = [...c.stations];
    [stations[j], stations[k]] = [stations[k], stations[j]];
    onChange({ ...c, stations });
  };
  const removeStation = (j: number) => {
    if (c.stations.length <= 1) return;
    const id = c.stations[j].id;
    onChange({
      ...c,
      stations: c.stations.filter((_, k) => k !== j),
      layout: { ...layout, items: layout.items.map((it) => (it.stationId === id ? { ...it, stationId: null } : it)) },
      staff: c.staff.map((p) => ({ ...p, homeStationId: p.homeStationId === id ? null : p.homeStationId, supportStationIds: p.supportStationIds.filter((x) => x !== id) })),
    });
  };
  const addStation = () => {
    if (c.stations.length >= 10) return;
    onChange({ ...c, stations: [...c.stations, newStation(c.stations.length)] });
  };

  const downloadSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    downloadText(`floor-plan-${W}x${H}.svg`, `<?xml version="1.0" encoding="UTF-8"?>\n${clone.outerHTML}`, "image/svg+xml");
  };

  const stationSelect = (value: string, onSel: (v: string) => void, id: string) => (
    <select id={id} className="field" value={value} onChange={(e) => onSel(e.target.value)}>
      <option value="">不屬於工作站（冰箱、桌位等）</option>
      {c.stations.map((s, j) => (
        <option key={s.id} value={s.id}>
          {j + 1}. {s.name}
        </option>
      ))}
    </select>
  );

  return (
    <div className="space-y-4">
      <Section
        title={`場地 ${W} × ${H} 公分（${((W * H) / 10000).toFixed(1)} 平方公尺・約 ${((W * H) / 33058).toFixed(1)} 坪）`}
        icon={<LayoutGrid className="h-5 w-5" />}
        right={
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={() => setConfirm("suggest")}>
              <Wand2 className="h-4 w-4" /> 依工作站產生建議配置
            </button>
            <button className="btn-ghost" onClick={downloadSvg}>
              <Download className="h-4 w-4" /> 下載平面圖
            </button>
          </div>
        }
      >
        <div className="mb-3 grid max-w-xl grid-cols-3 gap-3">
          <NumField label="場地寬（左右）" value={W} min={100} suffix="cm" onChange={(v) => Number.isFinite(v) && v >= 100 && setLayout({ ...layout, widthCm: Math.min(3000, v) })} />
          <NumField label="場地深（前後）" value={H} min={100} suffix="cm" onChange={(v) => Number.isFinite(v) && v >= 100 && setLayout({ ...layout, depthCm: Math.min(3000, v) })} />
          <NumField label="最小走道寬" value={layout.aisleCm} min={30} suffix="cm" onChange={(v) => Number.isFinite(v) && v >= 30 && setLayout({ ...layout, aisleCm: v })} />
        </div>
        {confirm ? (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            {confirm === "suggest" ? `依 ${c.stations.length} 個工作站重新排列（每站一台機具，場地夠深會留用餐區）？目前的擺放會被取代。` : "移除場地上所有機具與桌位？"}
            <button
              className="btn-primary py-1"
              onClick={() => {
                if (confirm === "suggest") {
                  const r = suggestLayout(c.stations, W, H, layout.aisleCm);
                  setLayout(r.layout);
                  setNotice(r.overflow ? `有 ${r.overflow} 台機具沿牆放不下，先放在中間（紅框），請調整` : "已依工作站順序沿牆排列，可以再拖曳微調");
                } else commit([]);
                setSelectedId(null);
                setConfirm(null);
              }}
            >
              確定
            </button>
            <button className="btn-ghost py-1" onClick={() => setConfirm(null)}>
              取消
            </button>
          </div>
        ) : null}
        {notice ? (
          <div className="mb-3 rounded-xl bg-forest-50 px-3 py-2 text-sm text-forest-800" role="status">
            {notice}
          </div>
        ) : null}
        <div className="overflow-hidden rounded-xl border border-cream-200 bg-cream-50" tabIndex={0} onKeyDown={onKey} aria-label="平面圖：選取後可用方向鍵移動、R 旋轉、Delete 移除">
          <FloorPlan layout={view} stations={c.stations} selectedId={selectedId} badIds={badIds} warnIds={warnIds} svgRef={svgRef} onItemDown={onItemDown} onBgDown={() => setSelectedId(null)} onMove={onMove} onUp={onUp} />
        </div>
        <p className="mt-2 text-xs text-slate-500">每格 50 公分、深線每 1 公尺。拖曳移動機具，點選後可修改；電腦可用方向鍵微調、R 旋轉。彩色＝屬於工作站（左上角是站號），虛線＝一般設施，咖啡色＝桌位。</p>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section
          title={`流程工作站（${c.stations.length} 站）`}
          icon={<Workflow className="h-5 w-5" />}
          right={
            <button className="btn-ghost" onClick={addStation} disabled={c.stations.length >= 10}>
              <Plus className="h-4 w-4" /> 新增工作站
            </button>
          }
        >
          <p className="mb-2 text-xs text-slate-500">訂單依序經過這些站。每站的機具台數＝同時能做幾張單。</p>
          <ul className="space-y-2">
            {c.stations.map((s, j) => {
              const n = stationItems(layout, s.id).length;
              return (
                <li key={s.id} className="rounded-xl border border-cream-200 bg-cream-50 p-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: stationColor(j) }}>
                      {j + 1}
                    </span>
                    <input className="field h-9 min-w-0 flex-1 font-semibold" aria-label={`第 ${j + 1} 站名稱`} value={s.name} onChange={(e) => setStation(j, { name: e.target.value })} />
                    <StationIcon name={s.icon} className="h-5 w-5 shrink-0" color={stationColor(j)} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <select className="field h-8 w-auto py-0 text-sm" aria-label={`第 ${j + 1} 站圖示`} value={s.icon} onChange={(e) => setStation(j, { icon: e.target.value })}>
                      {STATION_ICONS.map((ic) => (
                        <option key={ic} value={ic}>
                          圖示：{ICON_LABELS[ic]}
                        </option>
                      ))}
                    </select>
                    <span className={`chip ${n ? "bg-white text-slate-700" : "bg-red-50 text-red-700"}`}>{n ? `${n} 台機具` : "還沒有機具"}</span>
                    <button
                      className="btn-ghost px-2 py-1 text-xs"
                      onClick={() => {
                        const spec = stationEquipment(s.icon);
                        addItem({ type: spec.key, name: `${s.name}・${spec.name}`, w: spec.w, d: spec.d, stationId: s.id });
                      }}
                    >
                      <Plus className="h-3 w-3" /> 放一台
                    </button>
                    <span className="flex-1" />
                    <button className="btn-ghost px-2 py-1" aria-label="往前移" onClick={() => moveStation(j, -1)} disabled={j === 0}>
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button className="btn-ghost px-2 py-1" aria-label="往後移" onClick={() => moveStation(j, 1)} disabled={j === c.stations.length - 1}>
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button className="btn-danger px-2 py-1" aria-label={`刪除第 ${j + 1} 站`} onClick={() => removeStation(j)} disabled={c.stations.length <= 1}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>

        {selected ? (
          <Section title="選取的機具" right={<button className="btn-ghost px-2 py-1 text-xs" onClick={() => setSelectedId(null)}>完成</button>}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-3">
                <TextField label="名稱" value={selected.name} onChange={(name) => updateItem(selected.id, { name })} />
              </div>
              <NumField label="寬" value={selected.w} min={10} suffix="cm" onChange={(w) => Number.isFinite(w) && w >= 10 && updateItem(selected.id, { w })} />
              <NumField label="深" value={selected.d} min={10} suffix="cm" onChange={(d) => Number.isFinite(d) && d >= 10 && updateItem(selected.id, { d })} />
              <NumField label="距左牆" value={Math.round(selected.x)} min={0} suffix="cm" onChange={(x) => Number.isFinite(x) && updateItem(selected.id, { x })} />
              <NumField label="距上牆" value={Math.round(selected.y)} min={0} suffix="cm" onChange={(y) => Number.isFinite(y) && updateItem(selected.id, { y })} />
              <label className="col-span-2 block">
                <span className="label">屬於工作站</span>
                {stationSelect(selected.stationId ?? "", (v) => updateItem(selected.id, { stationId: v || null }), "sel-station")}
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn-ghost" onClick={() => updateItem(selected.id, clampItem({ ...selected, rot: selected.rot === 90 ? 0 : 90 }))}>
                <RotateCw className="h-4 w-4" /> 旋轉 90°
              </button>
              <button className="btn-ghost" onClick={() => addItem({ type: selected.type, name: selected.name, w: selected.w, d: selected.d, stationId: selected.stationId })}>
                <Copy className="h-4 w-4" /> 複製一台
              </button>
              <button
                className="btn-danger"
                onClick={() => {
                  commit(layout.items.filter((it) => it.id !== selected.id));
                  setSelectedId(null);
                }}
              >
                <Trash2 className="h-4 w-4" /> 移除
              </button>
            </div>
          </Section>
        ) : (
          <Section title="新增機具與桌位">
            <label className="mb-3 block max-w-sm">
              <span className="label">新增的機具屬於</span>
              {stationSelect(addTo, setAddTo, "add-to")}
            </label>
            <div className="space-y-2">
              {GROUPS.map((g) => (
                <div key={g}>
                  <div className="mb-1 text-xs font-bold text-slate-500">{g}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {EQUIPMENT_LIBRARY.filter((e) => e.group === g).map((e) => (
                      <button
                        key={e.key}
                        className="chip border border-cream-200 bg-cream-50 py-1 text-slate-700 hover:border-forest-400"
                        onClick={() => addItem({ type: e.key, name: e.name, w: e.w, d: e.d, stationId: e.group === "用餐區" ? null : addTo || null })}
                      >
                        <Plus className="mr-0.5 h-3 w-3" />
                        {e.name}
                        <span className="num ml-1 font-normal text-slate-400">
                          {e.w}×{e.d}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-xl bg-cream-50 p-3">
              <div className="mb-2 text-sm font-bold text-forest-800">自訂尺寸</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="col-span-2">
                  <TextField label="名稱" value={custom.name} placeholder="例如：蒸櫃" onChange={(name) => setCustom({ ...custom, name })} />
                </div>
                <NumField label="寬" value={custom.w} min={10} suffix="cm" onChange={(w) => setCustom({ ...custom, w })} />
                <NumField label="深" value={custom.d} min={10} suffix="cm" onChange={(d) => setCustom({ ...custom, d })} />
              </div>
              <button
                className="btn-primary mt-2 w-full sm:w-auto"
                disabled={!custom.name.trim() || !(custom.w >= 10) || !(custom.d >= 10)}
                onClick={() => {
                  addItem({ type: "custom", name: custom.name.trim(), w: custom.w, d: custom.d, stationId: addTo || null });
                  setCustom({ ...custom, name: "" });
                }}
              >
                <Plus className="h-4 w-4" /> 放入場地
              </button>
            </div>
          </Section>
        )}
      </div>

      <Section title="配置檢查">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="場地面積" value={`${check.floorM2.toFixed(1)} ㎡`} />
          <Stat label="機具與桌位佔地" value={`${check.itemsM2.toFixed(1)} ㎡`} sub={`${items.length} 件`} />
          <Stat label="佔地比例" value={`${Math.round(check.coverage * 100)}%`} tone={check.coverage > 0.5 ? "warn" : "default"} sub="超過 50% 通常太擠" />
          <Stat label="內用桌位" value={`${check.tables} 張`} />
        </div>
        {check.issues.length ? (
          <ul className="mt-3 space-y-1 text-sm">
            {check.issues.slice(0, 10).map((x, i) => (
              <li key={i} className={x.kind === "narrow" ? "text-amber-700" : "text-red-600"}>
                {x.kind === "narrow" ? "⚠ " : "✕ "}
                {x.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-forest-700">✓ 沒有重疊、超出場地或過窄的走道。</p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={() => setConfirm("clear")}>
            清空場地
          </button>
        </div>
      </Section>

      <div className="flex justify-end">
        <button className="btn-primary px-5 py-2.5 text-base" onClick={onNext}>
          下一步：人員配置 <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

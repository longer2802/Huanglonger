/**
 * 步驟 1｜工作區規劃：場地大小、流程工作站、機具與桌位擺放、標示走道。
 * 屬於某站的機具台數＝那一站同時能處理的訂單數；桌位是內用送餐的目的地。
 */
import { ArrowDown, ArrowUp, ChevronRight, Copy, Download, LayoutGrid, Plus, RotateCw, Save, SquareDashed, Trash2, Undo2, Upload, Wand2, Workflow, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { EQUIPMENT_LIBRARY, checkLayout, defaultHeight, findSpec, footprint, itemId, rectOf, stationEquipment, stationItems, suggestLayout, type Aisle, type FloorLayout, type LayoutItem } from "../engine/layout";
import { STATION_ICONS, newStation } from "../engine/presets";
import type { ProjectConfig } from "../engine/types";
import { downloadText } from "../lib/store";
import { buildPlanSvg, parsePlanFile, type PlanFile } from "../lib/planfile";
import FloorPlan, { toPlan } from "./FloorPlan";
import { ICON_LABELS, NumField, Section, Segmented, Stat, StationIcon, TextField, stationColor } from "./ui";

interface Props {
  config: ProjectConfig;
  onChange: (c: ProjectConfig) => void;
  onNext: () => void;
  /** 暫時儲存：寫入這台裝置的瀏覽器，回傳是否成功 */
  onSave: () => boolean;
  savedAt: string | null;
}

type Sel = { kind: "item" | "aisle"; id: string } | null;
type Mode = "select" | "aisle";

const SNAP = 5;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;
const GROUPS = Array.from(new Set(EQUIPMENT_LIBRARY.map((e) => e.group)));
const MAX_HISTORY = 60;

export default function LayoutPage({ config: c, onChange, onNext, onSave, savedAt }: Props) {
  const layout = c.layout;
  const aisles = layout.aisles ?? [];
  const W = layout.widthCm;
  const H = layout.depthCm;
  const [sel, setSel] = useState<Sel>(null);
  const [mode, setMode] = useState<Mode>("select");
  const [draft, setDraft] = useState<FloorLayout | null>(null);
  const [drawing, setDrawing] = useState<{ x: number; y: number; w: number; d: number } | null>(null);
  const [confirm, setConfirm] = useState<"suggest" | "clear" | null>(null);
  const [pendingImport, setPendingImport] = useState<PlanFile | null>(null);
  const [addTo, setAddTo] = useState<string>("");
  const [adding, setAdding] = useState({ type: "bench", name: "工作台", w: 120, d: 60, h: 85 });
  const [dialog, setDialog] = useState<Sel>(null);
  const [aisleForm, setAisleForm] = useState({ w: 120, d: 300 });
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "bad" } | null>(null);
  const [history, setHistory] = useState<ProjectConfig[]>([]);
  const lastKey = useRef<{ key: string; t: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ kind: "item" | "aisle"; id: string; dx: number; dy: number; moved: boolean } | null>(null);
  const drawStart = useRef<{ x: number; y: number } | null>(null);

  const view = draft ?? layout;
  const check = useMemo(() => checkLayout(view), [view]);
  const badIds = new Set(check.issues.filter((x) => x.kind === "overlap" || x.kind === "outside").flatMap((x) => x.ids));
  const warnIds = new Set(check.issues.filter((x) => x.kind === "narrow" || x.kind === "aisle").flatMap((x) => x.ids));
  const selItem = sel?.kind === "item" ? view.items.find((it) => it.id === sel.id) ?? null : null;
  const selAisle = sel?.kind === "aisle" ? (view.aisles ?? []).find((a) => a.id === sel.id) ?? null : null;

  // ---- 修改＋回復上一動 ----
  /** 每次修改先記下目前狀態；同一個欄位連續打字（1.5 秒內）只記一次。 */
  const change = (next: ProjectConfig, key?: string) => {
    const now = Date.now();
    const same = key && lastKey.current?.key === key && now - lastKey.current.t < 1500;
    if (!same) setHistory((h) => [...h.slice(-(MAX_HISTORY - 1)), c]);
    lastKey.current = key ? { key, t: now } : null;
    onChange(next);
  };
  const setLayout = (l: FloorLayout, key?: string) => change({ ...c, layout: l }, key);
  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    lastKey.current = null;
    onChange(prev);
    setSel(null);
    setNotice({ text: "已回復上一動", tone: "ok" });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const updateItem = (id: string, patch: Partial<LayoutItem>, key?: string) => setLayout({ ...layout, items: layout.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) }, key);
  const updateAisle = (id: string, patch: Partial<Aisle>, key?: string) => setLayout({ ...layout, aisles: aisles.map((a) => (a.id === id ? { ...a, ...patch } : a)) }, key);
  const clampItem = (it: LayoutItem): LayoutItem => {
    const f = footprint(it);
    return { ...it, x: Math.min(Math.max(0, it.x), Math.max(0, W - f.w)), y: Math.min(Math.max(0, it.y), Math.max(0, H - f.h)) };
  };
  const clampAisle = (a: Aisle): Aisle => ({ ...a, x: Math.min(Math.max(0, a.x), Math.max(0, W - a.w)), y: Math.min(Math.max(0, a.y), Math.max(0, H - a.d)) });
  const freeSpot = (w: number, d: number) => {
    const rects = layout.items.map(rectOf);
    for (let y = 0; y + d <= H; y += 10) for (let x = 0; x + w <= W; x += 10) if (!rects.some((r) => x < r.x2 + 10 && x + w > r.x1 - 10 && y < r.y2 + 10 && y + d > r.y1 - 10)) return { x, y };
    return { x: Math.max(0, (W - w) / 2), y: Math.max(0, (H - d) / 2) };
  };
  const pickType = (type: string) => {
    if (type === "custom") return setAdding({ ...adding, type, name: "" });
    const spec = findSpec(type)!;
    setAdding({ type, name: spec.name, w: spec.w, d: spec.d, h: defaultHeight(type) });
    if (spec.group === "用餐區") setAddTo("");
  };
  const addItem = (base: Omit<LayoutItem, "id" | "x" | "y" | "rot">) => {
    const p = freeSpot(base.w, base.d);
    const it: LayoutItem = { ...base, id: itemId(), x: p.x, y: p.y, rot: 0 };
    setLayout({ ...layout, items: [...layout.items, it] });
    setSel({ kind: "item", id: it.id });
    setNotice({ text: `已放入「${it.name}」，拖曳到想要的位置`, tone: "ok" });
  };
  const addAisle = (rect: { x: number; y: number; w: number; d: number }) => {
    const a: Aisle = { id: itemId(), name: `走道${aisles.length + 1}`, x: rect.x, y: rect.y, w: rect.w, d: rect.d };
    setLayout({ ...layout, aisles: [...aisles, a] });
    setSel({ kind: "aisle", id: a.id });
    setNotice({ text: `已標示「${a.name}」（${a.w}×${a.d} 公分）`, tone: "ok" });
  };
  const removeSelected = () => {
    if (!sel) return;
    if (sel.kind === "item") setLayout({ ...layout, items: layout.items.filter((it) => it.id !== sel.id) });
    else setLayout({ ...layout, aisles: aisles.filter((a) => a.id !== sel.id) });
    setSel(null);
  };

  // ---- 拖曳移動、畫走道 ----
  const onItemDown = (e: ReactPointerEvent, it: LayoutItem) => {
    e.stopPropagation();
    const p = toPlan(svgRef.current, e);
    drag.current = { kind: "item", id: it.id, dx: p.x - it.x, dy: p.y - it.y, moved: false };
    setSel({ kind: "item", id: it.id });
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const onAisleDown = (e: ReactPointerEvent, a: Aisle) => {
    e.stopPropagation();
    const p = toPlan(svgRef.current, e);
    drag.current = { kind: "aisle", id: a.id, dx: p.x - a.x, dy: p.y - a.y, moved: false };
    setSel({ kind: "aisle", id: a.id });
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const onBgDown = (e: ReactPointerEvent) => {
    if (mode !== "aisle") {
      setSel(null);
      return;
    }
    const p = toPlan(svgRef.current, e);
    const start = { x: Math.min(W, Math.max(0, snap(p.x))), y: Math.min(H, Math.max(0, snap(p.y))) };
    drawStart.current = start;
    setDrawing({ ...start, w: 0, d: 0 });
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent) => {
    const p = toPlan(svgRef.current, e);
    if (drawStart.current) {
      const s = drawStart.current;
      const x2 = Math.min(W, Math.max(0, snap(p.x)));
      const y2 = Math.min(H, Math.max(0, snap(p.y)));
      setDrawing({ x: Math.min(s.x, x2), y: Math.min(s.y, y2), w: Math.abs(x2 - s.x), d: Math.abs(y2 - s.y) });
      return;
    }
    const dr = drag.current;
    if (!dr) return;
    dr.moved = true;
    const base = draft ?? layout;
    if (dr.kind === "item") setDraft({ ...base, items: base.items.map((it) => (it.id === dr.id ? clampItem({ ...it, x: snap(p.x - dr.dx), y: snap(p.y - dr.dy) }) : it)) });
    else setDraft({ ...base, aisles: (base.aisles ?? []).map((a) => (a.id === dr.id ? clampAisle({ ...a, x: snap(p.x - dr.dx), y: snap(p.y - dr.dy) }) : a)) });
  };
  const onUp = () => {
    if (drawStart.current) {
      drawStart.current = null;
      if (drawing && drawing.w >= 30 && drawing.d >= 30) addAisle(drawing);
      else if (drawing) setNotice({ text: "走道至少要 30×30 公分，請拖曳畫大一點", tone: "bad" });
      setDrawing(null);
      return;
    }
    // 點一下（沒有拖曳）就跳出編輯視窗
    if (drag.current && !drag.current.moved) setDialog({ kind: drag.current.kind, id: drag.current.id });
    if (drag.current?.moved && draft) setLayout(draft);
    drag.current = null;
    setDraft(null);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (!sel) return;
    const step = e.shiftKey ? 50 : SNAP;
    const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (delta[e.key]) {
      e.preventDefault();
      const [dx, dy] = delta[e.key];
      if (selItem) updateItem(selItem.id, clampItem({ ...selItem, x: selItem.x + dx, y: selItem.y + dy }), `move-${selItem.id}`);
      if (selAisle) updateAisle(selAisle.id, clampAisle({ ...selAisle, x: selAisle.x + dx, y: selAisle.y + dy }), `move-${selAisle.id}`);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeSelected();
    } else if (e.key.toLowerCase() === "r" && selItem) updateItem(selItem.id, clampItem({ ...selItem, rot: selItem.rot === 90 ? 0 : 90 }));
  };

  // ---- 工作站 ----
  const setStation = (j: number, patch: Partial<ProjectConfig["stations"][number]>, key?: string) => change({ ...c, stations: c.stations.map((s, k) => (k === j ? { ...s, ...patch } : s)) }, key);
  const moveStation = (j: number, d: -1 | 1) => {
    const k = j + d;
    if (k < 0 || k >= c.stations.length) return;
    const stations = [...c.stations];
    [stations[j], stations[k]] = [stations[k], stations[j]];
    change({ ...c, stations });
  };
  const removeStation = (j: number) => {
    if (c.stations.length <= 1) return;
    const id = c.stations[j].id;
    change({
      ...c,
      stations: c.stations.filter((_, k) => k !== j),
      layout: { ...layout, items: layout.items.map((it) => (it.stationId === id ? { ...it, stationId: null } : it)) },
      staff: c.staff.map((p) => ({ ...p, homeStationId: p.homeStationId === id ? null : p.homeStationId, supportStationIds: p.supportStationIds.filter((x) => x !== id) })),
    });
  };

  // ---- 儲存、下載、匯入 ----
  const save = () => setNotice(onSave() ? { text: "已暫時儲存在這台裝置。下次打開時會直接接著這張平面圖繼續。", tone: "ok" } : { text: "這個瀏覽器無法儲存（可能是無痕模式），請改用「下載平面圖」保存。", tone: "bad" });
  const download = () => {
    if (!svgRef.current) return;
    // 檔名用英數字：部分瀏覽器會把中文檔名換成「download」
    downloadText(`floor-plan-${W}x${H}-${new Date().toISOString().slice(0, 10)}.svg`, buildPlanSvg(svgRef.current, c.name, layout, c.stations), "image/svg+xml");
    setNotice({ text: "已下載平面圖。這個檔案可以直接看，之後也能用「匯入平面圖」原樣載回來。", tone: "ok" });
  };
  const readFile = async (f: File) => {
    try {
      setPendingImport(parsePlanFile(await f.text()));
      setNotice(null);
    } catch (e) {
      setNotice({ text: `匯入失敗：${e instanceof Error ? e.message : "檔案無法讀取"}`, tone: "bad" });
    }
  };
  /** 依工作站 ID、找不到再依名稱對應；mode="withStations" 則連同工作站名單一起換成檔案裡的。 */
  const applyImport = (how: "layoutOnly" | "withStations") => {
    const f = pendingImport!;
    let next: ProjectConfig;
    let lost = 0;
    if (how === "withStations" && f.stations.length) {
      const ids = new Set(f.stations.map((s) => s.id));
      next = {
        ...c,
        stations: f.stations,
        layout: f.layout,
        staff: c.staff.map((p) => ({ ...p, homeStationId: p.homeStationId && ids.has(p.homeStationId) ? p.homeStationId : null, supportStationIds: p.supportStationIds.filter((x) => ids.has(x)) })),
      };
    } else {
      const byId = new Set(c.stations.map((s) => s.id));
      const fileName = new Map(f.stations.map((s) => [s.id, s.name]));
      const items = f.layout.items.map((it) => {
        if (!it.stationId || byId.has(it.stationId)) return it;
        const match = c.stations.find((s) => s.name === fileName.get(it.stationId!));
        if (match) return { ...it, stationId: match.id };
        lost++;
        return { ...it, stationId: null };
      });
      next = { ...c, layout: { ...f.layout, items } };
    }
    change(next);
    setPendingImport(null);
    setSel(null);
    setNotice({ text: `已匯入「${f.name}」的平面圖${lost ? `；有 ${lost} 台機具找不到同名工作站，已改成「不屬於工作站」，請重新指定` : ""}。`, tone: lost ? "bad" : "ok" });
  };
  const importMismatch = pendingImport ? pendingImport.stations.map((s) => s.name).join("、") !== c.stations.map((s) => s.name).join("、") : false;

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
      <Section title={`場地 ${W} × ${H} 公分（${((W * H) / 10000).toFixed(1)} 平方公尺・約 ${((W * H) / 33058).toFixed(1)} 坪）`} icon={<LayoutGrid className="h-5 w-5" />}>
        {/* 工具列 */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button className="btn-ghost" onClick={undo} disabled={!history.length} title="回復到上一個動作（電腦也可按 Ctrl＋Z）">
            <Undo2 className="h-4 w-4" /> 回復上一動
          </button>
          <Segmented
            value={mode}
            onChange={(m) => {
              setMode(m);
              setSel(null);
              setNotice(m === "aisle" ? { text: "畫走道：在平面圖上按住拖曳，放開就完成一條走道。畫完按「選取／移動」回到一般模式。", tone: "ok" } : null);
            }}
            options={[
              { value: "select", label: "選取／移動" },
              { value: "aisle", label: "畫走道" },
            ]}
          />
          <span className="hidden flex-1 sm:block" />
          <button className="btn-ghost" onClick={save}>
            <Save className="h-4 w-4" /> 暫時儲存
          </button>
          <button className="btn-ghost" onClick={download}>
            <Download className="h-4 w-4" /> 下載平面圖
          </button>
          <button className="btn-ghost" onClick={() => fileRef.current?.click()}>
            <Upload className="h-4 w-4" /> 匯入平面圖
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".svg,.json,image/svg+xml,application/json"
            className="hidden"
            aria-label="選擇平面圖檔"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void readFile(f);
              e.target.value = "";
            }}
          />
          <button className="btn-ghost" onClick={() => setConfirm("suggest")}>
            <Wand2 className="h-4 w-4" /> 建議配置
          </button>
        </div>
        {savedAt ? <p className="-mt-1 mb-2 text-[11px] text-slate-400">上次暫時儲存：{new Date(savedAt).toLocaleString("zh-TW", { hour12: false })}（每次修改也會自動存在這台裝置）</p> : null}

        <div className="mb-3 grid max-w-xl grid-cols-3 gap-3">
          <NumField label="場地寬（左右）" value={W} min={100} suffix="cm" onChange={(v) => Number.isFinite(v) && v >= 100 && setLayout({ ...layout, widthCm: Math.min(3000, v) }, "room-w")} />
          <NumField label="場地深（前後）" value={H} min={100} suffix="cm" onChange={(v) => Number.isFinite(v) && v >= 100 && setLayout({ ...layout, depthCm: Math.min(3000, v) }, "room-d")} />
          <NumField label="最小走道寬" value={layout.aisleCm} min={30} suffix="cm" onChange={(v) => Number.isFinite(v) && v >= 30 && setLayout({ ...layout, aisleCm: v }, "room-a")} />
        </div>

        {pendingImport ? (
          <div className="mb-3 space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
            <p>
              要匯入「<b>{pendingImport.name}</b>」的平面圖嗎？場地 {pendingImport.layout.widthCm}×{pendingImport.layout.depthCm} 公分、{pendingImport.layout.items.length} 件機具與桌位、{pendingImport.layout.aisles?.length ?? 0} 條走道
              {pendingImport.savedAt ? `（${new Date(pendingImport.savedAt).toLocaleDateString("zh-TW")} 下載）` : ""}。目前的平面圖會被取代（可以按「回復上一動」還原）。
            </p>
            {importMismatch ? <p className="text-xs">檔案裡的工作站：{pendingImport.stations.map((s) => s.name).join("、") || "無"}；和目前的工作站不一樣。</p> : null}
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary py-1" onClick={() => applyImport("layoutOnly")}>
                匯入平面圖{importMismatch ? "（工作站依名稱對應）" : ""}
              </button>
              {importMismatch && pendingImport.stations.length ? (
                <button className="btn-ghost py-1" onClick={() => applyImport("withStations")}>
                  連同檔案裡的工作站一起匯入
                </button>
              ) : null}
              <button className="btn-ghost py-1" onClick={() => setPendingImport(null)}>
                取消
              </button>
            </div>
          </div>
        ) : null}
        {confirm ? (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            {confirm === "suggest" ? `依 ${c.stations.length} 個工作站重新排列（每站一台機具，場地夠深會留用餐區）？目前的擺放會被取代，可以按「回復上一動」還原。` : "移除場地上所有機具、桌位與走道？"}
            <button
              className="btn-primary py-1"
              onClick={() => {
                if (confirm === "suggest") {
                  const r = suggestLayout(c.stations, W, H, layout.aisleCm);
                  setLayout(r.layout);
                  setNotice(r.overflow ? { text: `有 ${r.overflow} 台機具沿牆放不下，先放在中間（紅框），請調整`, tone: "bad" } : { text: "已依工作站順序沿牆排列，可以再拖曳微調", tone: "ok" });
                } else setLayout({ ...layout, items: [], aisles: [] });
                setSel(null);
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
          <div className={`mb-3 rounded-xl px-3 py-2 text-sm ${notice.tone === "ok" ? "bg-forest-50 text-forest-800" : "bg-red-50 text-red-700"}`} role="status">
            {notice.text}
          </div>
        ) : null}

        <div className={`overflow-hidden rounded-xl border bg-cream-50 ${mode === "aisle" ? "border-sky-400 ring-2 ring-sky-200" : "border-cream-200"}`} tabIndex={0} onKeyDown={onKey} aria-label="平面圖：選取後可用方向鍵移動、R 旋轉、Delete 移除">
          <FloorPlan
            layout={view}
            stations={c.stations}
            selectedId={sel?.id ?? null}
            badIds={badIds}
            warnIds={warnIds}
            svgRef={svgRef}
            onItemDown={mode === "select" ? onItemDown : undefined}
            onAisleDown={mode === "select" ? onAisleDown : undefined}
            onBgDown={onBgDown}
            onMove={onMove}
            onUp={onUp}
            cursor={mode === "aisle" ? "crosshair" : undefined}
          >
            {({ fs }) =>
              drawing ? (
                <g pointerEvents="none">
                  <rect x={drawing.x} y={drawing.y} width={drawing.w} height={drawing.d} fill="#BFDBFE" fillOpacity="0.6" stroke="#2563EB" strokeWidth={fs / 5} strokeDasharray={`${fs / 1.2} ${fs / 2.5}`} />
                  <text x={drawing.x + drawing.w / 2} y={drawing.y + drawing.d / 2 + fs * 0.35} textAnchor="middle" fontSize={fs} fontWeight="800" fill="#1E3A8A" className="num">
                    {drawing.w}×{drawing.d}
                  </text>
                </g>
              ) : null
            }
          </FloorPlan>
        </div>
        {/* 新增機具設備：一列完成，其他設定收在下拉 */}
        <div className="mt-3 rounded-xl border border-cream-200 bg-cream-50 p-2.5">
          <div className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_6rem_auto]">
            <label className="col-span-4 block min-w-0 sm:col-span-1">
              <span className="label">新增機具設備</span>
              <select className="field" aria-label="選擇要新增的機具設備" value={adding.type} onChange={(e) => pickType(e.target.value)}>
                {GROUPS.map((g) => (
                  <optgroup key={g} label={g}>
                    {EQUIPMENT_LIBRARY.filter((e) => e.group === g).map((e) => (
                      <option key={e.key} value={e.key}>
                        {e.name}（{e.w}×{e.d}）
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value="custom">自訂機具…</option>
              </select>
            </label>
            <NumField label="寬（cm）" value={adding.w} min={10} onChange={(w) => setAdding({ ...adding, w })} />
            <NumField label="深（cm）" value={adding.d} min={10} onChange={(d) => setAdding({ ...adding, d })} />
            <NumField label="高（cm）" value={adding.h} min={1} onChange={(h) => setAdding({ ...adding, h })} />
            <button
              className="btn-primary h-10"
              disabled={!(adding.w >= 10) || !(adding.d >= 10) || (adding.type === "custom" && !adding.name.trim())}
              title={adding.type === "custom" && !adding.name.trim() ? "自訂機具請先在「更多設定」填名稱" : "放進場地，再拖到想要的位置"}
              onClick={() => {
                const table = findSpec(adding.type)?.group === "用餐區";
                addItem({ type: adding.type, name: adding.name.trim() || "自訂機具", w: adding.w, d: adding.d, h: adding.h, stationId: table ? null : addTo || null });
              }}
            >
              <Plus className="h-4 w-4" /> 新增
            </button>
          </div>
          <details className="mt-2" open={adding.type === "custom" || undefined}>
            <summary className="cursor-pointer select-none text-xs font-semibold text-forest-700">更多設定（名稱、屬於工作站、走道尺寸）</summary>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <TextField label="名稱" value={adding.name} placeholder="例如：蒸櫃" onChange={(name) => setAdding({ ...adding, name })} />
              <label className="block min-w-0">
                <span className="label">屬於工作站</span>
                {stationSelect(addTo, setAddTo, "add-to")}
              </label>
              <NumField label="走道寬（左右）" value={aisleForm.w} min={30} suffix="cm" onChange={(w) => setAisleForm({ ...aisleForm, w })} />
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <NumField label="走道長（前後）" value={aisleForm.d} min={30} suffix="cm" onChange={(d) => setAisleForm({ ...aisleForm, d })} />
                </div>
                <button className="btn-ghost h-10 shrink-0 px-2.5" disabled={!(aisleForm.w >= 30 && aisleForm.d >= 30)} onClick={() => addAisle(clampAisle({ id: "", name: "", x: snap((W - Math.min(aisleForm.w, W)) / 2), y: snap((H - Math.min(aisleForm.d, H)) / 2), w: Math.min(aisleForm.w, W), d: Math.min(aisleForm.d, H) }))}>
                  <SquareDashed className="h-4 w-4" /> 放入走道
                </button>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">點一下平面圖上的機具或走道就會跳出編輯視窗；拖曳可移動。每格 50 公分，彩色＝屬於工作站，咖啡色＝桌位，藍色斜線＝走道。</p>
          </details>
        </div>
      </Section>

      <div>
        <Section
          title={`流程工作站（${c.stations.length} 站）`}
          icon={<Workflow className="h-5 w-5" />}
          right={
            <button className="btn-ghost" onClick={() => c.stations.length < 10 && change({ ...c, stations: [...c.stations, newStation(c.stations.length)] })} disabled={c.stations.length >= 10}>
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
                  <div className="flex items-center gap-1.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: stationColor(j) }}>
                      {j + 1}
                    </span>
                    <StationIcon name={s.icon} className="h-5 w-5 shrink-0" color={stationColor(j)} aria-hidden />
                    <input className="field h-9 min-w-0 flex-1 font-semibold" aria-label={`第 ${j + 1} 站名稱`} value={s.name} onChange={(e) => setStation(j, { name: e.target.value }, `name-${s.id}`)} />
                    <select className="field h-9 shrink-0 px-1.5 text-sm" style={{ width: "5.75rem" }} aria-label={`第 ${j + 1} 站圖示`} value={s.icon} onChange={(e) => setStation(j, { icon: e.target.value })}>
                      {STATION_ICONS.map((ic) => (
                        <option key={ic} value={ic}>
                          {ICON_LABELS[ic]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className={`chip ${n ? "bg-white text-slate-700" : "bg-red-50 text-red-700"}`}>{n ? `${n} 台機具` : "還沒有機具"}</span>
                    <button
                      className="btn-ghost px-2 py-1 text-xs"
                      title={`在場地放一台「${s.name}」的機具`}
                      onClick={() => {
                        const spec = stationEquipment(s.icon);
                        addItem({ type: spec.key, name: `${s.name}・${spec.name}`, w: spec.w, d: spec.d, stationId: s.id });
                      }}
                    >
                      <Plus className="h-3 w-3" /> 新增
                    </button>
                    <span className="flex-1" />
                    <button className="btn-ghost px-2 py-1 text-xs" title="和上一站交換順序" onClick={() => moveStation(j, -1)} disabled={j === 0}>
                      <ArrowUp className="h-3.5 w-3.5" /> 上移
                    </button>
                    <button className="btn-ghost px-2 py-1 text-xs" title="和下一站交換順序" onClick={() => moveStation(j, 1)} disabled={j === c.stations.length - 1}>
                      <ArrowDown className="h-3.5 w-3.5" /> 下移
                    </button>
                    <button className="btn-danger px-2 py-1" aria-label={`刪除第 ${j + 1} 站`} title="刪除這一站" onClick={() => removeStation(j)} disabled={c.stations.length <= 1}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>

      </div>

      <Section title="配置檢查">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Stat label="場地面積" value={`${check.floorM2.toFixed(1)} ㎡`} sub={`約 ${((W * H) / 33058).toFixed(1)} 坪`} />
          <Stat label="機具與桌位佔地" value={`${check.itemsM2.toFixed(1)} ㎡`} sub={`${view.items.length} 件`} />
          <Stat label="佔地比例" value={`${Math.round(check.coverage * 100)}%`} tone={check.coverage > 0.5 ? "warn" : "default"} sub="超過 50% 通常太擠" />
          <Stat label="內用桌位" value={`${check.tables} 張`} />
          <Stat label="標示走道" value={`${aisles.length} 條`} sub={`${check.aisleM2.toFixed(1)} ㎡`} />
        </div>
        {check.issues.length ? (
          <ul className="mt-3 space-y-1 text-sm">
            {check.issues.slice(0, 10).map((x, i) => (
              <li key={i} className={x.kind === "narrow" || x.kind === "aisle" ? "text-amber-700" : "text-red-600"}>
                {x.kind === "narrow" || x.kind === "aisle" ? "⚠ " : "✕ "}
                {x.text}
              </li>
            ))}
            {check.issues.length > 10 ? <li className="text-slate-500">還有 {check.issues.length - 10} 項…</li> : null}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-forest-700">✓ 沒有重疊、超出場地、過窄或被佔用的走道。</p>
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

      {dialog ? (
        <EditDialog
          key={dialog.id}
          kind={dialog.kind}
          item={dialog.kind === "item" ? layout.items.find((it) => it.id === dialog.id) ?? null : null}
          aisle={dialog.kind === "aisle" ? aisles.find((a) => a.id === dialog.id) ?? null : null}
          stationSelect={stationSelect}
          onClose={() => {
            setDialog(null);
            setSel(null);
          }}
          onSaveItem={(it) => updateItem(it.id, clampItem(it))}
          onSaveAisle={(a) => updateAisle(a.id, clampAisle(a))}
          onCopy={(it) => addItem({ type: it.type, name: it.name, w: it.w, d: it.d, h: it.h, stationId: it.stationId })}
          onRemove={() => {
            if (dialog.kind === "item") setLayout({ ...layout, items: layout.items.filter((it) => it.id !== dialog.id) });
            else setLayout({ ...layout, aisles: aisles.filter((a) => a.id !== dialog.id) });
          }}
        />
      ) : null}
    </div>
  );
}

/** 點選機具或走道後跳出的編輯視窗：改好按「儲存」才套用。 */
function EditDialog({ kind, item, aisle, stationSelect, onClose, onSaveItem, onSaveAisle, onCopy, onRemove }: { kind: "item" | "aisle"; item: LayoutItem | null; aisle: Aisle | null; stationSelect: (v: string, on: (v: string) => void, id: string) => JSX.Element; onClose: () => void; onSaveItem: (it: LayoutItem) => void; onSaveAisle: (a: Aisle) => void; onCopy: (it: LayoutItem) => void; onRemove: () => void }) {
  const [it, setIt] = useState<LayoutItem | null>(item ? { ...item, h: item.h ?? defaultHeight(item.type) } : null);
  const [a, setA] = useState<Aisle | null>(aisle);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (!it && !a) return null;
  const valid = it ? it.w >= 10 && it.d >= 10 && !!it.name.trim() : a!.w >= 30 && a!.d >= 30;
  const save = () => {
    if (!valid) return;
    if (it) onSaveItem({ ...it, name: it.name.trim() });
    if (a) onSaveAisle(a);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={kind === "item" ? "編輯機具" : "編輯走道"} className="w-full max-w-md rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-forest-800">{kind === "item" ? "編輯機具設備" : "編輯走道"}</h2>
          <button className="btn-ghost px-2 py-1" aria-label="關閉" onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
        </div>
        {it ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-3">
                <TextField label="名稱" value={it.name} onChange={(name) => setIt({ ...it, name })} />
              </div>
              <NumField label="寬" value={it.w} min={10} suffix="cm" onChange={(w) => setIt({ ...it, w })} />
              <NumField label="深" value={it.d} min={10} suffix="cm" onChange={(d) => setIt({ ...it, d })} />
              <NumField label="高" value={it.h ?? 85} min={1} suffix="cm" onChange={(h) => setIt({ ...it, h })} />
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer select-none text-xs font-semibold text-forest-700">更多設定（屬於工作站、位置）</summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="col-span-2 block">
                  <span className="label">屬於工作站</span>
                  {stationSelect(it.stationId ?? "", (v) => setIt({ ...it, stationId: v || null }), "dlg-station")}
                </label>
                <NumField label="距左牆" value={Math.round(it.x)} min={0} suffix="cm" onChange={(x) => setIt({ ...it, x })} />
                <NumField label="距上牆" value={Math.round(it.y)} min={0} suffix="cm" onChange={(y) => setIt({ ...it, y })} />
              </div>
            </details>
          </>
        ) : a ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2">
                <TextField label="名稱" value={a.name} onChange={(name) => setA({ ...a, name })} />
              </div>
              <NumField label="寬（左右）" value={a.w} min={30} suffix="cm" onChange={(w) => setA({ ...a, w })} />
              <NumField label="長（前後）" value={a.d} min={30} suffix="cm" onChange={(d) => setA({ ...a, d })} />
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer select-none text-xs font-semibold text-forest-700">更多設定（位置）</summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <NumField label="距左牆" value={Math.round(a.x)} min={0} suffix="cm" onChange={(x) => setA({ ...a, x })} />
                <NumField label="距上牆" value={Math.round(a.y)} min={0} suffix="cm" onChange={(y) => setA({ ...a, y })} />
              </div>
            </details>
          </>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {it ? (
            <>
              <button className="btn-ghost px-2.5" onClick={() => setIt({ ...it, rot: it.rot === 90 ? 0 : 90 })} title="旋轉 90 度（按儲存後套用）">
                <RotateCw className="h-4 w-4" /> {it.rot === 90 ? "已轉 90°" : "旋轉"}
              </button>
              <button
                className="btn-ghost px-2.5"
                onClick={() => {
                  onCopy(it);
                  onClose();
                }}
              >
                <Copy className="h-4 w-4" /> 複製
              </button>
            </>
          ) : (
            <button className="btn-ghost px-2.5" onClick={() => a && setA({ ...a, w: a.d, d: a.w })}>
              <RotateCw className="h-4 w-4" /> 轉向
            </button>
          )}
          <button
            className="btn-danger px-2.5"
            onClick={() => {
              onRemove();
              onClose();
            }}
          >
            <Trash2 className="h-4 w-4" /> 移除
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="btn-ghost py-2.5" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary py-2.5" disabled={!valid} onClick={save}>
            儲存
          </button>
        </div>
      </div>
    </div>
  );
}

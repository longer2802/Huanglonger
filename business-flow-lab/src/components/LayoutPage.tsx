/**
 * 04 工作區規劃：設定場地長寬，擺放內建或自訂尺寸的機具，看重疊、走道與動線距離。
 * 手機、平板、電腦都可以用手指或滑鼠拖曳機具。
 */
import { Copy, Download, LayoutGrid, Plus, RotateCw, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { EQUIPMENT_LIBRARY, WALK_CM_PER_SEC, analyzeLayout, defaultLayout, footprint, itemId, rectOf, suggestLayout, suggestedMoveSec, type FloorLayout, type LayoutItem } from "../engine/layout";
import type { ProjectConfig } from "../engine/types";
import { downloadText } from "../lib/store";
import { STATION_COLORS } from "./Charts";
import { NumField, Section, Stat, TextField } from "./ui";

interface Props {
  config: ProjectConfig;
  onChange: (c: ProjectConfig) => void;
}

const SNAP = 5;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;
const GROUPS = Array.from(new Set(EQUIPMENT_LIBRARY.map((e) => e.group)));

export default function LayoutPage({ config: c, onChange }: Props) {
  const layout = c.layout;
  const setLayout = (l: FloorLayout | undefined) => onChange({ ...c, layout: l });

  if (!layout) return <LayoutSetup config={c} onCreate={setLayout} />;
  return <LayoutEditor config={c} layout={layout} setLayout={setLayout} onChange={onChange} />;
}

/** 第一次進來：先設定場地大小，選擇依工作站產生建議配置或從空白開始。 */
function LayoutSetup({ config: c, onCreate }: { config: ProjectConfig; onCreate: (l: FloorLayout) => void }) {
  const [w, setW] = useState(600);
  const [d, setD] = useState(400);
  const [aisle, setAisle] = useState(90);
  const ok = w >= 100 && d >= 100 && w <= 5000 && d <= 5000 && aisle >= 30;
  return (
    <Section title="設定場地大小" icon={<LayoutGrid className="h-5 w-5" />}>
      <p className="mb-3 text-sm text-slate-600">輸入店面或工作區的內部尺寸（公分）。之後可以隨時修改。</p>
      <div className="grid max-w-xl grid-cols-3 gap-3">
        <NumField label="場地寬（左右）" value={w} min={100} suffix="cm" onChange={setW} />
        <NumField label="場地深（前後）" value={d} min={100} suffix="cm" onChange={setD} />
        <NumField label="最小走道寬" value={aisle} min={30} suffix="cm" onChange={setAisle} />
      </div>
      <p className="mt-2 text-xs text-slate-500">
        面積 {ok ? ((w * d) / 10000).toFixed(1) : "—"} 平方公尺（約 {ok ? ((w * d) / 33058).toFixed(1) : "—"} 坪）。走道一般建議 90 公分以上，兩人錯身需 120 公分。
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-primary" disabled={!ok} onClick={() => onCreate(suggestLayout(c, w, d, aisle).layout)}>
          <Sparkles className="h-4 w-4" /> 依 {c.stations.length} 個工作站產生建議配置
        </button>
        <button className="btn-ghost" disabled={!ok} onClick={() => onCreate({ ...defaultLayout(), widthCm: w, depthCm: d, aisleCm: aisle })}>
          從空白場地開始
        </button>
      </div>
    </Section>
  );
}

function LayoutEditor({ config: c, layout, setLayout, onChange }: { config: ProjectConfig; layout: FloorLayout; setLayout: (l: FloorLayout | undefined) => void; onChange: (c: ProjectConfig) => void }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<LayoutItem[] | null>(null);
  const [confirm, setConfirm] = useState<"suggest" | "clear" | "reset" | null>(null);
  const [custom, setCustom] = useState({ name: "", w: 100, d: 60, stationId: "" });
  const [notice, setNotice] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);

  const items = draft ?? layout.items;
  const view = { ...layout, items };
  const metrics = useMemo(() => analyzeLayout(view, c), [view, c]);
  const badIds = new Set(metrics.issues.filter((x) => x.kind !== "narrow").flatMap((x) => x.ids));
  const narrowIds = new Set(metrics.issues.filter((x) => x.kind === "narrow").flatMap((x) => x.ids));
  const selected = items.find((it) => it.id === selectedId) ?? null;
  const stationIndex = (id: string | null) => c.stations.findIndex((s) => s.id === id);
  const colorOf = (it: LayoutItem) => {
    const j = stationIndex(it.stationId);
    return j >= 0 ? STATION_COLORS[j % STATION_COLORS.length] : "#64748B";
  };

  const W = layout.widthCm;
  const H = layout.depthCm;
  const M = Math.max(40, Math.round(Math.max(W, H) * 0.06));
  const fs = Math.max(10, Math.max(W, H) / 45);

  const commit = (next: LayoutItem[]) => setLayout({ ...layout, items: next });
  const updateItem = (id: string, patch: Partial<LayoutItem>) => commit(layout.items.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  const clampItem = (it: LayoutItem): LayoutItem => {
    const f = footprint(it);
    return { ...it, x: Math.min(Math.max(0, it.x), Math.max(0, W - f.w)), y: Math.min(Math.max(0, it.y), Math.max(0, H - f.h)) };
  };

  /** 找一個不和其他機具重疊的位置放新機具。 */
  const freeSpot = (w: number, d: number) => {
    const rects = layout.items.map(rectOf);
    for (let y = 0; y + d <= H; y += 10)
      for (let x = 0; x + w <= W; x += 10) if (!rects.some((r) => x < r.x2 && x + w > r.x1 && y < r.y2 && y + d > r.y1)) return { x, y };
    return { x: Math.max(0, (W - w) / 2), y: Math.max(0, (H - d) / 2) };
  };
  const addItem = (base: Omit<LayoutItem, "id" | "x" | "y" | "rot">) => {
    const p = freeSpot(base.w, base.d);
    const it: LayoutItem = { ...base, id: itemId(), x: p.x, y: p.y, rot: 0 };
    commit([...layout.items, it]);
    setSelectedId(it.id);
    setNotice(`已放入「${it.name}」，可以拖曳調整位置`);
  };

  const toCm = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };
  const onItemDown = (e: ReactPointerEvent, it: LayoutItem) => {
    e.stopPropagation();
    const p = toCm(e);
    drag.current = { id: it.id, dx: p.x - it.x, dy: p.y - it.y, moved: false };
    setSelectedId(it.id);
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent) => {
    const dr = drag.current;
    if (!dr) return;
    const p = toCm(e);
    const base = draft ?? layout.items;
    const next = base.map((it) => (it.id === dr.id ? clampItem({ ...it, x: snap(p.x - dr.dx), y: snap(p.y - dr.dy) }) : it));
    dr.moved = true;
    setDraft(next);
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
      const [dx, dy] = delta[e.key];
      updateItem(selected.id, clampItem({ ...selected, x: selected.x + dx, y: selected.y + dy }));
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      commit(layout.items.filter((it) => it.id !== selected.id));
      setSelectedId(null);
    } else if (e.key.toLowerCase() === "r") {
      updateItem(selected.id, clampItem({ ...selected, rot: selected.rot === 90 ? 0 : 90 }));
    }
  };

  const downloadSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(W + 2 * M));
    clone.setAttribute("height", String(H + 2 * M));
    downloadText(`floor-plan-${W}x${H}.svg`, `<?xml version="1.0" encoding="UTF-8"?>\n${clone.outerHTML}`, "image/svg+xml");
  };

  const applyMoveSec = () => {
    const stations = c.stations.map((s, j) => {
      const v = suggestedMoveSec(metrics, j);
      return v === null ? s : { ...s, moveSec: v };
    });
    onChange({ ...c, stations });
    setNotice("已把動線距離換算的移動秒數套用到模擬參數，請回到「數據參數設定」重新模擬");
  };

  return (
    <div className="space-y-4">
      <Section
        title={`場地 ${W} × ${H} 公分（${(W * H / 10000).toFixed(1)} 平方公尺・約 ${(W * H / 33058).toFixed(1)} 坪）`}
        icon={<LayoutGrid className="h-5 w-5" />}
        right={
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={() => setConfirm("suggest")}>
              <Wand2 className="h-4 w-4" /> 重新產生建議配置
            </button>
            <button className="btn-ghost" onClick={downloadSvg}>
              <Download className="h-4 w-4" /> 下載平面圖
            </button>
          </div>
        }
      >
        <div className="mb-3 grid max-w-xl grid-cols-3 gap-3">
          <NumField label="場地寬（左右）" value={W} min={100} suffix="cm" onChange={(v) => Number.isFinite(v) && v >= 100 && setLayout({ ...layout, widthCm: Math.min(5000, v) })} />
          <NumField label="場地深（前後）" value={H} min={100} suffix="cm" onChange={(v) => Number.isFinite(v) && v >= 100 && setLayout({ ...layout, depthCm: Math.min(5000, v) })} />
          <NumField label="最小走道寬" value={layout.aisleCm} min={30} suffix="cm" onChange={(v) => Number.isFinite(v) && v >= 30 && setLayout({ ...layout, aisleCm: v })} />
        </div>
        {confirm ? (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            {confirm === "suggest" ? `依 ${c.stations.length} 個工作站和設備數重新排列？目前的擺放會被取代。` : confirm === "clear" ? "移除場地上所有機具？" : "回到場地大小設定？目前的平面配置會被刪除。"}
            <button
              className="btn-primary py-1"
              onClick={() => {
                if (confirm === "suggest") {
                  const r = suggestLayout(c, W, H, layout.aisleCm);
                  setLayout(r.layout);
                  setNotice(r.overflow ? `有 ${r.overflow} 台機具沿牆放不下，先放在中間（紅框），請調整場地或手動移動` : "已依工作站順序沿牆排成 U 字型");
                } else if (confirm === "clear") commit([]);
                else setLayout(undefined);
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

        <div className="overflow-hidden rounded-xl border border-cream-200 bg-cream-50" tabIndex={0} onKeyDown={onKey} aria-label="平面圖。選取機具後可用方向鍵移動、R 旋轉、Delete 刪除">
          <svg
            ref={svgRef}
            viewBox={`${-M} ${-M} ${W + 2 * M} ${H + 2 * M}`}
            className="block h-auto w-full touch-none select-none"
            style={{ maxHeight: "70vh" }}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onPointerDown={() => setSelectedId(null)}
            role="img"
            aria-label={`工作區平面圖 ${W}×${H} 公分`}
          >
            <defs>
              <pattern id="grid10" width="50" height="50" patternUnits="userSpaceOnUse">
                <path d="M50 0H0V50" fill="none" stroke="#E5E0D2" strokeWidth={Math.max(0.5, fs / 20)} />
              </pattern>
              <marker id="flowArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="#1D4432" />
              </marker>
            </defs>
            <rect x={0} y={0} width={W} height={H} fill="#fff" />
            <rect x={0} y={0} width={W} height={H} fill="url(#grid10)" />
            {Array.from({ length: Math.floor(W / 100) + 1 }, (_, i) => i * 100).map((x) => (
              <line key={`vx${x}`} x1={x} x2={x} y1={0} y2={H} stroke="#D6CFBC" strokeWidth={Math.max(0.8, fs / 14)} />
            ))}
            {Array.from({ length: Math.floor(H / 100) + 1 }, (_, i) => i * 100).map((y) => (
              <line key={`hy${y}`} x1={0} x2={W} y1={y} y2={y} stroke="#D6CFBC" strokeWidth={Math.max(0.8, fs / 14)} />
            ))}
            <rect x={0} y={0} width={W} height={H} fill="none" stroke="#1D4432" strokeWidth={fs / 3} />
            <text x={W / 2} y={-M / 3} textAnchor="middle" fontSize={fs} fill="#1D4432" fontWeight="700">
              寬 {W} cm
            </text>
            <text x={-M / 3} y={H / 2} textAnchor="middle" fontSize={fs} fill="#1D4432" fontWeight="700" transform={`rotate(-90 ${-M / 3} ${H / 2})`}>
              深 {H} cm
            </text>

            {items.map((it) => {
              const f = footprint(it);
              const color = colorOf(it);
              const bad = badIds.has(it.id);
              const narrow = narrowIds.has(it.id);
              const isSel = it.id === selectedId;
              const j = stationIndex(it.stationId);
              const small = Math.min(f.w, f.h);
              const tfs = Math.min(fs, small / 3.2);
              const label = it.name.includes("・") ? it.name.split("・")[1] : it.name;
              return (
                <g key={it.id} onPointerDown={(e) => onItemDown(e, it)} style={{ cursor: "move" }} role="button" aria-label={`${it.name} ${it.w}×${it.d} 公分`}>
                  <rect x={it.x} y={it.y} width={f.w} height={f.h} rx={Math.min(6, small / 8)} fill={color} fillOpacity={isSel ? 0.32 : 0.18} stroke={bad ? "#DC2626" : narrow ? "#F59E0B" : color} strokeWidth={(isSel ? fs / 3.5 : fs / 6) * (bad ? 1.5 : 1)} strokeDasharray={isSel ? `${fs / 1.5} ${fs / 3}` : undefined} />
                  {j >= 0 ? (
                    <>
                      <circle cx={it.x + tfs * 0.9} cy={it.y + tfs * 0.9} r={tfs * 0.7} fill={color} />
                      <text x={it.x + tfs * 0.9} y={it.y + tfs * 1.15} textAnchor="middle" fontSize={tfs * 0.8} fontWeight="700" fill="#fff">
                        {j + 1}
                      </text>
                    </>
                  ) : null}
                  <text x={it.x + f.w / 2} y={it.y + f.h / 2} textAnchor="middle" fontSize={tfs} fontWeight="700" fill="#1F2937">
                    {label.length > Math.max(2, Math.floor(f.w / tfs)) ? label.slice(0, Math.max(2, Math.floor(f.w / tfs) - 1)) + "…" : label}
                  </text>
                  <text x={it.x + f.w / 2} y={it.y + f.h / 2 + tfs * 1.1} textAnchor="middle" fontSize={tfs * 0.75} fill="#475569" className="num">
                    {f.w}×{f.h}
                  </text>
                </g>
              );
            })}

            {/* 動線：工作站順序 */}
            {metrics.legs.map((l) => (
              <g key={`leg${l.from}`} pointerEvents="none">
                <line x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y} stroke="#1D4432" strokeWidth={fs / 5} strokeDasharray={`${fs / 1.2} ${fs / 2}`} markerEnd="url(#flowArrow)" opacity="0.75" />
                <text x={(l.a.x + l.b.x) / 2} y={(l.a.y + l.b.y) / 2 - fs / 3} textAnchor="middle" fontSize={fs * 0.8} fill="#1D4432" fontWeight="700" stroke="#fff" strokeWidth={fs / 5} paintOrder="stroke">
                  {(l.distanceCm / 100).toFixed(1)}m
                </text>
              </g>
            ))}
          </svg>
        </div>
        <p className="mt-2 text-xs text-slate-500">拖曳機具移動位置（每格 50 公分，深線每 1 公尺）。點選後可在下方修改尺寸、旋轉或刪除；電腦可用方向鍵微調、R 旋轉。虛線箭頭是工作站之間的動線。</p>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        {selected ? (
          <Section title="選取的機具" right={<button className="btn-ghost px-2 py-1 text-xs" onClick={() => setSelectedId(null)}>完成</button>}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-3">
                <TextField label="名稱" value={selected.name} onChange={(name) => updateItem(selected.id, { name })} />
              </div>
              <NumField label="寬" value={selected.w} min={10} suffix="cm" onChange={(w) => Number.isFinite(w) && w >= 10 && updateItem(selected.id, { w })} />
              <NumField label="深" value={selected.d} min={10} suffix="cm" onChange={(d) => Number.isFinite(d) && d >= 10 && updateItem(selected.id, { d })} />
              <label className="block">
                <span className="label">屬於工作站</span>
                <select className="field" value={selected.stationId ?? ""} onChange={(e) => updateItem(selected.id, { stationId: e.target.value || null })}>
                  <option value="">不屬於工作站</option>
                  {c.stations.map((s, j) => (
                    <option key={s.id} value={s.id}>
                      {j + 1}. {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <NumField label="距左牆" value={Math.round(selected.x)} min={0} suffix="cm" onChange={(x) => Number.isFinite(x) && updateItem(selected.id, { x })} />
              <NumField label="距上牆" value={Math.round(selected.y)} min={0} suffix="cm" onChange={(y) => Number.isFinite(y) && updateItem(selected.id, { y })} />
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
          <Section title="新增機具">
            <p className="mb-2 text-xs text-slate-500">點一下就放進場地（尺寸是常見規格，放好後可以改）。</p>
            <div className="space-y-2">
              {GROUPS.map((g) => (
                <div key={g}>
                  <div className="mb-1 text-xs font-bold text-slate-500">{g}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {EQUIPMENT_LIBRARY.filter((e) => e.group === g).map((e) => (
                      <button key={e.key} className="chip border border-cream-200 bg-cream-50 py-1 text-slate-700 hover:border-forest-400" onClick={() => addItem({ type: e.key, name: e.name, w: e.w, d: e.d, stationId: null })}>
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
              <div className="mb-2 text-sm font-bold text-forest-800">自訂機具尺寸</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="col-span-2">
                  <TextField label="名稱" value={custom.name} placeholder="例如：蒸櫃" onChange={(name) => setCustom({ ...custom, name })} />
                </div>
                <NumField label="寬" value={custom.w} min={10} suffix="cm" onChange={(w) => setCustom({ ...custom, w })} />
                <NumField label="深" value={custom.d} min={10} suffix="cm" onChange={(d) => setCustom({ ...custom, d })} />
                <label className="col-span-2 block">
                  <span className="label">屬於工作站</span>
                  <select className="field" value={custom.stationId} onChange={(e) => setCustom({ ...custom, stationId: e.target.value })}>
                    <option value="">不屬於工作站</option>
                    {c.stations.map((s, j) => (
                      <option key={s.id} value={s.id}>
                        {j + 1}. {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="col-span-2 flex items-end">
                  <button
                    className="btn-primary w-full"
                    disabled={!custom.name.trim() || !(custom.w >= 10) || !(custom.d >= 10)}
                    onClick={() => {
                      addItem({ type: "custom", name: custom.name.trim(), w: custom.w, d: custom.d, stationId: custom.stationId || null });
                      setCustom({ ...custom, name: "" });
                    }}
                  >
                    <Plus className="h-4 w-4" /> 放入場地
                  </button>
                </div>
              </div>
            </div>
          </Section>
        )}

        <Section title="配置檢查">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="場地面積" value={`${metrics.floorM2.toFixed(1)} ㎡`} />
            <Stat label="機具佔地" value={`${metrics.itemsM2.toFixed(1)} ㎡`} sub={`${items.length} 台`} />
            <Stat label="佔地比例" value={`${Math.round(metrics.coverage * 100)}%`} tone={metrics.coverage > 0.5 ? "warn" : "default"} sub="超過 50% 通常太擠" />
            <Stat label="動線總長" value={`${(metrics.totalFlowCm / 100).toFixed(1)} m`} sub="各站中心直線距離" />
          </div>
          {metrics.issues.length ? (
            <ul className="mt-3 space-y-1 text-sm">
              {metrics.issues.slice(0, 12).map((x, i) => (
                <li key={i} className={x.kind === "narrow" ? "text-amber-700" : "text-red-600"}>
                  {x.kind === "narrow" ? "⚠ " : "✕ "}
                  {x.text}
                </li>
              ))}
              {metrics.issues.length > 12 ? <li className="text-slate-500">還有 {metrics.issues.length - 12} 項…</li> : null}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-forest-700">✓ 沒有重疊、超出場地或過窄的走道。</p>
          )}

          <h3 className="mb-1 mt-4 text-sm font-bold text-forest-800">動線換算移動時間</h3>
          <p className="mb-2 text-xs text-slate-500">以每秒走 1 公尺估算（直線距離，未計轉彎）。沒有放機具的工作站不計算。</p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="py-1">從 → 到</th>
                  <th className="text-right">距離</th>
                  <th className="text-right">建議移動</th>
                  <th className="text-right">目前設定</th>
                </tr>
              </thead>
              <tbody>
                {c.stations.slice(0, -1).map((s, j) => {
                  const leg = metrics.legs.find((l) => l.from === j);
                  return (
                    <tr key={s.id} className="border-t border-cream-200">
                      <td className="py-1">
                        {j + 1}. {s.name} → {j + 2}. {c.stations[j + 1].name}
                      </td>
                      <td className="num text-right">{leg ? `${(leg.distanceCm / 100).toFixed(1)} m` : "—"}</td>
                      <td className="num text-right">{leg ? `${Math.round(leg.distanceCm / WALK_CM_PER_SEC)} 秒` : "—"}</td>
                      <td className="num text-right">{s.moveSec} 秒</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-primary" disabled={!metrics.legs.length} onClick={applyMoveSec}>
              套用到模擬的移動時間
            </button>
            <button className="btn-ghost" onClick={() => setConfirm("clear")}>
              清空場地
            </button>
            <button className="btn-ghost" onClick={() => setConfirm("reset")}>
              重新設定場地
            </button>
          </div>
        </Section>
      </div>
    </div>
  );
}

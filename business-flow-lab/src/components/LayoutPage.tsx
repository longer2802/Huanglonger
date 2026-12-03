/**
 * 步驟 1｜工作區規劃：場地大小、流程工作站、機具與桌位擺放、標示走道。
 * 屬於某站的機具台數＝那一站同時能處理的訂單數；桌位是內用送餐的目的地。
 */
import { ArrowDown, ArrowUp, BringToFront, ChevronRight, Minus, SendToBack, Copy, Download, LayoutGrid, DoorOpen, FlipHorizontal2, Lock, LockOpen, MousePointer2, Plus, RotateCw, Ruler, Save, SquareDashed, Trash2, Undo2, Upload, Wand2, Workflow, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { EQUIPMENT_LIBRARY, FIXTURE_LIBRARY, checkLayout, fixtureKind, defaultHeight, findSpec, footprint, itemId, rectOf, rotateItemInPlace, rotateLayoutCW, stationEquipment, stationItems, suggestLayout, isSeat, isTable, isPlatform, layerOf, itemStationIds, withStation, withoutStation, type Aisle, type FloorLayout, type LayoutItem } from "../engine/layout";
import { STATION_ICONS, newStation } from "../engine/presets";
import type { ProjectConfig } from "../engine/types";
import { downloadText } from "../lib/store";
import { buildPlanSvg, parsePlanFile, type PlanFile } from "../lib/planfile";
import FloorPlan, { toPlan } from "./FloorPlan";
import { ICON_LABELS, IconButton, NumField, Section, Stat, StationIcon, TextField, stationColor } from "./ui";

interface Props {
  config: ProjectConfig;
  onChange: (c: ProjectConfig) => void;
  onNext: () => void;
  /** 暫時儲存：寫入這台裝置的瀏覽器，回傳是否成功 */
  onSave: () => boolean;
  savedAt: string | null;
}

type Sel = { kind: "item" | "aisle" | "fixture"; id: string } | null;
type Mode = "select" | "aisle" | "measure";
type Measure = { a: { x: number; y: number }; b: { x: number; y: number } };

const SNAP = 5;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;
const GROUPS = Array.from(new Set(EQUIPMENT_LIBRARY.map((e) => e.group)));
const FX_GROUPS = Array.from(new Set(FIXTURE_LIBRARY.map((e) => e.group)));
const MAX_HISTORY = 60;
/** 量測長度顯示：整數就不帶小數，手動輸入 123.5 這種會顯示一位小數 */
const fmtLen = (v: number) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));

export default function LayoutPage({ config: c, onChange, onNext, onSave, savedAt }: Props) {
  const layout = c.layout;
  const aisles = layout.aisles ?? [];
  const fixtures = layout.fixtures ?? [];
  const W = layout.widthCm;
  const locked = !!layout.sizeLocked;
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
  const [fitout, setFitout] = useState({ type: "fx-door", w: 90, d: 10 });
  const [showFitout, setShowFitout] = useState(false);
  const fitoutRef = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "bad" } | null>(null);
  const [history, setHistory] = useState<ProjectConfig[]>([]);
  const lastKey = useRef<{ key: string; t: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ kind: "item" | "aisle" | "fixture"; id: string; dx: number; dy: number; moved: boolean } | null>(null);
  const drawStart = useRef<{ x: number; y: number } | null>(null);
  /** 拖曳場地邊框調整大小；用開始時的座標換算，避免畫面縮放造成越拉越大 */
  const resizing = useRef<{ edge: "right" | "bottom" | "corner"; inv: DOMMatrix } | null>(null);
  const [measures, setMeasures] = useState<Measure[]>([]);
  const [measuring, setMeasuring] = useState<Measure | null>(null);
  /** 正在手動輸入長度的量測（索引） */
  const [editMeasure, setEditMeasure] = useState<number | null>(null);

  const view = draft ?? layout;
  const check = useMemo(() => checkLayout(view), [view]);
  const badIds = new Set(check.issues.filter((x) => x.kind === "overlap" || x.kind === "outside").flatMap((x) => x.ids));
  const warnIds = new Set(check.issues.filter((x) => x.kind === "narrow" || x.kind === "aisle" || x.kind === "door").flatMap((x) => x.ids));
  const selItem = sel?.kind === "item" ? view.items.find((it) => it.id === sel.id) ?? null : sel?.kind === "fixture" ? (view.fixtures ?? []).find((f) => f.id === sel.id) ?? null : null;
  const selAisle = sel?.kind === "aisle" ? (view.aisles ?? []).find((a) => a.id === sel.id) ?? null : null;
  const selected = selItem ?? selAisle;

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
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement)?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey && !typing) {
        e.preventDefault();
        undo();
      }
      // Delete（或 Backspace）直接刪除選取中的機具／走道，編輯視窗開著時也可以
      if ((e.key === "Delete" || e.key === "Backspace") && !typing) {
        const target = dialog ?? sel;
        if (!target) return;
        e.preventDefault();
        deleteTarget(target);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const updateItem = (id: string, patch: Partial<LayoutItem>, key?: string) =>
    setLayout({ ...layout, items: layout.items.map((it) => (it.id === id ? { ...it, ...patch } : it)), fixtures: fixtures.map((f) => (f.id === id ? { ...f, ...patch } : f)) }, key);
  const updateAisle = (id: string, patch: Partial<Aisle>, key?: string) => setLayout({ ...layout, aisles: aisles.map((a) => (a.id === id ? { ...a, ...patch } : a)) }, key);
  /** 機具限制在場地內；裝修（門窗、隔間、燈）可以超出場地 2 公尺，例如往外開的門 */
  const clampItem = (it: LayoutItem): LayoutItem => {
    const f = footprint(it);
    const out = it.type.startsWith("fx-") ? 200 : 0;
    return { ...it, x: Math.min(Math.max(-out, it.x), Math.max(-out, W - f.w + out)), y: Math.min(Math.max(-out, it.y), Math.max(-out, H - f.h + out)) };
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
  const addFixture = (base: { type: string; name: string; w: number; d: number }) => {
    const k = fixtureKind(base.type);
    // 門窗預設放在下方牆面中間（大門通常在前面），其他放場地中央
    const p = k === "door" || k === "window" ? { x: snap((W - base.w) / 2), y: H - base.d } : { x: snap((W - base.w) / 2), y: snap((H - base.d) / 2) };
    const f: LayoutItem = { ...base, id: itemId(), x: p.x, y: p.y, rot: 0, stationId: null };
    setLayout({ ...layout, fixtures: [...fixtures, f] });
    setSel({ kind: "fixture", id: f.id });
    setShowFitout(true);
    setNotice({ text: `已放入「${f.name}」，拖曳到想要的位置`, tone: "ok" });
  };
  const addAisle = (rect: { x: number; y: number; w: number; d: number }) => {
    const a: Aisle = { id: itemId(), name: `走道${aisles.length + 1}`, x: rect.x, y: rect.y, w: rect.w, d: rect.d };
    setLayout({ ...layout, aisles: [...aisles, a] });
    setSel({ kind: "aisle", id: a.id });
    setNotice({ text: `已標示「${a.name}」（${a.w}×${a.d} 公分）`, tone: "ok" });
  };
  /** 從某一站移除機具：只有這站用就刪掉機具，和別站共用就只取消這站。 */
  const removeFromStation = (it: LayoutItem, stationId: string) => {
    const ids = itemStationIds(it);
    if (ids.length <= 1) return deleteTarget({ kind: "item", id: it.id });
    const st = c.stations.find((x) => x.id === stationId)?.name ?? "";
    const rest = ids.filter((x) => x !== stationId).map((x) => c.stations.find((y) => y.id === x)?.name ?? "").join("、");
    setLayout({ ...layout, items: layout.items.map((x) => (x.id === it.id ? withoutStation(x, stationId) : x)) });
    setNotice({ text: `「${it.name}」不再給「${st}」用，仍由「${rest}」使用`, tone: "ok" });
  };
  const deleteTarget = (t: NonNullable<Sel>) => {
    const name = t.kind === "item" ? layout.items.find((it) => it.id === t.id)?.name : t.kind === "fixture" ? fixtures.find((f) => f.id === t.id)?.name : aisles.find((a) => a.id === t.id)?.name;
    if (t.kind === "item") setLayout({ ...layout, items: layout.items.filter((it) => it.id !== t.id) });
    else if (t.kind === "fixture") setLayout({ ...layout, fixtures: fixtures.filter((f) => f.id !== t.id) });
    else setLayout({ ...layout, aisles: aisles.filter((a) => a.id !== t.id) });
    setSel(null);
    setDialog(null);
    setNotice({ text: `已刪除「${name ?? ""}」（按「回復上一動」可以救回來）`, tone: "ok" });
  };

  // ---- 拖曳移動、畫走道 ----
  const onItemDown = (e: ReactPointerEvent, it: LayoutItem) => {
    e.stopPropagation();
    const p = toPlan(svgRef.current, e);
    drag.current = { kind: "item", id: it.id, dx: p.x - it.x, dy: p.y - it.y, moved: false };
    setSel({ kind: "item", id: it.id });
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const onFixtureDown = (e: ReactPointerEvent, f: LayoutItem) => {
    e.stopPropagation();
    const p = toPlan(svgRef.current, e);
    drag.current = { kind: "fixture", id: f.id, dx: p.x - f.x, dy: p.y - f.y, moved: false };
    setSel({ kind: "fixture", id: f.id });
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const onAisleDown = (e: ReactPointerEvent, a: Aisle) => {
    e.stopPropagation();
    const p = toPlan(svgRef.current, e);
    drag.current = { kind: "aisle", id: a.id, dx: p.x - a.x, dy: p.y - a.y, moved: false };
    setSel({ kind: "aisle", id: a.id });
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  /** 量尺寸的端點：靠近機具、走道或牆的邊（15 公分內）就貼上去，否則對齊 5 公分格。 */
  const snapMeasure = (p: { x: number; y: number }, from?: { x: number; y: number }) => {
    const xs = [0, W, ...layout.items.flatMap((it) => { const r = rectOf(it); return [r.x1, r.x2]; }), ...aisles.flatMap((a) => [a.x, a.x + a.w])];
    const ys = [0, H, ...layout.items.flatMap((it) => { const r = rectOf(it); return [r.y1, r.y2]; }), ...aisles.flatMap((a) => [a.y, a.y + a.d])];
    const near = (v: number, list: number[]) => {
      const e = list.reduce((best, x) => (Math.abs(x - v) < Math.abs(best - v) ? x : best), list[0]);
      return Math.abs(e - v) <= 15 ? e : snap(v);
    };
    let x = near(p.x, xs);
    let y = near(p.y, ys);
    // 幾乎水平或垂直時拉直
    if (from) {
      if (Math.abs(y - from.y) <= Math.abs(x - from.x) * 0.09) y = from.y;
      else if (Math.abs(x - from.x) <= Math.abs(y - from.y) * 0.09) x = from.x;
    }
    return { x: Math.min(W, Math.max(0, x)), y: Math.min(H, Math.max(0, y)) };
  };
  /** 旋轉選取中的機具（以中心為軸）；沒有選取時才旋轉整個場地 */
  const rotateSelected = (deg: 90 | 180 = 90) => {
    if (!selItem) return;
    updateItem(selItem.id, clampItem(rotateItemInPlace(selItem, deg)));
    setNotice({ text: `「${selItem.name}」已轉 ${deg}°（目前 ${(selItem.rot + deg) % 360}°）`, tone: "ok" });
  };
  /** 重疊時調整上下層：移到最上層／最下層。 */
  const layerSelected = (dir: 1 | -1) => {
    if (!selItem) return;
    const others = layout.items.filter((x) => x.id !== selItem.id).map(layerOf);
    const layer = dir > 0 ? Math.max(0, ...others) + 1 : Math.min(-1, ...others) - 1;
    updateItem(selItem.id, { layer });
    setNotice({ text: `「${selItem.name}」已移到${dir > 0 ? "最上層（重疊時會蓋在上面）" : "最下層"}`, tone: "ok" });
  };
  const mirrorSelected = () => {
    if (!selItem) return;
    updateItem(selItem.id, { flip: !selItem.flip });
    setNotice({ text: `「${selItem.name}」已${selItem.flip ? "取消" : ""}鏡像${["fx-door", "fx-door2"].includes(selItem.type) ? "（門的鉸鏈換到另一邊）" : "（一般機具左右對稱，平面圖外觀不變）"}`, tone: "ok" });
  };
  const rotatePlan = () => {
    setLayout(rotateLayoutCW(layout));
    setMeasures([]);
    setSel(null);
    setNotice({ text: `場地已順時針轉 90°，現在是 ${H}×${W} 公分（可以按「回復上一動」轉回來）`, tone: "ok" });
  };
  const onBgDown = (e: ReactPointerEvent) => {
    if (mode === "measure") {
      const a = snapMeasure(toPlan(svgRef.current, e));
      setMeasuring({ a, b: a });
      svgRef.current?.setPointerCapture(e.pointerId);
      return;
    }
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
  const onResizeDown = (e: ReactPointerEvent, edge: "right" | "bottom" | "corner") => {
    e.stopPropagation();
    const svg = svgRef.current;
    if (!svg) return;
    resizing.current = { edge, inv: svg.getScreenCTM()!.inverse() };
    setSel(null);
    svg.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent) => {
    if (resizing.current) {
      const { edge, inv } = resizing.current;
      const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
      const clamp = (v: number) => Math.min(3000, Math.max(100, Math.round(v / 10) * 10));
      setDraft({ ...layout, widthCm: edge === "bottom" ? W : clamp(q.x), depthCm: edge === "right" ? H : clamp(q.y) });
      return;
    }
    const p = toPlan(svgRef.current, e);
    if (measuring) {
      setMeasuring({ a: measuring.a, b: snapMeasure(p, measuring.a) });
      return;
    }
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
    else if (dr.kind === "fixture") setDraft({ ...base, fixtures: (base.fixtures ?? []).map((f) => (f.id === dr.id ? clampItem({ ...f, x: snap(p.x - dr.dx), y: snap(p.y - dr.dy) }) : f)) });
    else setDraft({ ...base, aisles: (base.aisles ?? []).map((a) => (a.id === dr.id ? clampAisle({ ...a, x: snap(p.x - dr.dx), y: snap(p.y - dr.dy) }) : a)) });
  };
  const onUp = () => {
    if (resizing.current) {
      resizing.current = null;
      if (draft && (draft.widthCm !== W || draft.depthCm !== H)) {
        setLayout(draft);
        setNotice({ text: `場地改成 ${draft.widthCm}×${draft.depthCm} 公分`, tone: "ok" });
      }
      setDraft(null);
      return;
    }
    if (measuring) {
      const len = Math.hypot(measuring.b.x - measuring.a.x, measuring.b.y - measuring.a.y);
      if (len >= 5) setMeasures((m) => [...m.slice(-19), measuring]);
      setMeasuring(null);
      return;
    }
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
    } else if (e.key.toLowerCase() === "r" && selItem) rotateSelected(e.shiftKey ? 180 : 90);
    else if (e.key.toLowerCase() === "m" && selItem) mirrorSelected();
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
      layout: { ...layout, items: layout.items.map((it) => (itemStationIds(it).includes(id) ? withoutStation(it, id) : it)) },
      staff: c.staff.map((p) => ({ ...p, homeStationId: p.homeStationId === id ? null : p.homeStationId, supportStationIds: p.supportStationIds.filter((x) => x !== id) })),
    });
  };

  // ---- 儲存、下載、匯入 ----
  const save = () => setNotice(onSave() ? { text: "已暫時儲存在這台裝置。下次打開時會直接接著這張平面圖繼續。", tone: "ok" } : { text: "這個瀏覽器無法儲存（可能是無痕模式），請改用「下載平面圖」保存。", tone: "bad" });
  const download = async () => {
    if (!svgRef.current) return;
    // 檔名用英數字：部分瀏覽器會把中文檔名換成「download」
    const r = await downloadText(`floor-plan-${W}x${H}-${new Date().toISOString().slice(0, 10)}.svg`, buildPlanSvg(svgRef.current, c.name, layout, c.stations), "image/svg+xml");
    setNotice(
      r === "saved"
        ? { text: "已下載平面圖（iPhone／iPad 在「檔案」App 的下載項目）。這個檔案可以直接看，之後也能用「匯入平面圖」原樣載回來。", tone: "ok" }
        : r === "declined"
          ? { text: "已取消下載。", tone: "bad" }
          : { text: "這個畫面無法下載檔案。請改在瀏覽器（Safari、Chrome）或電腦上打開再下載。", tone: "bad" },
    );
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
      const mapId = (id: string) => (byId.has(id) ? id : c.stations.find((s) => s.name === fileName.get(id))?.id ?? null);
      const items = f.layout.items.map((it) => {
        const ids = itemStationIds(it);
        if (!ids.length) return it;
        const mapped = ids.map(mapId).filter((x): x is string => !!x);
        if (!mapped.length) lost++;
        return { ...it, stationId: mapped[0] ?? null, shareStationIds: mapped.length > 1 ? Array.from(new Set(mapped.slice(1))) : undefined };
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
      <Section title={`場地 ${W} × ${H} 公分（約 ${((W * H) / 33058).toFixed(1)} 坪）`} icon={<LayoutGrid className="h-5 w-5" />}>
        {/* 工具列：只放圖示，按住（或滑鼠停留）才顯示名稱 */}
        <div className="mb-3 flex flex-wrap items-center gap-1 sm:gap-1.5" role="toolbar" aria-label="工作區工具列">
          <IconButton label="回復上一動" onClick={undo} disabled={!history.length}>
            <Undo2 className="h-5 w-5" />
          </IconButton>
          <span className="mx-0.5 hidden h-6 w-px bg-cream-200 sm:block" aria-hidden />
          <span role="radiogroup" aria-label="編輯模式" className="inline-flex gap-1 sm:gap-1.5">
            {(
              [
                ["select", "選取／移動", <MousePointer2 key="i" className="h-5 w-5" />],
                ["aisle", "畫走道", <SquareDashed key="i" className="h-5 w-5" />],
                ["measure", "量尺寸", <Ruler key="i" className="h-5 w-5" />],
              ] as const
            ).map(([m, label, icon]) => (
              <IconButton
                key={m}
                label={label}
                role="radio"
                active={mode === m}
                onClick={() => {
                  setMode(m);
                  setSel(null);
                  setNotice(
                    m === "aisle"
                      ? { text: "畫走道：在平面圖上按住拖曳，放開就完成一條走道。畫完按箭頭（選取／移動）回到一般模式。", tone: "ok" }
                      : m === "measure"
                        ? { text: "量尺寸：從一點按住拖到另一點，就會顯示距離。靠近機具或牆邊會自動貼齊，接近水平或垂直會自動拉直。", tone: "ok" }
                        : null,
                  );
                }}
              >
                {icon}
              </IconButton>
            ))}
          </span>
          <span className="mx-0.5 hidden h-6 w-px bg-cream-200 sm:block" aria-hidden />
          <IconButton label={selItem ? `旋轉「${selItem.name}」` : "旋轉場地"} onClick={selItem ? () => rotateSelected(90) : rotatePlan}>
            <RotateCw className="h-5 w-5" />
          </IconButton>
          <IconButton label="建議配置" onClick={() => setConfirm("suggest")}>
            <Wand2 className="h-5 w-5" />
          </IconButton>
          <span className="mx-0.5 hidden h-6 w-px bg-cream-200 sm:block" aria-hidden />
          <IconButton label="暫時儲存" onClick={save} tone="primary">
            <Save className="h-5 w-5" />
          </IconButton>
          <IconButton label="下載平面圖" onClick={download}>
            <Download className="h-5 w-5" />
          </IconButton>
          <IconButton label="匯入平面圖" onClick={() => fileRef.current?.click()}>
            <Upload className="h-5 w-5" />
          </IconButton>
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
          <span className="ml-1 hidden text-[11px] text-slate-400 sm:inline">按住或停在圖示上可看名稱</span>
        </div>
        {savedAt ? <p className="-mt-1 mb-2 text-[11px] text-slate-400">上次暫時儲存：{new Date(savedAt).toLocaleString("zh-TW", { hour12: false })}（每次修改也會自動存在這台裝置）</p> : null}

        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-3">
          <div className="grid w-full min-w-0 grid-cols-3 gap-3 sm:max-w-xl">
            <SizeField label="場地寬（左右）" value={W} min={100} max={3000} disabled={locked} onCommit={(v) => setLayout({ ...layout, widthCm: v }, "room-w")} />
            <SizeField label="場地深（前後）" value={H} min={100} max={3000} disabled={locked} onCommit={(v) => setLayout({ ...layout, depthCm: v }, "room-d")} />
            <SizeField label="最小走道寬" value={layout.aisleCm} min={30} max={300} onCommit={(v) => setLayout({ ...layout, aisleCm: v }, "room-a")} />
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex">
          <button
            className={`btn h-10 w-full shrink-0 border sm:w-auto ${locked ? "border-forest-600 bg-forest-600 text-white hover:bg-forest-700" : "border-slate-300 bg-white text-slate-700 hover:bg-cream-50"}`}
            aria-pressed={locked}
            title={locked ? "按一下解除鎖定，才能再改場地寬深" : "鎖定場地寬深，避免不小心改到"}
            onClick={() => {
              setLayout({ ...layout, sizeLocked: !locked });
              setNotice({ text: locked ? "已解除場地尺寸鎖定，可以修改寬深或拖曳邊框" : `場地尺寸已鎖定在 ${W}×${H} 公分（欄位與邊框把手已停用）`, tone: "ok" });
            }}
          >
            {locked ? <Lock className="h-4 w-4" /> : <LockOpen className="h-4 w-4" />}
            {locked ? "尺寸已鎖定" : "鎖定尺寸"}
          </button>
          <button
            className={`btn h-10 w-full shrink-0 border sm:w-auto ${showFitout ? "border-amber-500 bg-amber-50 text-amber-800" : "border-slate-300 bg-white text-slate-700 hover:bg-cream-50"}`}
            aria-pressed={showFitout}
            title="門窗、隔間、燈具等裝修配置"
            onClick={() => {
              const next = !showFitout;
              setShowFitout(next);
              if (next) window.setTimeout(() => fitoutRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
            }}
          >
            <DoorOpen className="h-4 w-4" /> 裝修配置
          </button>
          </div>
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
                  setLayout({ ...r.layout, sizeLocked: layout.sizeLocked, fixtures: layout.fixtures });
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

        {/* 選取列：固定高度，選不選取平面圖都不會跳動；按鈕多時可左右滑 */}
        <div className="mb-2 flex h-11 items-center gap-2 overflow-x-auto whitespace-nowrap rounded-xl border border-forest-200 bg-forest-50 px-3 text-sm">
          {selected && mode === "select" && !dialog ? (
            <>
              <span className="min-w-[4rem] max-w-[10rem] shrink truncate">
                <span className="hidden sm:inline">已選取</span>「<b>{selected.name}</b>」
              </span>
              {selItem ? (
                <>
                  <button className="btn-ghost shrink-0 px-2 py-1 text-xs" title="轉 90 度" onClick={() => rotateSelected(90)}>
                    <RotateCw className="h-3.5 w-3.5" /> 90°
                  </button>
                  <button className="btn-ghost shrink-0 px-2 py-1 text-xs" title="轉 180 度（門會改成往另一邊開）" onClick={() => rotateSelected(180)}>
                    180°
                  </button>
                  <button className={`btn-ghost shrink-0 px-2 py-1 text-xs ${selItem.flip ? "border-forest-600 text-forest-700" : ""}`} title="左右鏡像（門的鉸鏈換邊）" aria-pressed={!!selItem.flip} onClick={mirrorSelected}>
                    <FlipHorizontal2 className="h-3.5 w-3.5" /> 鏡像
                  </button>
                  {sel?.kind === "item" ? (
                    <>
                      <button className="btn-ghost shrink-0 px-2 py-1 text-xs" title="重疊時蓋在最上面" onClick={() => layerSelected(1)}>
                        <BringToFront className="h-3.5 w-3.5" /> 上層
                      </button>
                      <button className="btn-ghost shrink-0 px-2 py-1 text-xs" title="重疊時壓到最下面" onClick={() => layerSelected(-1)}>
                        <SendToBack className="h-3.5 w-3.5" /> 下層
                      </button>
                    </>
                  ) : null}
                </>
              ) : null}
              <button className="btn-ghost shrink-0 px-2 py-1 text-xs" onClick={() => setDialog(sel)}>
                編輯
              </button>
              <button className="btn-danger shrink-0 px-2 py-1 text-xs" onClick={() => sel && deleteTarget(sel)}>
                <Trash2 className="h-3.5 w-3.5" /> 刪除
              </button>
              <span className="hidden shrink-0 text-xs text-slate-500 xl:inline">電腦：Delete 刪除、R 轉 90°、Shift+R 轉 180°、M 鏡像</span>
            </>
          ) : (
            <span className="truncate text-xs text-slate-500">點一下機具、門窗或走道就能選取，這裡會出現旋轉、鏡像、上下層、編輯、刪除。</span>
          )}
        </div>
        <div className={`overflow-hidden rounded-xl border bg-cream-50 ${mode === "aisle" ? "border-sky-400 ring-2 ring-sky-200" : mode === "measure" ? "border-pink-400 ring-2 ring-pink-200" : "border-cream-200"}`} tabIndex={0} onKeyDown={onKey} aria-label="平面圖：選取後可用方向鍵移動、R 旋轉、Delete 移除">
          <FloorPlan
            layout={view}
            stations={c.stations}
            selectedId={sel?.id ?? null}
            badIds={badIds}
            warnIds={warnIds}
            svgRef={svgRef}
            onItemDown={mode === "select" ? onItemDown : undefined}
            onAisleDown={mode === "select" ? onAisleDown : undefined}
            onFixtureDown={mode === "select" ? onFixtureDown : undefined}
            onBgDown={onBgDown}
            onMove={onMove}
            onUp={onUp}
            cursor={mode !== "select" ? "crosshair" : undefined}
          >
            {({ fs }) => (
              <>
                {mode === "select" && !locked
                  ? (
                      [
                        ["right", view.widthCm, view.depthCm / 2, "ew-resize"],
                        ["bottom", view.widthCm / 2, view.depthCm, "ns-resize"],
                        ["corner", view.widthCm, view.depthCm, "nwse-resize"],
                      ] as const
                    ).map(([edge, x, y, cur]) => (
                      <g key={edge} data-noexport="" onPointerDown={(e) => onResizeDown(e, edge)} style={{ cursor: cur }} role="button" aria-label={edge === "right" ? "拖曳調整場地寬" : edge === "bottom" ? "拖曳調整場地深" : "拖曳調整場地寬和深"}>
                        <circle cx={x} cy={y} r={fs * 1.6} fill="transparent" />
                        <rect x={x - fs * 0.55} y={y - fs * 0.55} width={fs * 1.1} height={fs * 1.1} rx={fs * 0.25} fill="#fff" stroke="#1D4432" strokeWidth={fs / 6} />
                        <path d={edge === "right" ? `M${x - fs * 0.25} ${y}h${fs * 0.5}` : edge === "bottom" ? `M${x} ${y - fs * 0.25}v${fs * 0.5}` : `M${x - fs * 0.25} ${y - fs * 0.25}l${fs * 0.5} ${fs * 0.5}`} stroke="#1D4432" strokeWidth={fs / 7} />
                      </g>
                    ))
                  : null}
                {draft && (draft.widthCm !== W || draft.depthCm !== H) ? (
                  <text x={view.widthCm / 2} y={view.depthCm / 2} textAnchor="middle" fontSize={fs * 1.6} fontWeight="800" fill="#1D4432" stroke="#fff" strokeWidth={fs / 4} paintOrder="stroke" pointerEvents="none" className="num">
                    {view.widthCm} × {view.depthCm} cm
                  </text>
                ) : null}
                {[...measures, ...(measuring ? [measuring] : [])].map((m, k) => {
                  const dx = m.b.x - m.a.x;
                  const dy = m.b.y - m.a.y;
                  const len = Math.hypot(dx, dy);
                  if (len < 1) return null;
                  const mx = (m.a.x + m.b.x) / 2;
                  const my = (m.a.y + m.b.y) / 2;
                  const no = k < measures.length ? `${k + 1}｜` : "";
                  // 有明顯斜度才顯示橫、直分量
                  const slanted = Math.min(Math.abs(dx), Math.abs(dy)) / len > 0.1;
                  const label = `${no}${fmtLen(len)} cm` + (slanted ? `（橫 ${Math.round(Math.abs(dx))}・直 ${Math.round(Math.abs(dy))}）` : "");
                  // 細明體、字小一點：寬度依字數估算
                  const mfs = fs * 0.7;
                  const tw = label.length * mfs * 0.6 + mfs;
                  const th = mfs * 1.6;
                  // 標籤放在量測線旁邊（往場地內側），不蓋住線
                  let nx = -dy / len;
                  let ny = dx / len;
                  const cxr = view.widthCm / 2;
                  const cyr = view.depthCm / 2;
                  if ((cxr - mx) * nx + (cyr - my) * ny < 0) {
                    nx = -nx;
                    ny = -ny;
                  }
                  const gap = fs * 0.3;
                  const off = Math.abs(nx) * (tw / 2 + gap) + Math.abs(ny) * (th / 2 + gap);
                  const Mx = Math.max(40, Math.round(Math.max(view.widthCm, view.depthCm) * 0.06));
                  const lx = Math.min(view.widthCm + Mx - tw / 2, Math.max(-Mx + tw / 2, mx + nx * off));
                  const ly = Math.min(view.depthCm + Mx - th / 2, Math.max(-Mx + th / 2, my + ny * off));
                  const tick = fs * 0.5;
                  const ux = dx / len;
                  const uy = dy / len;
                  return (
                    <g key={`m${k}`} data-noexport="" aria-label={`量測 ${fmtLen(len)} 公分`}>
                      <line x1={m.a.x} y1={m.a.y} x2={m.b.x} y2={m.b.y} stroke="#DB2777" strokeWidth={fs / 6} pointerEvents="none" />
                      {/* 兩端短垂直線（尺寸標註樣式） */}
                      {[m.a, m.b].map((q, i) => (
                        <line key={i} x1={q.x - uy * tick} y1={q.y + ux * tick} x2={q.x + uy * tick} y2={q.y - ux * tick} stroke="#DB2777" strokeWidth={fs / 6} />
                      ))}
                      <circle cx={m.a.x} cy={m.a.y} r={fs / 4} fill="#DB2777" />
                      <circle cx={m.b.x} cy={m.b.y} r={fs / 4} fill="#DB2777" />
                      {/* 點數字可以手動輸入精準長度（量測中的那條不能點） */}
                      <g
                        role={k < measures.length ? "button" : undefined}
                        aria-label={k < measures.length ? `修改第 ${k + 1} 條量測長度` : undefined}
                        style={{ cursor: k < measures.length ? "pointer" : undefined }}
                        pointerEvents={k < measures.length ? "all" : "none"}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => k < measures.length && setEditMeasure(k)}
                      >
                      <rect x={lx - tw / 2} y={ly - th / 2} width={tw} height={th} rx={mfs * 0.3} fill="#fff" fillOpacity="0.92" stroke="#DB2777" strokeWidth={fs / 16} />
                      <text x={lx} y={ly + mfs * 0.36} textAnchor="middle" fontSize={mfs} fontWeight="600" fill="#831843" fontFamily="'PMingLiU','MingLiU','新細明體','細明體','Songti TC','Noto Serif TC',serif" style={{ fontVariantNumeric: "tabular-nums" }}>
                        {label}
                      </text>
                      </g>
                    </g>
                  );
                })}
                {drawing ? (
                <g pointerEvents="none">
                  <rect x={drawing.x} y={drawing.y} width={drawing.w} height={drawing.d} fill="#BFDBFE" fillOpacity="0.6" stroke="#2563EB" strokeWidth={fs / 5} strokeDasharray={`${fs / 1.2} ${fs / 2.5}`} />
                  <text x={drawing.x + drawing.w / 2} y={drawing.y + drawing.d / 2 + fs * 0.35} textAnchor="middle" fontSize={fs} fontWeight="800" fill="#1E3A8A" className="num">
                    {drawing.w}×{drawing.d}
                  </text>
                </g>
                ) : null}
              </>
            )}
          </FloorPlan>
        </div>
        {measures.length ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-pink-800">
            <Ruler className="h-4 w-4" />
            {measures.map((m, k) => (
              <span key={k} className="chip gap-1 border border-pink-200 bg-pink-50 py-1 text-pink-800">
                <button title="點一下輸入精準長度" aria-label={`修改第 ${k + 1} 條量測長度（目前 ${Math.round(Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y))} 公分）`} onClick={() => setEditMeasure(k)}>
                  <b className="num">{k + 1}</b>｜<span className="underline decoration-dotted underline-offset-2">{fmtLen(Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y))} cm</span>
                </button>
                <button aria-label={`刪除第 ${k + 1} 條量測`} title="只刪除這一條" className="ml-0.5 text-pink-400 hover:text-red-600" onClick={() => setMeasures((ms) => ms.filter((_, i) => i !== k))}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
            {measures.length > 1 ? (
              <button className="text-xs font-semibold underline" onClick={() => setMeasures([])}>
                全部清除
              </button>
            ) : null}
            <span className="text-slate-400">（量測線只顯示在畫面上，不會存檔）</span>
          </div>
        ) : null}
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
            <div className="mt-2 grid grid-cols-2 gap-2 sm:max-w-md">
              <TextField label="名稱" value={adding.name} placeholder="例如：蒸櫃" onChange={(name) => setAdding({ ...adding, name })} />
              <label className="block min-w-0">
                <span className="label">屬於工作站</span>
                {stationSelect(addTo, setAddTo, "add-to")}
              </label>
            </div>
            <div className="mt-2 grid grid-cols-[1fr_1fr_auto] items-end gap-2 sm:max-w-md">
              <NumField label="走道寬（cm）" value={aisleForm.w} min={30} onChange={(w) => setAisleForm({ ...aisleForm, w })} />
              <NumField label="走道長（cm）" value={aisleForm.d} min={30} onChange={(d) => setAisleForm({ ...aisleForm, d })} />
              <button className="btn-ghost h-10 px-2.5" disabled={!(aisleForm.w >= 30 && aisleForm.d >= 30)} onClick={() => addAisle(clampAisle({ id: "", name: "", x: snap((W - Math.min(aisleForm.w, W)) / 2), y: snap((H - Math.min(aisleForm.d, H)) / 2), w: Math.min(aisleForm.w, W), d: Math.min(aisleForm.d, H) }))}>
                <SquareDashed className="h-4 w-4" /> 放入走道
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">點一下平面圖上的機具或走道就會跳出編輯視窗；拖曳可移動。每格 50 公分，彩色＝屬於工作站，咖啡色＝桌位，藍色斜線＝走道。</p>
          </details>
        </div>
        {showFitout ? (
          <div ref={fitoutRef} className="mt-3 rounded-xl border border-amber-200 bg-amber-50/60 p-2.5">
            <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_auto]">
              <label className="col-span-3 block min-w-0 sm:col-span-1">
                <span className="label">新增裝修配置</span>
                <select
                  className="field"
                  aria-label="選擇要新增的裝修配置"
                  value={fitout.type}
                  onChange={(e) => {
                    const spec = FIXTURE_LIBRARY.find((x) => x.key === e.target.value)!;
                    setFitout({ type: spec.key, w: spec.w, d: spec.d });
                  }}
                >
                  {FX_GROUPS.map((g) => (
                    <optgroup key={g} label={g}>
                      {FIXTURE_LIBRARY.filter((e) => e.group === g).map((e) => (
                        <option key={e.key} value={e.key}>
                          {e.name}（{e.w}×{e.d}）
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              <NumField label={fixtureKind(fitout.type) === "light" ? "直徑（cm）" : "長度（cm）"} value={fitout.w} min={5} onChange={(w) => setFitout({ ...fitout, w })} />
              <NumField label={fixtureKind(fitout.type) === "light" ? "燈寬（cm）" : "厚度（cm）"} value={fitout.d} min={2} onChange={(d) => setFitout({ ...fitout, d })} />
              <button
                className="btn h-10 border border-amber-600 bg-amber-600 text-white hover:bg-amber-700"
                disabled={!(fitout.w >= 5) || !(fitout.d >= 2)}
                onClick={() => addFixture({ type: fitout.type, name: FIXTURE_LIBRARY.find((x) => x.key === fitout.type)!.name, w: fitout.w, d: fitout.d })}
              >
                <Plus className="h-4 w-4" /> 新增
              </button>
            </div>
            {fixtures.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {fixtures.map((f) => (
                  <span key={f.id} className={`chip gap-1 border py-1 ${sel?.id === f.id ? "border-amber-600 bg-white text-amber-900" : "border-amber-200 bg-white text-slate-700"}`}>
                    <button onClick={() => setDialog({ kind: "fixture", id: f.id })} title="編輯">
                      {f.name} <span className="num font-normal text-slate-400">{f.w}×{f.d}</span>
                    </button>
                    <button aria-label={`刪除 ${f.name}`} className="text-slate-400 hover:text-red-600" onClick={() => deleteTarget({ kind: "fixture", id: f.id })}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-[11px] text-amber-900/70">門窗可以拖到任何位置、用旋轉鈕轉向；隔間牆、柱子會擋住人員走路，模擬時會繞過；門與燈只做標示。</p>
            )}
          </div>
        ) : null}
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
          <p className="mb-2 text-xs text-slate-500">訂單依序經過這些站。每站的「操作機具」就是人員要走去作業的機台，台數＝同時能做幾張單。同一台機具可以給好幾站<b>共用</b>（同一時間只能一站在用，另一站要等）；冰箱、水槽等沒指定的機具只是擺設。</p>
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
                  <div className="mt-2 flex flex-wrap items-center gap-1">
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
                    <button
                      className="btn-ghost px-2 py-1 text-xs"
                      title={`從場地移除「${s.name}」最後一台機具`}
                      disabled={!n}
                      onClick={() => {
                        const its = stationItems(layout, s.id);
                        const last = its[its.length - 1];
                        if (last) removeFromStation(last, s.id);
                      }}
                    >
                      <Minus className="h-3 w-3" /> 減少
                    </button>
                    <span className="flex-1" />
                    <button className="btn-ghost px-1.5 py-1 text-xs" title="和上一站交換順序" onClick={() => moveStation(j, -1)} disabled={j === 0}>
                      <ArrowUp className="h-3.5 w-3.5" /> 上移
                    </button>
                    <button className="btn-ghost px-1.5 py-1 text-xs" title="和下一站交換順序" onClick={() => moveStation(j, 1)} disabled={j === c.stations.length - 1}>
                      <ArrowDown className="h-3.5 w-3.5" /> 下移
                    </button>
                    <button className="btn-danger px-2 py-1" aria-label={`刪除第 ${j + 1} 站`} title="刪除這一站" onClick={() => removeStation(j)} disabled={c.stations.length <= 1}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1 text-xs">
                    <span className="text-slate-500">操作機具：</span>
                    {stationItems(layout, s.id).map((it) => {
                      const shared = itemStationIds(it).filter((x) => x !== s.id).map((x) => c.stations.findIndex((y) => y.id === x)).filter((k) => k >= 0);
                      return (
                        <span key={it.id} className={`inline-flex items-center overflow-hidden rounded-full border ${sel?.kind === "item" && sel.id === it.id ? "border-forest-600 bg-forest-50" : "border-slate-300 bg-white"}`}>
                          <button className="flex items-center gap-1 py-0.5 pl-2 pr-1 font-semibold text-slate-700" title="在平面圖選取這台機具" onClick={() => setSel({ kind: "item", id: it.id })}>
                            {it.name}
                            {shared.length ? (
                              <span className="flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 text-[10px] font-bold text-amber-800" title={`和 ${shared.map((k) => c.stations[k].name).join("、")} 共用`}>
                                共用
                                {shared.map((k) => (
                                  <span key={k} className="flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] text-white" style={{ background: stationColor(k) }}>
                                    {k + 1}
                                  </span>
                                ))}
                              </span>
                            ) : null}
                          </button>
                          <button
                            className="px-1.5 py-0.5 text-slate-400 hover:text-red-600"
                            aria-label={shared.length ? `${s.name}不再使用 ${it.name}` : `刪除機具 ${it.name}`}
                            title={shared.length ? "這站不再使用（機具保留給共用的站）" : "刪除這台機具"}
                            onClick={() => removeFromStation(it, s.id)}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      );
                    })}
                    {(() => {
                      const others = layout.items.filter((it) => !itemStationIds(it).includes(s.id) && !isTable(it) && !isSeat(it));
                      return others.length ? (
                        <select
                          className="field h-7 w-auto max-w-[12rem] px-1.5 py-0 text-xs"
                          aria-label={`指定現有機具給第 ${j + 1} 站`}
                          value=""
                          onChange={(e) => {
                            const it = layout.items.find((x) => x.id === e.target.value);
                            if (!it) return;
                            const from = itemStationIds(it).map((x) => c.stations.find((y) => y.id === x)?.name).filter(Boolean);
                            setLayout({ ...layout, items: layout.items.map((x) => (x.id === it.id ? withStation(x, s.id) : x)) });
                            setNotice({ text: from.length ? `「${it.name}」現在由「${from.join("、")}」和「${s.name}」共用（同一時間只能一站在用）` : `「${it.name}」改由「${s.name}」使用`, tone: "ok" });
                          }}
                        >
                          <option value="">＋ 指定／共用現有機具…</option>
                          {others.map((it) => {
                            const from = itemStationIds(it).map((x) => c.stations.find((y) => y.id === x)?.name).filter(Boolean);
                            return (
                              <option key={it.id} value={it.id}>
                                {it.name}
                                {from.length ? `（和${from.join("、")}共用）` : "（未指定）"}
                              </option>
                            );
                          })}
                        </select>
                      ) : null;
                    })()}
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>

      </div>

      <Section title="配置檢查">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="場地面積" value={`${check.floorM2.toFixed(1)} ㎡`} sub={`約 ${((W * H) / 33058).toFixed(1)} 坪`} />
          <Stat label="機具與桌位佔地" value={`${check.itemsM2.toFixed(1)} ㎡`} sub={`${view.items.length} 件`} />
          <Stat label="佔地比例" value={`${Math.round(check.coverage * 100)}%`} tone={check.coverage > 0.5 ? "warn" : "default"} sub="超過 50% 通常太擠" />
          <Stat label="內用桌位" value={`${check.tables} 張`} />
          <Stat label="標示走道" value={`${aisles.length} 條`} sub={`${check.aisleM2.toFixed(1)} ㎡`} />
          <Stat label="裝修配置" value={`${check.fixtures} 件`} sub={`門窗 ${fixtures.filter((f) => ["door", "window"].includes(fixtureKind(f.type))).length}・隔間 ${fixtures.filter((f) => fixtureKind(f.type) === "wall").length}・燈 ${fixtures.filter((f) => fixtureKind(f.type) === "light").length}`} />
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

      {editMeasure !== null && measures[editMeasure] ? (
        <MeasureDialog
          index={editMeasure}
          m={measures[editMeasure]}
          onClose={() => setEditMeasure(null)}
          onApply={(nm) => {
            setMeasures((ms) => ms.map((x, i) => (i === editMeasure ? nm : x)));
            setEditMeasure(null);
          }}
        />
      ) : null}
      {dialog ? (
        <EditDialog
          key={dialog.id}
          kind={dialog.kind}
          item={dialog.kind === "item" ? layout.items.find((it) => it.id === dialog.id) ?? null : dialog.kind === "fixture" ? fixtures.find((f) => f.id === dialog.id) ?? null : null}
          aisle={dialog.kind === "aisle" ? aisles.find((a) => a.id === dialog.id) ?? null : null}
          stationSelect={stationSelect}
          stations={c.stations}
          onClose={() => setDialog(null)}
          onSaveItem={(it) => updateItem(it.id, clampItem(it))}
          onSaveAisle={(a) => updateAisle(a.id, clampAisle(a))}
          onCopy={(it) => (dialog.kind === "fixture" ? addFixture({ type: it.type, name: it.name, w: it.w, d: it.d }) : addItem({ type: it.type, name: it.name, w: it.w, d: it.d, h: it.h, stationId: it.stationId }))}
          onRemove={() => deleteTarget(dialog)}
        />
      ) : null}
    </div>
  );
}

/** 點選機具或走道後跳出的編輯視窗：改好按「儲存」才套用。 */
function EditDialog({ kind, item, aisle, stationSelect, stations, onClose, onSaveItem, onSaveAisle, onCopy, onRemove }: { kind: "item" | "aisle" | "fixture"; item: LayoutItem | null; aisle: Aisle | null; stationSelect: (v: string, on: (v: string) => void, id: string) => JSX.Element; stations: ProjectConfig["stations"]; onClose: () => void; onSaveItem: (it: LayoutItem) => void; onSaveAisle: (a: Aisle) => void; onCopy: (it: LayoutItem) => void; onRemove: () => void }) {
  const [it, setIt] = useState<LayoutItem | null>(item ? { ...item, h: item.h ?? defaultHeight(item.type) } : null);
  const [a, setA] = useState<Aisle | null>(aisle);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (!it && !a) return null;
  const minW = kind === "fixture" ? 5 : 10;
  const minD = kind === "fixture" ? 2 : 10;
  const valid = it ? it.w >= minW && it.d >= minD && !!it.name.trim() : a!.w >= 30 && a!.d >= 30;
  const save = () => {
    if (!valid) return;
    if (it) onSaveItem({ ...it, name: it.name.trim() });
    if (a) onSaveAisle(a);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={kind === "item" ? "編輯機具" : kind === "fixture" ? "編輯裝修" : "編輯走道"} className="w-full max-w-md rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-forest-800">{kind === "item" ? "編輯機具設備" : kind === "fixture" ? "編輯裝修配置" : "編輯走道"}</h2>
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
              <summary className="cursor-pointer select-none text-xs font-semibold text-forest-700">{kind === "fixture" ? "更多設定（位置）" : "更多設定（屬於工作站、位置）"}</summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {kind === "fixture" ? null : (
                  <label className="col-span-2 block">
                    <span className="label">屬於工作站</span>
                    {stationSelect(it.stationId ?? "", (v) => {
                      const rest = (it.shareStationIds ?? []).filter((x) => x !== v);
                      setIt(v ? { ...it, stationId: v, shareStationIds: rest.length ? rest : undefined } : { ...it, stationId: null, shareStationIds: undefined });
                    }, "dlg-station")}
                  </label>
                )}
                {kind === "fixture" || !it.stationId ? null : (
                  <div className="col-span-2">
                    <span className="label">也給這些站共用（同一時間只能一站在用）</span>
                    <div className="flex flex-wrap gap-1">
                      {stations
                        .filter((st) => st.id !== it.stationId)
                        .map((st) => {
                          const on = !!it.shareStationIds?.includes(st.id);
                          return (
                            <button key={st.id} type="button" aria-pressed={on} onClick={() => setIt(on ? withoutStation(it, st.id) : withStation(it, st.id))} className={`chip border text-xs ${on ? "border-forest-600 bg-forest-600 text-white" : "border-slate-300 bg-white text-slate-600"}`}>
                              {stations.indexOf(st) + 1}. {st.name}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
                {kind === "fixture" || isTable(it) || isSeat(it) ? null : (
                  <label className="col-span-2 flex items-center gap-2 text-sm">
                    <input type="checkbox" className="h-5 w-5 accent-forest-600" checked={isPlatform(it)} onChange={(e) => setIt({ ...it, platform: e.target.checked })} />
                    <span>
                      當作平台（工作台）
                      <span className="block text-xs text-slate-500">上面可以放機具（不算重疊），沒指定工作站或上面有機具時顯示成灰色</span>
                    </span>
                  </label>
                )}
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
              <button className="btn-ghost px-2.5" onClick={() => setIt(rotateItemInPlace(it, 90))} title="轉 90 度（按儲存後套用）">
                <RotateCw className="h-4 w-4" /> 90°
              </button>
              <button className="btn-ghost px-2.5" onClick={() => setIt(rotateItemInPlace(it, 180))} title="轉 180 度（按儲存後套用）">
                180°
              </button>
              <button className={`btn-ghost px-2.5 ${it.flip ? "border-forest-600 text-forest-700" : ""}`} aria-pressed={!!it.flip} onClick={() => setIt({ ...it, flip: !it.flip })} title="左右鏡像（按儲存後套用）">
                <FlipHorizontal2 className="h-4 w-4" /> 鏡像
              </button>
              <span className="text-xs text-slate-500">目前 {it.rot}°{it.flip ? "・鏡像" : ""}</span>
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

/** 場地尺寸欄位：可以自由輸入（打到一半不會被擋），數字合理就立刻套用，離開欄位時不合理就恢復原值。 */
function SizeField({ label, value, min, max, onCommit, disabled }: { label: string; value: number; min: number; max: number; onCommit: (v: number) => void; disabled?: boolean }) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!focused) setText(String(value));
  }, [value, focused]);
  const n = Number(text);
  const ok = text.trim() !== "" && Number.isFinite(n) && n >= min && n <= max;
  return (
    <label className="block min-w-0">
      <span className="label">{label}</span>
      <span className="relative block">
        <input
          type="number"
          inputMode="numeric"
          className={`field num pr-10 disabled:cursor-not-allowed disabled:bg-cream-100 disabled:text-slate-500 ${!ok ? "border-red-400 focus:border-red-500 focus:ring-red-100" : ""}`}
          value={text}
          disabled={disabled}
          min={min}
          max={max}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            const t = e.target.value;
            setText(t);
            // 停止輸入 0.6 秒後才套用，避免打 1200 時先變成 120
            window.clearTimeout(timer.current);
            const v = Number(t);
            if (t.trim() !== "" && Number.isFinite(v) && v >= min && v <= max) timer.current = window.setTimeout(() => onCommit(Math.round(v)), 600);
          }}
          onBlur={() => {
            setFocused(false);
            window.clearTimeout(timer.current);
            if (ok && Math.round(n) !== value) onCommit(Math.round(n));
            else if (!ok) setText(String(value));
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">cm</span>
      </span>
      {!ok && focused ? <span className="mt-0.5 block text-[11px] text-red-600">請輸入 {min}～{max}</span> : null}
    </label>
  );
}

/** 手動輸入量測長度：沿著原本的方向延伸或縮短，可以選擇固定哪一端。 */
function MeasureDialog({ index, m, onClose, onApply }: { index: number; m: Measure; onClose: () => void; onApply: (m: Measure) => void }) {
  const len0 = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
  const [len, setLen] = useState(Math.round(len0 * 10) / 10);
  const [anchor, setAnchor] = useState<"start" | "end" | "center">("start");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const ux = (m.b.x - m.a.x) / len0;
  const uy = (m.b.y - m.a.y) / len0;
  const ok = Number.isFinite(len) && len >= 1 && len <= 10000;
  const apply = () => {
    if (!ok) return;
    if (anchor === "start") onApply({ a: m.a, b: { x: m.a.x + ux * len, y: m.a.y + uy * len } });
    else if (anchor === "end") onApply({ a: { x: m.b.x - ux * len, y: m.b.y - uy * len }, b: m.b });
    else {
      const cx = (m.a.x + m.b.x) / 2;
      const cy = (m.a.y + m.b.y) / 2;
      onApply({ a: { x: cx - (ux * len) / 2, y: cy - (uy * len) / 2 }, b: { x: cx + (ux * len) / 2, y: cy + (uy * len) / 2 } });
    }
  };
  const diff = ok ? len - len0 : 0;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="修改量測長度" className="w-full max-w-sm rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-pink-800">第 {index + 1} 條量測：輸入精準長度</h2>
          <button className="btn-ghost px-2 py-1" aria-label="關閉" onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          <label className="block">
            <span className="label">長度（公分）・目前 {Math.round(len0 * 10) / 10} cm</span>
            <input id="measure-len" type="number" inputMode="decimal" step="0.5" min={1} autoFocus className="field num text-lg" value={Number.isFinite(len) ? len : ""} onChange={(e) => setLen(e.target.value === "" ? NaN : Number(e.target.value))} />
          </label>
          <div className="mt-3">
            <span className="label">固定哪一端</span>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-cream-200 p-1" role="radiogroup" aria-label="固定哪一端">
              {(
                [
                  ["start", "起點不動"],
                  ["end", "終點不動"],
                  ["center", "兩端平均"],
                ] as const
              ).map(([v, t]) => (
                <button key={v} type="button" role="radio" aria-checked={anchor === v} onClick={() => setAnchor(v)} className={`rounded-md px-2 py-1.5 text-sm font-semibold ${anchor === v ? "bg-white text-pink-700 shadow-sm" : "text-slate-600"}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">{!ok ? "請輸入 1～10000 公分" : Math.abs(diff) < 0.05 ? "長度沒有變" : `沿著原本的方向${diff > 0 ? "延伸" : "縮短"} ${Math.round(Math.abs(diff) * 10) / 10} 公分`}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className="btn-ghost py-2.5" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn py-2.5 text-white disabled:opacity-40" style={{ background: "#DB2777" }} disabled={!ok}>
              套用
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

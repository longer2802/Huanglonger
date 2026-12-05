/**
 * 我的試衣間：大型穿搭預覽＋直接在照片上拖曳／雙指縮放旋轉＋微調滑桿＋復原重做＋比較＋下載。
 */
import { Columns2, Download, Eye, Heart, Maximize2, Minimize2, Plus, Redo2, Ruler, Shirt, Sparkles, Trash2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { defaultEngine, toLayerSpace, type TryOnLayer } from "../engine/TryOnEngine";
import { download, makeCanvas, toBlob } from "../lib/image";
import type { BodyPhoto, Garment, LayerTransform, Session } from "../lib/types";
import { CATEGORY_LABEL, layerOf } from "../lib/types";
import { Seg, Sheet, useBlobURL } from "./ui";

type Slot = "top" | "bottom";
type TMap = Session["transforms"];
const SLOT_LABEL: Record<Slot, string> = { top: "上衣", bottom: "褲子" };

function useBitmap(b?: Blob) {
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  useEffect(() => {
    let live = true;
    setBmp(null);
    if (b) createImageBitmap(b).then((x) => (live ? setBmp(x) : x.close()));
    return () => void (live = false);
  }, [b]);
  return bmp;
}

interface Props {
  photo: BodyPhoto;
  garments: Garment[];
  session: Session;
  onSession: (s: Session) => void;
  onImport: (k: Slot) => void;
  onSize: (g: Garment) => void;
  onFavorite: (gs: Garment[], preview: Blob) => void;
  toast: (m: string) => void;
}

export default function TryOnView({ photo, garments, session, onSession, onImport, onSize, onFavorite, toast }: Props) {
  const top = garments.find((g) => g.id === session.topId);
  const bottom = garments.find((g) => g.id === session.bottomId);
  const photoBmp = useBitmap(photo.blob);
  const topBmp = useBitmap(top?.cutout);
  const bottomBmp = useBitmap(bottom?.cutout);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [sel, setSel] = useState<Slot>(top ? "top" : "bottom");
  const [view, setView] = useState<"tryon" | "original" | "compare">("tryon");
  const [split, setSplit] = useState(0.5);
  const [full, setFull] = useState(false);
  const [past, setPast] = useState<TMap[]>([]);
  const [future, setFuture] = useState<TMap[]>([]);
  const [showDl, setShowDl] = useState(false);
  const lastPush = useRef(0);
  const T = session.transforms;

  const auto = useCallback((slot: Slot, g?: Garment): LayerTransform | undefined => (g ? defaultEngine.autoPlace({ kind: slot, anchors: g.anchors, landmarks: photo.landmarks, photoW: photo.width, photoH: photo.height }) : undefined), [photo]);

  // 換商品時若沒有位置 → 自動定位
  useEffect(() => {
    const need: TMap = {};
    if (top && !T.top) need.top = auto("top", top);
    if (bottom && !T.bottom) need.bottom = auto("bottom", bottom);
    if (need.top || need.bottom) onSession({ ...session, transforms: { ...T, ...need } });
  }, [top, bottom, T, auto, onSession, session]);

  const layers = useMemo(() => {
    const out: { slot: Slot; layer: TryOnLayer }[] = [];
    if (bottom && bottomBmp && T.bottom) out.push({ slot: "bottom", layer: { image: bottomBmp, anchors: bottom.anchors, t: T.bottom } });
    if (top && topBmp && T.top) out.push({ slot: "top", layer: { image: topBmp, anchors: top.anchors, t: T.top } });
    return out;
  }, [top, bottom, topBmp, bottomBmp, T]);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !photoBmp) return;
    c.width = photo.width;
    c.height = photo.height;
    const ctx = c.getContext("2d")!;
    if (view === "original") return void (ctx.clearRect(0, 0, c.width, c.height), ctx.drawImage(photoBmp, 0, 0, c.width, c.height));
    defaultEngine.render(ctx, photoBmp, layers.map((l) => l.layer), { highlight: view === "tryon" ? layers.findIndex((l) => l.slot === sel) : -1 });
    if (view === "compare") {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, c.width * split, c.height);
      ctx.clip();
      ctx.drawImage(photoBmp, 0, 0, c.width, c.height);
      ctx.restore();
      ctx.fillStyle = "#fff";
      ctx.fillRect(c.width * split - 2, 0, 4, c.height);
    }
  }, [photoBmp, layers, photo, sel, view, split]);

  /** 改變位置：coalesce＝連續滑桿操作合併成一步復原 */
  const commit = (next: TMap, coalesce = false) => {
    const now = Date.now();
    if (!coalesce || now - lastPush.current > 600) {
      setPast((p) => [...p.slice(-39), T]);
      setFuture([]);
    }
    lastPush.current = now;
    onSession({ ...session, transforms: next });
  };
  const setT = (patch: Partial<LayerTransform>, coalesce = true) => {
    const cur = T[sel];
    if (cur) commit({ ...T, [sel]: { ...cur, ...patch } }, coalesce);
  };
  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [T, ...f]);
    onSession({ ...session, transforms: past[past.length - 1] });
    setPast((p) => p.slice(0, -1));
  };
  const redo = () => {
    if (!future.length) return;
    setPast((p) => [...p, T]);
    onSession({ ...session, transforms: future[0] });
    setFuture((f) => f.slice(1));
  };
  const autoAll = () => {
    if (!top && !bottom) return toast("請先匯入上衣或褲子");
    commit({ top: auto("top", top), bottom: auto("bottom", bottom) });
    toast("已依人體定位點自動定位");
  };

  /* ---------- 手勢：單指拖曳、雙指縮放＋旋轉、滾輪縮放 ---------- */
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ start: LayerTransform; p0: { x: number; y: number }; d0?: number; a0?: number; m0?: { x: number; y: number }; slot: Slot } | null>(null);
  const toCanvas = (e: { clientX: number; clientY: number }) => {
    const b = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * photo.width, y: ((e.clientY - b.top) / b.height) * photo.height };
  };
  const beginGesture = (slot: Slot) => {
    const pts = [...ptrs.current.values()];
    const start = T[slot];
    if (!start) return (gesture.current = null);
    if (pts.length >= 2) {
      const [a, b] = pts;
      gesture.current = { start, slot, p0: a, d0: Math.hypot(b.x - a.x, b.y - a.y), a0: Math.atan2(b.y - a.y, b.x - a.x), m0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    } else gesture.current = { start, slot, p0: pts[0] };
  };
  const onDown = (e: React.PointerEvent) => {
    if (view !== "tryon" || !layers.length) return;
    canvas.current!.setPointerCapture(e.pointerId);
    const p = toCanvas(e);
    ptrs.current.set(e.pointerId, p);
    let slot = sel;
    if (ptrs.current.size === 1) {
      for (const l of [...layers].reverse()) {
        const q = toLayerSpace(l.layer, p.x, p.y);
        if (q.x >= 0 && q.y >= 0 && q.x <= (l.layer.image as ImageBitmap).width && q.y <= (l.layer.image as ImageBitmap).height) {
          slot = l.slot;
          break;
        }
      }
      if (!T[slot]) slot = layers[layers.length - 1].slot;
      setSel(slot);
      setPast((h) => [...h.slice(-39), T]);
      setFuture([]);
    }
    beginGesture(slot);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!ptrs.current.has(e.pointerId) || !gesture.current) return;
    ptrs.current.set(e.pointerId, toCanvas(e));
    const g = gesture.current;
    const pts = [...ptrs.current.values()];
    let t: LayerTransform;
    if (pts.length >= 2 && g.d0 && g.m0 && g.a0 !== undefined) {
      const [a, b] = pts;
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      t = { ...g.start, scale: Math.max(0.02, g.start.scale * (Math.hypot(b.x - a.x, b.y - a.y) / g.d0)), rot: g.start.rot + Math.atan2(b.y - a.y, b.x - a.x) - g.a0, cx: g.start.cx + m.x - g.m0.x, cy: g.start.cy + m.y - g.m0.y };
    } else {
      const p = pts[0];
      t = { ...g.start, cx: g.start.cx + p.x - g.p0.x, cy: g.start.cy + p.y - g.p0.y };
    }
    onSession({ ...session, transforms: { ...T, [g.slot]: t } });
  };
  const onUp = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId);
    if (gesture.current) {
      if (ptrs.current.size) beginGesture(gesture.current.slot);
      else gesture.current = null;
    }
  };
  const onWheel = (e: React.WheelEvent) => {
    if (view !== "tryon" || !T[sel]) return;
    const k = Math.exp(-e.deltaY / 600);
    if (e.shiftKey) setT({ rot: T[sel]!.rot + e.deltaY / 600 });
    else setT({ scale: T[sel]!.scale * k });
  };

  const cur = T[sel];
  const curG = sel === "top" ? top : bottom;
  const slotsInUse = ([top ? "top" : null, bottom ? "bottom" : null].filter(Boolean) as Slot[]);

  const exportImage = async (opts: ExportOpts) => {
    if (!photoBmp) return;
    const footer = 96;
    const c = makeCanvas(photo.width, photo.height + footer);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#F6F3EA";
    ctx.fillRect(0, 0, c.width, c.height);
    const body = makeCanvas(photo.width, photo.height);
    defaultEngine.render(body.getContext("2d")!, photoBmp, layers.map((l) => l.layer));
    ctx.drawImage(body, 0, 0);
    ctx.fillStyle = "#143024";
    ctx.textBaseline = "middle";
    const lines: string[] = [];
    for (const g of [top, bottom]) {
      if (!g) continue;
      const bits = [opts.name ? g.name : "", opts.price && g.price ? `$${g.price}` : "", opts.size && g.recommended ? `推薦 ${g.recommended}` : ""].filter(Boolean);
      if (bits.length) lines.push(bits.join("・"));
    }
    const fs = Math.max(18, photo.width / 34);
    ctx.font = `600 ${fs}px "PingFang TC","Noto Sans TC",sans-serif`;
    lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, 20, photo.height + 26 + i * (fs + 8)));
    ctx.font = `${fs * 0.75}px "PingFang TC","Noto Sans TC",sans-serif`;
    ctx.fillStyle = "#64748B";
    ctx.textAlign = "right";
    ctx.fillText(opts.logo ? "穿搭視覺模擬・FitMe." : "穿搭視覺模擬", c.width - 20, photo.height + footer - 24);
    const blob = await toBlob(c, opts.format === "jpg" ? "image/jpeg" : "image/png", 0.92);
    try {
      await download(blob, `FitMe-look-${new Date().toISOString().slice(0, 10)}.${opts.format}`);
      toast("已下載穿搭圖片");
    } catch {
      toast("沒有下載");
    }
    setShowDl(false);
  };

  const favorite = async () => {
    const gs = [top, bottom].filter((g): g is Garment => !!g);
    if (!gs.length || !photoBmp) return toast("請先匯入商品");
    const k = Math.min(1, 640 / photo.height);
    const c = makeCanvas(photo.width * k, photo.height * k);
    const ctx = c.getContext("2d")!;
    ctx.scale(k, k);
    const body = makeCanvas(photo.width, photo.height);
    defaultEngine.render(body.getContext("2d")!, photoBmp, layers.map((l) => l.layer));
    ctx.drawImage(body, 0, 0);
    onFavorite(gs, await toBlob(c, "image/jpeg", 0.85));
  };

  return (
    <div className="space-y-3">
      <div className={full ? "fixed inset-0 z-40 flex flex-col bg-black pt-safe" : ""}>
        <div className={`relative mx-auto flex items-center justify-center overflow-hidden rounded-3xl bg-cream-200 ${full ? "flex-1 rounded-none bg-black" : "h-[62dvh] min-h-[340px]"}`}>
          {!photoBmp ? <p className="text-sm text-slate-500">載入照片…</p> : null}
          <canvas
            ref={canvas}
            aria-label="穿搭預覽（可拖曳、雙指縮放旋轉）"
            className="block h-full max-h-full w-auto max-w-full touch-none select-none object-contain"
            style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onWheel={onWheel}
          />
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-forest-800 shadow-sm">穿搭視覺模擬</span>
          <button className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/85 text-forest-800 shadow-sm" aria-label={full ? "離開全螢幕" : "全螢幕預覽"} onClick={() => setFull(!full)}>
            {full ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
          {!layers.length && photoBmp ? <p className="pointer-events-none absolute inset-x-6 bottom-6 rounded-2xl bg-white/90 p-3 text-center text-sm text-slate-600">匯入一件上衣或褲子，就能直接在照片上試穿</p> : null}
          {view === "compare" ? (
            <input type="range" min={0} max={1} step={0.01} value={split} onChange={(e) => setSplit(+e.target.value)} aria-label="前後比較滑桿" className="absolute inset-x-6 bottom-4" />
          ) : null}
        </div>
        {full ? (
          <div className="pb-safe flex justify-center gap-2 p-3">
            <Seg label="檢視模式" value={view} onChange={setView} options={[["tryon", "試穿"], ["original", "原圖"], ["compare", "前後比較"]]} />
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-4 gap-2">
        <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => onImport("top")}><Plus className="h-5 w-5" />匯入上衣</button>
        <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => onImport("bottom")}><Plus className="h-5 w-5" />匯入褲子</button>
        <button className="btn-primary flex-col gap-0.5 px-1 text-xs" onClick={autoAll}><Sparkles className="h-5 w-5" />一鍵試穿</button>
        <button className="btn-soft flex-col gap-0.5 px-1 text-xs" onClick={() => (curG ? onSize(curG) : toast("請先匯入商品"))}><Ruler className="h-5 w-5" />尺寸推薦</button>
      </div>

      {garments.length ? (
        <div>
          <p className="mb-1.5 text-xs text-slate-500">點商品放上身（同類會替換）</p>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {garments.slice().sort((a, b) => b.createdAt - a.createdAt).map((g) => (
              <Thumb key={g.id} g={g} on={g.id === session.topId || g.id === session.bottomId} onClick={() => {
                const slot = layerOf(g.category);
                const on = session[slot === "top" ? "topId" : "bottomId"] === g.id;
                setPast((p) => [...p, T]);
                onSession({ ...session, [slot === "top" ? "topId" : "bottomId"]: on ? undefined : g.id, transforms: { ...T, [slot]: on ? undefined : auto(slot, g) } });
                setSel(slot);
              }} />
            ))}
          </div>
        </div>
      ) : null}

      {slotsInUse.length ? (
        <div className="card space-y-3">
          <div className="flex items-center gap-2">
            <Seg label="調整哪一件" value={sel} onChange={setSel} options={slotsInUse.map((s) => [s, `${SLOT_LABEL[s]}`] as [Slot, string])} />
            <button className="btn-ghost px-3" aria-label="復原" disabled={!past.length} onClick={undo}><Undo2 className="h-4 w-4" /></button>
            <button className="btn-ghost px-3" aria-label="重做" disabled={!future.length} onClick={redo}><Redo2 className="h-4 w-4" /></button>
          </div>
          {cur ? (
            <div className="grid gap-2.5 text-xs text-slate-600">
              <Slider label="大小" value={cur.scale / (auto(sel, curG)?.scale || 1)} min={0.5} max={1.8} onChange={(v) => setT({ scale: v * (auto(sel, curG)?.scale || 1) })} fmt={(v) => `${Math.round(v * 100)}%`} />
              <Slider label={sel === "top" ? "肩寬" : "腰寬"} value={cur.sx} min={0.6} max={1.6} onChange={(sx) => setT({ sx })} fmt={(v) => `${Math.round(v * 100)}%`} />
              <Slider label={sel === "top" ? "衣長" : "褲長"} value={cur.sy} min={0.6} max={1.6} onChange={(sy) => setT({ sy })} fmt={(v) => `${Math.round(v * 100)}%`} />
              <Slider label="旋轉" value={(cur.rot * 180) / Math.PI} min={-30} max={30} step={0.5} onChange={(d) => setT({ rot: (d * Math.PI) / 180 })} fmt={(v) => `${Math.round(v)}°`} />
              <Slider label="透明度" value={cur.opacity} min={0.2} max={1} onChange={(opacity) => setT({ opacity })} fmt={(v) => `${Math.round(v * 100)}%`} />
              <div className="flex flex-wrap gap-2 pt-1">
                <button className="btn-ghost flex-1" onClick={() => commit({ ...T, [sel]: auto(sel, curG) })}><Sparkles className="h-4 w-4" /> 恢復自動定位</button>
                <button className="btn-danger" aria-label={`拿掉${SLOT_LABEL[sel]}`} onClick={() => (setPast((p) => [...p, T]), onSession({ ...session, [sel === "top" ? "topId" : "bottomId"]: undefined, transforms: { ...T, [sel]: undefined } }))}><Trash2 className="h-4 w-4" /></button>
              </div>
              <p className="text-[11px] text-slate-400">也可以直接在照片上：單指拖曳移動、雙指縮放與旋轉（電腦用滾輪縮放、Shift＋滾輪旋轉）。</p>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[220px] flex-1">
          <Seg label="檢視模式" value={view} onChange={setView} options={[["tryon", "試穿"], ["original", "原圖"], ["compare", "前後比較"]]} />
        </div>
        <button className="btn-ghost" onClick={() => setShowDl(true)} disabled={!photoBmp}><Download className="h-4 w-4" /> 下載</button>
        <button className="btn-ghost" onClick={favorite}><Heart className="h-4 w-4" /> 收藏</button>
      </div>
      <p className="flex items-center gap-1 text-[11px] text-slate-400"><Eye className="h-3.5 w-3.5" /> 2D 穿搭視覺模擬，用來看位置與比例，不是真實布料物理模擬。<Columns2 className="ml-1 h-3.5 w-3.5" />前後比較可拖曳滑桿。</p>
      {showDl ? <DownloadSheet hasSize={!!(top?.recommended || bottom?.recommended)} onClose={() => setShowDl(false)} onGo={exportImage} /> : null}
    </div>
  );
}

function Slider({ label, value, min, max, step = 0.01, onChange, fmt }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; fmt: (v: number) => string }) {
  return (
    <label className="flex items-center gap-3">
      <span className="w-12 shrink-0 font-semibold">{label}</span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))} onChange={(e) => onChange(+e.target.value)} className="h-8 min-w-0 flex-1" />
      <span className="num w-11 text-right">{fmt(value)}</span>
    </label>
  );
}

function Thumb({ g, on, onClick }: { g: Garment; on: boolean; onClick: () => void }) {
  const url = useBlobURL(g.cutout);
  return (
    <button onClick={onClick} aria-pressed={on} aria-label={`試穿 ${g.name}`} className={`checker relative h-20 w-16 shrink-0 overflow-hidden rounded-xl border-2 ${on ? "border-forest-600" : "border-cream-200"}`}>
      {url ? <img src={url} alt="" className="h-full w-full object-contain p-1" /> : <Shirt className="m-auto h-6 w-6 text-slate-300" />}
      <span className="absolute inset-x-0 bottom-0 truncate bg-white/85 px-1 text-[9px] text-slate-600">{CATEGORY_LABEL[g.category]}</span>
    </button>
  );
}

interface ExportOpts { format: "png" | "jpg"; name: boolean; price: boolean; size: boolean; logo: boolean }
function DownloadSheet({ onClose, onGo, hasSize }: { onClose: () => void; onGo: (o: ExportOpts) => void; hasSize: boolean }) {
  const [o, setO] = useState<ExportOpts>({ format: "png", name: true, price: false, size: hasSize, logo: true });
  const box = (k: "name" | "price" | "size" | "logo", label: string) => (
    <label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-forest-600" checked={o[k]} onChange={(e) => setO({ ...o, [k]: e.target.checked })} />{label}</label>
  );
  return (
    <Sheet title="下載穿搭圖片" onClose={onClose} footer={<button className="btn-primary w-full" onClick={() => onGo(o)}><Download className="h-4 w-4" /> 下載 {o.format.toUpperCase()}</button>}>
      <div className="space-y-3">
        <Seg label="圖片格式" value={o.format} onChange={(format) => setO({ ...o, format })} options={[["png", "PNG"], ["jpg", "JPG"]]} />
        <div className="rounded-2xl bg-white p-3">
          <p className="label">圖片下方附上</p>
          {box("name", "商品名稱")}
          {box("price", "商品價格")}
          {box("size", "推薦尺寸")}
          {box("logo", "FitMe 品牌標誌")}
        </div>
        <p className="text-xs text-slate-500">不會加浮水印；圖片角落會標示「穿搭視覺模擬」。</p>
      </div>
    </Sheet>
  );
}

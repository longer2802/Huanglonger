/**
 * 商品照片匯入：選圖 → 方向校正、壓縮 → 自動去背 → 手動裁切／擦除／還原 → 選類型 → 建立定位點。
 * 一律保留原始圖片，可隨時還原。
 */
import { Brush, Crop, Eraser, Loader2, RotateCcw, Undo2, Wand2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { newId } from "../lib/db";
import { imageFromClipboard, imgData, loadImage, makeCanvas, nextFrame, toBlob } from "../lib/image";
import { alphaBox, backgroundMask, garmentAnchors } from "../lib/mask";
import type { Category, Garment } from "../lib/types";
import { CATEGORY_LABEL, SUPPORTED, layerOf } from "../lib/types";
import { PickImage, Sheet, TextField } from "./ui";

type Tool = "erase" | "restore" | "crop";

export default function GarmentImport({ kind, owned, onClose, onSave }: { kind?: "top" | "bottom"; owned?: boolean; onClose: () => void; onSave: (g: Garment) => void }) {
  const [src, setSrc] = useState<{ canvas: HTMLCanvasElement; blob: Blob } | null>(null);
  const [alpha, setAlpha] = useState<Uint8ClampedArray | null>(null);
  const [hist, setHist] = useState<Uint8ClampedArray[]>([]);
  const [tol, setTol] = useState(40);
  const [tool, setTool] = useState<Tool>("erase");
  const [brush, setBrush] = useState(24);
  const [cat, setCat] = useState<Category>(kind === "bottom" ? "pants" : "tee");
  const [info, setInfo] = useState({ name: "", price: "", url: "" });
  const [stage, setStage] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const cancelled = useRef(false);
  const view = useRef<HTMLCanvasElement>(null);
  const [crop, setCrop] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const drawing = useRef(false);

  const handle = useCallback(async (f: File) => {
    setErr(null);
    cancelled.current = false;
    try {
      setStage("讀取圖片、校正方向…");
      await nextFrame();
      const canvas = await loadImage(f, 1200);
      if (cancelled.current) return;
      setStage("壓縮圖片…");
      await nextFrame();
      const blob = await toBlob(canvas, "image/jpeg", 0.92);
      setSrc({ canvas, blob });
      setStage("自動去背（本機運算）…");
      await nextFrame();
      if (cancelled.current) return;
      const a = backgroundMask(imgData(canvas), tol);
      setAlpha(a);
      setHist([]);
      if (!info.name) setInfo((x) => ({ ...x, name: (f.name || "").replace(/\.[a-z0-9]+$/i, "").slice(0, 30) || "新商品" }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setStage(null);
    }
  }, [tol, info.name]);

  // 貼上剪貼簿圖片
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = imageFromClipboard(e);
      if (f) (e.preventDefault(), handle(f));
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handle]);

  // 畫預覽：原圖 × 遮罩
  useEffect(() => {
    const c = view.current;
    if (!c || !src || !alpha) return;
    c.width = src.canvas.width;
    c.height = src.canvas.height;
    const ctx = c.getContext("2d")!;
    const d = imgData(src.canvas);
    for (let i = 0; i < alpha.length; i++) d.data[i * 4 + 3] = alpha[i];
    ctx.putImageData(d, 0, 0);
    if (crop) {
      ctx.save();
      ctx.fillStyle = "rgba(20,48,36,.35)";
      const x = Math.min(crop.x0, crop.x1), y = Math.min(crop.y0, crop.y1), w = Math.abs(crop.x1 - crop.x0), h = Math.abs(crop.y1 - crop.y0);
      ctx.fillRect(0, 0, c.width, y);
      ctx.fillRect(0, y + h, c.width, c.height - y - h);
      ctx.fillRect(0, y, x, h);
      ctx.fillRect(x + w, y, c.width - x - w, h);
      ctx.strokeStyle = "#F59E0B";
      ctx.lineWidth = Math.max(2, c.width / 300);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }
  }, [src, alpha, crop]);

  const push = () => alpha && setHist((h) => [...h.slice(-19), alpha.slice()]);
  const rerun = async (t: number) => {
    if (!src) return;
    push();
    setStage("重新去背…");
    await nextFrame();
    setAlpha(backgroundMask(imgData(src.canvas), t));
    setStage(null);
  };
  const pt = (e: React.PointerEvent) => {
    const b = view.current!.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * view.current!.width, y: ((e.clientY - b.top) / b.height) * view.current!.height, k: view.current!.width / b.width };
  };
  const paint = (e: React.PointerEvent) => {
    if (!alpha || !src) return;
    const { x, y, k } = pt(e);
    const r = (brush / 2) * k;
    const w = src.canvas.width, h = src.canvas.height;
    const next = alpha.slice();
    for (let yy = Math.max(0, Math.floor(y - r)); yy <= Math.min(h - 1, Math.ceil(y + r)); yy++)
      for (let xx = Math.max(0, Math.floor(x - r)); xx <= Math.min(w - 1, Math.ceil(x + r)); xx++)
        if ((xx - x) ** 2 + (yy - y) ** 2 <= r * r) next[yy * w + xx] = tool === "erase" ? 0 : 255;
    setAlpha(next);
  };
  const down = (e: React.PointerEvent) => {
    if (!alpha) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    drawing.current = true;
    if (tool === "crop") {
      const { x, y } = pt(e);
      setCrop({ x0: x, y0: y, x1: x, y1: y });
    } else {
      push();
      paint(e);
    }
  };
  const moveP = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    if (tool === "crop") {
      const { x, y } = pt(e);
      setCrop((c) => (c ? { ...c, x1: x, y1: y } : c));
    } else paint(e);
  };
  const applyCrop = () => {
    if (!crop || !src || !alpha) return;
    const x = Math.round(Math.max(0, Math.min(crop.x0, crop.x1))), y = Math.round(Math.max(0, Math.min(crop.y0, crop.y1)));
    const w = Math.round(Math.min(src.canvas.width - x, Math.abs(crop.x1 - crop.x0))), h = Math.round(Math.min(src.canvas.height - y, Math.abs(crop.y1 - crop.y0)));
    if (w < 10 || h < 10) return setCrop(null);
    push();
    const next = new Uint8ClampedArray(alpha.length);
    const W = src.canvas.width;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) next[yy * W + xx] = alpha[yy * W + xx];
    setAlpha(next);
    setCrop(null);
  };

  const save = async () => {
    if (!src || !alpha) return;
    const W = src.canvas.width, H = src.canvas.height;
    const box = alphaBox(alpha, W, H, 20);
    if (!box || box.w < 8 || box.h < 8) return setErr("去背後沒有剩下商品，請調低去背強度或用「還原」筆刷補回。");
    setStage("建立去背圖與商品定位點…");
    await nextFrame();
    const pad = 4;
    const x0 = Math.max(0, box.x0 - pad), y0 = Math.max(0, box.y0 - pad), x1 = Math.min(W - 1, box.x1 + pad), y1 = Math.min(H - 1, box.y1 + pad);
    const out = makeCanvas(x1 - x0 + 1, y1 - y0 + 1);
    const d = imgData(src.canvas);
    for (let i = 0; i < alpha.length; i++) d.data[i * 4 + 3] = alpha[i];
    const tmp = makeCanvas(W, H);
    tmp.getContext("2d")!.putImageData(d, 0, 0);
    out.getContext("2d")!.drawImage(tmp, -x0, -y0);
    const cutA = new Uint8ClampedArray(out.width * out.height);
    const od = imgData(out).data;
    for (let i = 0; i < cutA.length; i++) cutA[i] = od[i * 4 + 3];
    const anchors = garmentAnchors(cutA, out.width, out.height, layerOf(cat));
    const cutout = await toBlob(out, "image/png");
    const g: Garment = {
      id: newId(), name: info.name.trim() || "新商品", category: cat, color: "", size: "", brand: "", price: info.price.trim(), url: info.url.trim(), note: "",
      original: src.blob, cutout, width: out.width, height: out.height, anchors, owned: !!owned, createdAt: Date.now(),
    };
    setStage(null);
    onSave(g);
  };

  const cats = (Object.keys(CATEGORY_LABEL) as Category[]).filter((c) => !kind || layerOf(c) === kind);
  return (
    <Sheet
      title={kind === "bottom" ? "匯入褲子" : kind === "top" ? "匯入上衣" : "新增衣物"}
      onClose={() => ((cancelled.current = true), onClose())}
      footer={
        src ? (
          <button className="btn-primary w-full" disabled={!!stage || !SUPPORTED.includes(cat)} onClick={save}>
            {SUPPORTED.includes(cat) ? (owned ? "存入衣櫃" : "完成，開始試穿") : `${CATEGORY_LABEL[cat]}尚未支援`}
          </button>
        ) : null
      }
    >
      <div className="space-y-4">
        {!src ? (
          <>
            <p className="text-sm text-slate-600">選一張商品<b>正面照片或網拍截圖</b>。白底或單色背景去背最準；有模特兒或複雜背景時，之後可以手動裁切、擦除。</p>
            <PickImage onFile={handle} label="商品照片" />
          </>
        ) : (
          <>
            <div className="checker relative mx-auto w-fit max-w-full overflow-hidden rounded-2xl border border-cream-200">
              <canvas ref={view} aria-label="去背預覽（可在上面擦除或還原）" className="block max-h-[46dvh] w-auto max-w-full touch-none" onPointerDown={down} onPointerMove={moveP} onPointerUp={() => (drawing.current = false)} onPointerCancel={() => (drawing.current = false)} />
            </div>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="修正工具">
              {([["erase", "擦除", Eraser], ["restore", "還原", Brush], ["crop", "裁切", Crop]] as const).map(([t, l, Icon]) => (
                <button key={t} role="radio" aria-checked={tool === t} onClick={() => (setTool(t), setCrop(null))} className={`btn ${tool === t ? "bg-forest-600 text-white" : "border border-slate-300 bg-white text-slate-700"}`}>
                  <Icon className="h-4 w-4" /> {l}
                </button>
              ))}
            </div>
            {tool === "crop" ? (
              <div className="flex gap-2">
                <p className="flex-1 text-xs text-slate-500">在圖上拖出要保留的範圍，框外會被移除。</p>
                <button className="btn-soft" disabled={!crop} onClick={applyCrop}>套用裁切</button>
              </div>
            ) : (
              <label className="flex items-center gap-3 text-xs text-slate-500">
                筆刷 <input type="range" min={6} max={80} value={brush} onChange={(e) => setBrush(+e.target.value)} className="flex-1" aria-label="筆刷大小" />
              </label>
            )}
            <label className="flex items-center gap-3 text-xs text-slate-500">
              <Wand2 className="h-4 w-4 text-forest-700" /> 去背強度
              <input type="range" min={10} max={110} value={tol} onChange={(e) => setTol(+e.target.value)} onPointerUp={() => rerun(tol)} onKeyUp={() => rerun(tol)} className="flex-1" aria-label="去背強度" />
              <span className="num w-6">{tol}</span>
            </label>
            <div className="flex gap-2">
              <button className="btn-ghost flex-1" disabled={!hist.length} onClick={() => (setAlpha(hist[hist.length - 1]), setHist((h) => h.slice(0, -1)))}>
                <Undo2 className="h-4 w-4" /> 復原
              </button>
              <button className="btn-ghost flex-1" onClick={() => (push(), setAlpha(new Uint8ClampedArray(alpha!.length).fill(255)))}>
                <RotateCcw className="h-4 w-4" /> 原始圖片
              </button>
              <button className="btn-ghost flex-1" onClick={() => rerun(tol)}>
                <Wand2 className="h-4 w-4" /> 自動去背
              </button>
            </div>
            <div>
              <span className="label">商品類型</span>
              <div className="flex flex-wrap gap-1.5">
                {cats.map((c) => (
                  <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)} className={`chip min-h-[36px] border px-3 ${cat === c ? "border-forest-600 bg-forest-600 text-white" : "border-slate-300 bg-white text-slate-600"}`}>
                    {CATEGORY_LABEL[c]}
                    {SUPPORTED.includes(c) ? "" : "（尚未支援）"}
                  </button>
                ))}
              </div>
            </div>
            <TextField label="商品名稱" value={info.name} onChange={(name) => setInfo({ ...info, name })} />
            <div className="grid grid-cols-2 gap-2">
              <TextField label="價格" value={info.price} placeholder="例如 590" onChange={(price) => setInfo({ ...info, price })} />
              <TextField label="商品網址" type="url" value={info.url} placeholder="https://" onChange={(url) => setInfo({ ...info, url })} />
            </div>
          </>
        )}
        {stage ? (
          <div role="status" className="flex items-center gap-2 text-sm text-forest-700">
            <Loader2 className="h-4 w-4 animate-spin" /> {stage}
            <button className="ml-auto text-xs text-slate-500 underline" onClick={() => ((cancelled.current = true), setStage(null))}>取消</button>
          </div>
        ) : null}
        {err ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p> : null}
      </div>
    </Sheet>
  );
}

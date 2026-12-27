/**
 * 圖片裁切（越簡單越好）：選形狀 → 拖曳移動、兩指／滾輪／滑桿放大 → 使用這張。
 * 全部在瀏覽器裡用 canvas 處理，圖片不會傳到外部服務；裁好的圖存進「我的素材」。
 */
import { allImages } from "../core/store";
import type { ImageRec, SObj } from "../core/types";
import { canvasToImage, importImage, loadImageEl } from "../render/textures";
import { icon } from "./icons";
import { pickFile } from "./util";

export type CropShape = "rect" | "square" | "round" | "wide" | "tall" | "orig";

export const SHAPES: { k: CropShape; n: string; ar: number }[] = [
  { k: "rect", n: "長方形", ar: 4 / 3 },
  { k: "square", n: "方形", ar: 1 },
  { k: "round", n: "圓形", ar: 1 },
  { k: "wide", n: "橫幅", ar: 3 },
  { k: "tall", n: "直式", ar: 3 / 4 },
  { k: "orig", n: "原圖", ar: 0 },
];

export interface CropResult {
  /** 裁好的圖片 id */
  id: string;
  /** 原始圖片 id（之後換形狀可以重新裁） */
  src: string;
  shape: CropShape;
  /** 寬÷高 */
  aspect: number;
}

export interface CropOpts {
  title?: string;
  /** 已經有的圖片；沒有就先讓使用者選 */
  imageId?: string;
  shape?: CropShape;
  shapes?: CropShape[];
  kind?: ImageRec["kind"];
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** 打開裁切視窗；取消時回傳 null */
export function cropImage(opts: CropOpts = {}): Promise<CropResult | null> {
  return new Promise((resolve) => {
    const shapes = SHAPES.filter((s) => !opts.shapes || opts.shapes.includes(s.k));
    let shape: CropShape = opts.shape && shapes.some((s) => s.k === opts.shape) ? opts.shape : shapes[0].k;
    let srcId = opts.imageId ?? "";
    let img: HTMLImageElement | null = null;
    // 圖片在畫面上的位置與縮放（像素）
    let sc = 1;
    let tx = 0;
    let ty = 0;
    let minSc = 1;
    const ptrs = new Map<number, { x: number; y: number }>();
    let pinch: { d: number; sc: number; mx: number; my: number; tx: number; ty: number } | null = null;

    const el = document.createElement("div");
    el.className = "crop-modal";
    el.innerHTML = `<div class="crop-box" role="dialog" aria-label="${esc(opts.title ?? "裁切圖片")}">
      <div class="crop-head"><b>${esc(opts.title ?? "裁切圖片")}</b><button class="x" data-c="cancel" aria-label="關閉">${icon("x", 18)}</button></div>
      <div class="crop-pick" hidden></div>
      <div class="crop-main" hidden>
        <div class="chips crop-shapes">${shapes.map((s) => `<button class="chip" data-c="shape" data-k="${s.k}">${s.n}</button>`).join("")}</div>
        <div class="crop-view"><canvas></canvas></div>
        <label class="crop-zoom">${icon("zoomout", 16)}<input type="range" min="100" max="400" value="100" aria-label="放大">${icon("zoomin", 16)}</label>
        <p class="note small">拖曳移動圖片，兩指或滑桿放大。圖片只存在這台裝置。</p>
        <div class="crop-acts"><button class="btn" data-c="other">${icon("image", 16)} 換一張</button><button class="btn primary" data-c="ok">${icon("ok", 16)} 使用這張</button></div>
      </div>
    </div>`;
    document.body.appendChild(el);
    const view = el.querySelector<HTMLElement>(".crop-view")!;
    const cv = el.querySelector("canvas")!;
    const zoom = el.querySelector<HTMLInputElement>(".crop-zoom input")!;
    const pickBox = el.querySelector<HTMLElement>(".crop-pick")!;
    const main = el.querySelector<HTMLElement>(".crop-main")!;

    const close = (r: CropResult | null) => {
      ro.disconnect();
      el.remove();
      resolve(r);
    };

    const arOf = () => (shape === "orig" ? (img ? img.naturalWidth / img.naturalHeight : 1) : SHAPES.find((s) => s.k === shape)!.ar);
    /** 裁切框（畫面座標） */
    const frame = () => {
      const W = view.clientWidth;
      const H = view.clientHeight;
      const ar = arOf();
      let fw = W * 0.86;
      let fh = fw / ar;
      if (fh > H * 0.86) {
        fh = H * 0.86;
        fw = fh * ar;
      }
      return { x: (W - fw) / 2, y: (H - fh) / 2, w: fw, h: fh };
    };
    /** 圖片一定要蓋滿裁切框 */
    const clamp = () => {
      if (!img) return;
      const f = frame();
      const iw = img.naturalWidth * sc;
      const ih = img.naturalHeight * sc;
      tx = Math.min(f.x, Math.max(f.x + f.w - iw, tx));
      ty = Math.min(f.y, Math.max(f.y + f.h - ih, ty));
    };
    const fit = () => {
      if (!img) return;
      const f = frame();
      minSc = Math.max(f.w / img.naturalWidth, f.h / img.naturalHeight);
      sc = minSc;
      tx = f.x + (f.w - img.naturalWidth * sc) / 2;
      ty = f.y + (f.h - img.naturalHeight * sc) / 2;
      zoom.value = "100";
      draw();
    };
    const zoomTo = (k: number, mx: number, my: number) => {
      if (!img) return;
      const n = Math.max(minSc, Math.min(minSc * 4, k));
      tx = mx - ((mx - tx) / sc) * n;
      ty = my - ((my - ty) / sc) * n;
      sc = n;
      clamp();
      zoom.value = String(Math.round((sc / minSc) * 100));
      draw();
    };
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = view.clientWidth;
      const H = view.clientHeight;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
      }
      const g = cv.getContext("2d")!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.fillStyle = "#2b2d2c";
      g.fillRect(0, 0, W, H);
      if (!img) return;
      g.drawImage(img, tx, ty, img.naturalWidth * sc, img.naturalHeight * sc);
      const f = frame();
      // 框外變暗
      g.fillStyle = "rgba(0,0,0,.55)";
      g.beginPath();
      g.rect(0, 0, W, H);
      if (shape === "round") g.ellipse(f.x + f.w / 2, f.y + f.h / 2, f.w / 2, f.h / 2, 0, 0, Math.PI * 2, true);
      else {
        g.moveTo(f.x, f.y);
        g.lineTo(f.x, f.y + f.h);
        g.lineTo(f.x + f.w, f.y + f.h);
        g.lineTo(f.x + f.w, f.y);
        g.closePath();
      }
      g.fill("evenodd");
      g.strokeStyle = "#fff";
      g.lineWidth = 2;
      g.beginPath();
      if (shape === "round") g.ellipse(f.x + f.w / 2, f.y + f.h / 2, f.w / 2, f.h / 2, 0, 0, Math.PI * 2);
      else g.rect(f.x, f.y, f.w, f.h);
      g.stroke();
    };
    const ro = new ResizeObserver(() => {
      if (img) fit();
    });
    ro.observe(view);

    const setShape = (k: CropShape) => {
      shape = k;
      for (const b of el.querySelectorAll<HTMLElement>("[data-c=shape]")) b.classList.toggle("on", b.dataset.k === k);
      fit();
    };

    const open = async (id: string) => {
      const im = await loadImageEl(id);
      if (!im) return showPick();
      if (!im.complete) await new Promise((r) => (im.onload = r));
      srcId = id;
      img = im;
      pickBox.hidden = true;
      main.hidden = false;
      setShape(shape);
    };

    const showPick = async () => {
      main.hidden = true;
      pickBox.hidden = false;
      pickBox.innerHTML = `<button class="btn primary" data-c="upload">${icon("upload", 16)} 上傳圖片（PNG、JPG、WEBP）</button><p class="note small">或從我的素材選一張（Logo、菜單、海報、照片）：</p><div class="crop-grid"><p class="note">讀取中…</p></div>`;
      const list = (await allImages()).filter((r) => r.kind !== "thumb" && r.kind !== "glb").reverse();
      const grid = pickBox.querySelector(".crop-grid")!;
      grid.innerHTML = list.length ? list.map((r) => `<button class="crop-thumb" data-c="use" data-k="${r.id}" title="${esc(r.name)}"><img data-id="${r.id}" alt=""><small>${esc(r.name)}</small></button>`).join("") : `<p class="note">還沒有圖片，請先上傳。</p>`;
      for (const im of grid.querySelectorAll<HTMLImageElement>("img[data-id]")) loadImageEl(im.dataset.id!).then((x) => x && (im.src = x.src));
    };

    const finish = async () => {
      if (!img) return;
      const f = frame();
      const sx = (f.x - tx) / sc;
      const sy = (f.y - ty) / sc;
      const sw = f.w / sc;
      const sh = f.h / sc;
      const max = 1400;
      const k = Math.min(1, max / Math.max(sw, sh));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(sw * k));
      c.height = Math.max(1, Math.round(sh * k));
      const g = c.getContext("2d")!;
      if (shape === "round") {
        g.beginPath();
        g.ellipse(c.width / 2, c.height / 2, c.width / 2, c.height / 2, 0, 0, Math.PI * 2);
        g.clip();
      }
      g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
      const name = SHAPES.find((s) => s.k === shape)!.n;
      const rec = await canvasToImage(c, `裁切（${name}）`, opts.kind ?? "photo");
      close({ id: rec.id, src: srcId, shape, aspect: c.width / c.height });
    };

    el.addEventListener("click", async (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>("[data-c]");
      if (!t) {
        if (e.target === el) close(null);
        return;
      }
      const c = t.dataset.c;
      if (c === "cancel") close(null);
      else if (c === "shape") setShape(t.dataset.k as CropShape);
      else if (c === "other") showPick();
      else if (c === "use") open(t.dataset.k!);
      else if (c === "ok") finish();
      else if (c === "upload") {
        const f = await pickFile("image/png,image/jpeg,image/webp");
        if (!f) return;
        try {
          const r = await importImage(f, f.name, opts.kind ?? "photo");
          open(r.id);
        } catch (err) {
          alert(String((err as Error)?.message ?? err));
        }
      }
    });
    zoom.addEventListener("input", () => zoomTo((minSc * Number(zoom.value)) / 100, view.clientWidth / 2, view.clientHeight / 2));
    view.addEventListener("wheel", (e) => {
      e.preventDefault();
      const r = view.getBoundingClientRect();
      zoomTo(sc * Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    view.addEventListener("pointerdown", (e) => {
      view.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const r = view.getBoundingClientRect();
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), sc, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top, tx, ty };
      }
    });
    view.addEventListener("pointermove", (e) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      if (ptrs.size === 1) {
        tx += e.clientX - p.x;
        ty += e.clientY - p.y;
        clamp();
        draw();
      }
      p.x = e.clientX;
      p.y = e.clientY;
      if (ptrs.size === 2 && pinch) {
        const [a, b] = [...ptrs.values()];
        zoomTo((pinch.sc * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(1, pinch.d), pinch.mx, pinch.my);
      }
    });
    const up = (e: PointerEvent) => {
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
    };
    view.addEventListener("pointerup", up);
    view.addEventListener("pointercancel", up);

    if (srcId) open(srcId);
    else showPick();
  });
}

/** 有框的圖片物件：高度跟著裁切比例 */
export const FRAMED = new Set(["painting", "photoframe"]);

/** 把裁好的圖片放到物件上；相框、圖片招牌的尺寸跟著圖片比例 */
export function applyPicture(o: SObj, r: CropResult, opts: { top?: number } = {}) {
  const cy = o.y + o.h / 2;
  o.texture = r.id;
  o.props = { ...(o.props ?? {}), srcImg: r.src, shape: r.shape };
  const rd = (v: number) => Math.round(v * 1000) / 1000;
  if (FRAMED.has(o.type) || (o.type === "sign" && o.props.style === "picture")) {
    let w = o.w;
    let h = w / r.aspect;
    const sign = o.type === "sign";
    const top = opts.top ?? Infinity;
    // 招牌：底邊不動（下面通常是遮雨棚、門），只往上長到可用的高度為止
    const maxH = sign ? Math.min(1.2, Math.max(o.h, top - o.y)) : 1.6;
    if (h > maxH) {
      h = maxH;
      w = h * r.aspect;
    }
    o.w = rd(w);
    o.h = rd(h);
    // 相框：中心維持在原本的位置；都不超出牆面
    if (!sign) o.y = rd(Math.max(0, Math.min(top - o.h, cy - o.h / 2)));
    else if (o.y + o.h > top) o.y = rd(Math.max(0, top - o.h));
  }
}

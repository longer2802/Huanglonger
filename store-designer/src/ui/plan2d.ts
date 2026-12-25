/**
 * 2D 平面配置編輯器（SVG）。讀取與 3D 相同的場景資料。
 * SVG 單位＝公分（公尺 × 100），方便線寬與文字。
 */
import { spec, isZone } from "../core/catalog";
import { bbox, corners, edges, polyArea, m2ToPing, polyDistance, type P2 } from "../core/geom";
import { mountOf, polyOf, isPlatform } from "../core/model";
import type { Issue } from "../core/checks";
import type { Mode, Scheme, SObj } from "../core/types";
import { arcadeZone, walkway } from "../core/arcade";
import { facadeOf } from "../core/model";

const U = 100;
const NS = "http://www.w3.org/2000/svg";

export interface PlanOpts {
  grid: number;
  showGrid: boolean;
  showDims: boolean;
  hiddenCats: Set<string>;
  unit: "cm" | "m";
}

export interface PlanCallbacks {
  select(id: string | null, additive: boolean): void;
  move(ids: string[], dx: number, dz: number, phase: "start" | "move" | "end"): void;
  rotate(id: string, deg: number, phase: "move" | "end"): void;
  resize(id: string, w: number, d: number, phase: "move" | "end"): void;
  drop(type: string, x: number, z: number): void;
  changed(): void;
}

export class Plan2D {
  mode: Mode = "interior";
  el: HTMLElement;
  svg: SVGSVGElement;
  scheme: Scheme | null = null;
  selected: string[] = [];
  issues: Issue[] = [];
  guides: { axis: "x" | "z"; v: number }[] = [];
  opts: PlanOpts = { grid: 0.1, showGrid: true, showDims: true, hiddenCats: new Set(), unit: "cm" };
  cb: PlanCallbacks;
  view = { x: -100, y: -100, w: 800, h: 1000 };
  multiMode = false;
  editMode = true;
  private ptrs = new Map<number, { x: number; y: number }>();
  private act: null | { kind: "pan" | "move" | "rotate" | "resize"; id?: string; sx: number; sy: number; vx: number; vy: number; last: P2; startRot?: number; start?: { w: number; d: number }; moved?: boolean } = null;
  private pinch: { d: number; view: { x: number; y: number; w: number; h: number }; cx: number; cy: number } | null = null;
  private fitted = "";

  constructor(el: HTMLElement, cb: PlanCallbacks) {
    this.el = el;
    this.cb = cb;
    this.svg = document.createElementNS(NS, "svg");
    this.svg.setAttribute("class", "plan-svg");
    this.svg.style.touchAction = "none";
    el.appendChild(this.svg);
    this.bind();
    new ResizeObserver(() => this.applyView()).observe(el);
  }

  setScheme(s: Scheme) {
    this.scheme = s;
    if (this.fitted !== s.id) {
      this.fitted = s.id;
      this.fit();
    }
    this.render();
  }

  fit() {
    if (!this.scheme) return;
    const b = bbox(polyOf(this.scheme));
    const extra = this.scheme.space.walls ? this.scheme.space.outside : this.mode === "arcade" ? 1.0 : 0.4;
    const w = (b.maxX - b.minX + 1.4) * U;
    const h = (b.maxZ - b.minZ + extra + 1.4) * U;
    const r = this.el.getBoundingClientRect();
    const ar = (r.width || 400) / (r.height || 400);
    let vw = w;
    let vh = h;
    if (vw / vh < ar) vw = vh * ar;
    else vh = vw / ar;
    this.view = { x: (b.minX - 0.7) * U - (vw - w) / 2, y: (b.minZ - 0.7) * U - (vh - h) / 2, w: vw, h: vh };
    this.applyView();
  }

  private applyView() {
    const r = this.el.getBoundingClientRect();
    if (r.width && r.height) {
      const ar = r.width / r.height;
      const cy = this.view.y + this.view.h / 2;
      this.view.h = this.view.w / ar;
      this.view.y = cy - this.view.h / 2;
    }
    this.svg.setAttribute("viewBox", `${this.view.x} ${this.view.y} ${this.view.w} ${this.view.h}`);
  }

  zoomPct() {
    const r = this.el.getBoundingClientRect();
    return Math.round(((r.width || 1) / this.view.w) * 100 * 2);
  }

  zoomBy(f: number, cx?: number, cy?: number) {
    const ncx = cx ?? this.view.x + this.view.w / 2;
    const ncy = cy ?? this.view.y + this.view.h / 2;
    const nw = Math.max(60, Math.min(6000, this.view.w / f));
    const k = nw / this.view.w;
    this.view = { x: ncx - (ncx - this.view.x) * k, y: ncy - (ncy - this.view.y) * k, w: nw, h: this.view.h * k };
    this.applyView();
    this.cb.changed();
  }

  /** 螢幕座標 → 平面公尺座標 */
  toWorld(cx: number, cy: number): P2 {
    const r = this.svg.getBoundingClientRect();
    const x = this.view.x + ((cx - r.left) / r.width) * this.view.w;
    const y = this.view.y + ((cy - r.top) / r.height) * this.view.h;
    return [x / U, y / U];
  }

  centerWorld(): P2 {
    return [(this.view.x + this.view.w / 2) / U, (this.view.y + this.view.h / 2) / U];
  }

  private bind() {
    const svg = this.svg;
    svg.addEventListener("wheel", (e) => {
      e.preventDefault();
      const [x, y] = this.toWorld(e.clientX, e.clientY);
      this.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, x * U, y * U);
    }, { passive: false });
    svg.addEventListener("pointerdown", (e) => {
      svg.setPointerCapture(e.pointerId);
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.ptrs.size === 2) {
        const [a, b] = [...this.ptrs.values()];
        const [cx, cy] = this.toWorld((a.x + b.x) / 2, (a.y + b.y) / 2);
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), view: { ...this.view }, cx: cx * U, cy: cy * U };
        if (this.act?.kind === "move" && this.act.moved) this.cb.move(this.moveIds(), 0, 0, "end");
        this.act = null;
        return;
      }
      const t = e.target as Element;
      const handle = t.closest("[data-handle]") as SVGElement | null;
      const objEl = t.closest("[data-id]") as SVGElement | null;
      const w = this.toWorld(e.clientX, e.clientY);
      const base = { sx: e.clientX, sy: e.clientY, vx: this.view.x, vy: this.view.y, last: w };
      if (handle && this.editMode) {
        const id = handle.dataset.for!;
        const o = this.obj(id);
        if (!o) return;
        if (handle.dataset.handle === "rot") this.act = { kind: "rotate", id, ...base, startRot: o.rot };
        else this.act = { kind: "resize", id, ...base, start: { w: o.w, d: o.d } };
        e.stopPropagation();
        return;
      }
      if (objEl && this.editMode) {
        const id = objEl.dataset.id!;
        const o = this.obj(id);
        const additive = e.shiftKey || this.multiMode;
        if (!this.selected.includes(id) || additive) this.cb.select(id, additive);
        if (o && !o.locked) {
          this.act = { kind: "move", id, ...base, moved: false };
          return;
        }
      }
      if (!objEl) this.cb.select(null, false);
      this.act = { kind: "pan", ...base };
    });
    svg.addEventListener("pointermove", (e) => {
      if (!this.ptrs.has(e.pointerId)) return;
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.ptrs.size >= 2) {
        const [a, b] = [...this.ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const k = this.pinch.d / Math.max(10, d);
        const v = this.pinch.view;
        const nw = Math.max(60, Math.min(6000, v.w * k));
        const kk = nw / v.w;
        this.view = { x: this.pinch.cx - (this.pinch.cx - v.x) * kk, y: this.pinch.cy - (this.pinch.cy - v.y) * kk, w: nw, h: v.h * kk };
        this.applyView();
        return;
      }
      const a = this.act;
      if (!a) return;
      const r = this.svg.getBoundingClientRect();
      if (a.kind === "pan") {
        this.view.x = a.vx - ((e.clientX - a.sx) / r.width) * this.view.w;
        this.view.y = a.vy - ((e.clientY - a.sy) / r.height) * this.view.h;
        this.applyView();
        return;
      }
      const w = this.toWorld(e.clientX, e.clientY);
      const o = this.obj(a.id!);
      if (!o) return;
      if (a.kind === "move") {
        if (!a.moved && Math.hypot(e.clientX - a.sx, e.clientY - a.sy) < 4) return;
        if (!a.moved) this.cb.move(this.moveIds(), 0, 0, "start");
        a.moved = true;
        this.cb.move(this.moveIds(), w[0] - a.last[0], w[1] - a.last[1], "move");
        a.last = w;
      } else if (a.kind === "rotate") {
        let deg = (Math.atan2(w[1] - o.z, w[0] - o.x) * 180) / Math.PI + 90;
        if (!e.shiftKey) deg = Math.round(deg / 15) * 15;
        this.cb.rotate(o.id, deg, "move");
      } else if (a.kind === "resize") {
        const r2 = (o.rot * Math.PI) / 180;
        const dx = w[0] - o.x;
        const dz = w[1] - o.z;
        const lx = dx * Math.cos(r2) + dz * Math.sin(r2);
        const lz = -dx * Math.sin(r2) + dz * Math.cos(r2);
        const g = this.opts.grid || 0.01;
        const nw = Math.max(0.05, Math.round((Math.abs(lx) * 2) / g) * g);
        const nd = Math.max(0.02, Math.round((Math.abs(lz) * 2) / g) * g);
        this.cb.resize(o.id, nw, nd, "move");
      }
    });
    const up = (e: PointerEvent) => {
      this.ptrs.delete(e.pointerId);
      if (this.ptrs.size < 2) this.pinch = null;
      const a = this.act;
      this.act = null;
      if (!a || !a.id) return;
      const o = this.obj(a.id);
      if (!o) return;
      if (a.kind === "move" && a.moved) this.cb.move(this.moveIds(), 0, 0, "end");
      if (a.kind === "rotate") this.cb.rotate(o.id, o.rot, "end");
      if (a.kind === "resize") this.cb.resize(o.id, o.w, o.d, "end");
    };
    svg.addEventListener("pointerup", up);
    svg.addEventListener("pointercancel", up);
    // 從設備庫拖曳到平面圖
    this.el.addEventListener("dragover", (e) => e.preventDefault());
    this.el.addEventListener("drop", (e) => {
      e.preventDefault();
      const t = e.dataTransfer?.getData("text/x-equip");
      if (!t) return;
      const [x, z] = this.toWorld(e.clientX, e.clientY);
      this.cb.drop(t, x, z);
    });
  }

  private moveIds() {
    return this.selected.filter((id) => !this.obj(id)?.locked);
  }

  private obj(id: string) {
    return this.scheme?.objects.find((o) => o.id === id);
  }

  private fmt(m: number) {
    return this.opts.unit === "cm" ? `${Math.round(m * 100)}` : m.toFixed(2);
  }

  /** 騎樓：後方店面、柱子、路緣、可通行的行人通道 */
  private arcadeSvg(s: Scheme) {
    const z = arcadeZone(s, this.mode);
    if (!z) return "";
    const f = facadeOf(s, this.mode);
    const out: string[] = [];
    const X0 = z.x0 * U;
    const W = (z.x1 - z.x0) * U;
    if (this.mode === "arcade") {
      out.push(`<rect x="${X0 - 30}" y="${z.z0 * U - 32}" width="${W + 60}" height="32" class="bldg"/>`);
      if (z.door) out.push(`<rect x="${z.door[0] * U}" y="${z.z0 * U - 32}" width="${(z.door[1] - z.door[0]) * U}" height="32" class="bldg-door"/>`);
      out.push(`<text x="${(z.x0 + z.x1) / 2 * U}" y="${z.z0 * U - 44}" class="outside-label">後方店面（${f.storefront === "shutter" ? "鐵捲門" : f.storefront === "glass" ? "玻璃門" : f.storefront === "wood" ? "木門" : "開放"}）</text>`);
      if (f.street) out.push(`<rect x="${X0 - 30}" y="${z.z1 * U}" width="${W + 60}" height="22" class="curb"/><text x="${(z.x0 + z.x1) / 2 * U}" y="${z.z1 * U + 60}" class="outside-label">路緣・馬路</text>`);
    }
    for (const x of z.pillars) out.push(`<rect x="${(x - f.pillarW / 2) * U}" y="${(z.z1 - f.pillarW) * U}" width="${f.pillarW * U}" height="${f.pillarW * U}" class="pillar2d"/>`);
    const w = walkway(s, z);
    if (w.width > 0.05) {
      const ok = w.width + 1e-6 >= f.walkway;
      out.push(`<rect x="${X0 + 4}" y="${w.z0 * U + 3}" width="${W - 8}" height="${Math.max(2, w.width * U - 6)}" class="walkband ${ok ? "ok" : "bad"}" data-noexport-dims/>`);
      out.push(`<text x="${X0 + 14}" y="${(w.z0 + w.width / 2) * U + 5}" class="walk-label ${ok ? "ok" : "bad"}">行人通道 ${Math.round(w.width * 100)} 公分${ok ? "" : `（建議 ≥ ${Math.round(f.walkway * 100)}）`}</text>`);
    } else out.push(`<text x="${X0 + 14}" y="${(z.z0 + z.z1) / 2 * U}" class="walk-label bad">騎樓被擋住，沒有連續通道</text>`);
    return out.join("");
  }

  render() {
    const s = this.scheme;
    if (!s) return;
    const poly = polyOf(s);
    const b = bbox(poly);
    const T = s.space.wall * U;
    const parts: string[] = [];
    const vb = this.view;
    // 格線
    if (this.opts.showGrid) {
      const g = Math.max(0.05, this.opts.grid) * U;
      const step = vb.w / g > 240 ? g * Math.ceil(vb.w / g / 240) : g;
      const x0 = Math.floor(vb.x / step) * step;
      const y0 = Math.floor(vb.y / step) * step;
      let d = "";
      for (let x = x0; x < vb.x + vb.w; x += step) d += `M${x} ${vb.y}V${vb.y + vb.h}`;
      for (let y = y0; y < vb.y + vb.h; y += step) d += `M${vb.x} ${y}H${vb.x + vb.w}`;
      parts.push(`<path d="${d}" class="grid-minor" data-noexport/>`);
      let D = "";
      for (let x = Math.floor(vb.x / U) * U; x < vb.x + vb.w; x += U) D += `M${x} ${vb.y}V${vb.y + vb.h}`;
      for (let y = Math.floor(vb.y / U) * U; y < vb.y + vb.h; y += U) D += `M${vb.x} ${y}H${vb.x + vb.w}`;
      parts.push(`<path d="${D}" class="grid-major" data-noexport/>`);
    }
    // 室外
    if (s.space.walls) parts.push(`<rect x="${(b.minX - 0.6) * U}" y="${b.maxZ * U + T}" width="${(b.maxX - b.minX + 1.2) * U}" height="${s.space.outside * U}" class="outside"/><text x="${((b.minX + b.maxX) / 2) * U}" y="${b.maxZ * U + T + s.space.outside * U - 14}" class="outside-label">騎樓／人行道（店外）</text>`);
    // 地板
    const pts = poly.map(([x, z]) => `${x * U},${z * U}`).join(" ");
    parts.push(`<polygon points="${pts}" class="floor${this.mode === "arcade" ? " arcade" : ""}"/>`);
    // 區域
    for (const o of s.objects.filter((o) => isZone(o.type) && !o.hidden && !this.opts.hiddenCats.has(o.cat))) parts.push(this.objSvg(o));
    parts.push(this.arcadeSvg(s));
    // 牆
    if (s.space.walls) {
      for (const e of edges(poly)) {
        const ax = e.a[0] * U;
        const ay = e.a[1] * U;
        const bx = e.b[0] * U;
        const by = e.b[1] * U;
        const ox = -e.inN[0] * T;
        const oy = -e.inN[1] * T;
        parts.push(`<polygon points="${ax},${ay} ${bx},${by} ${bx + ox},${by + oy} ${ax + ox},${ay + oy}" class="wall"/>`);
        if (this.opts.showDims) {
          const mx = (ax + bx) / 2 + ox * 3.2;
          const my = (ay + by) / 2 + oy * 3.2;
          const ang = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
          const fix = ang > 90 || ang < -90 ? ang + 180 : ang;
          parts.push(`<text x="${mx}" y="${my}" class="dim" transform="rotate(${fix} ${mx} ${my})">${this.fmt(e.len)}${this.opts.unit === "cm" ? "" : " m"}</text>`);
        }
      }
    }
    // 物件：先畫平台，再畫上面的
    const list = s.objects.filter((o) => !isZone(o.type) && !o.hidden && !this.opts.hiddenCats.has(o.cat));
    // 高處的物件（排油煙機、冷氣、吊燈、招牌）畫在最下層，點選時優先選到地面設備；
    // 另外在最上層畫一層不可點的虛線外框，讓使用者看得到。
    const high = (o: SObj) => ["wall", "ceiling", "facade"].includes(mountOf(o)) && o.y >= 1.2 && !this.selected.includes(o.id);
    const order = (o: SObj) => (high(o) ? 0 : mountOf(o) === "opening" ? 5 : o.parentId ? 3 : isPlatform(o) ? 1 : 2);
    list.sort((a, c) => order(a) - order(c));
    for (const o of list) parts.push(this.objSvg(o));
    for (const o of list.filter(high)) parts.push(`<polygon points="${corners(o).map(([x, z]) => `${x * U},${z * U}`).join(" ")}" class="high-outline"/>`);
    // 動線
    // 尺寸標註（選取物件）
    if (this.opts.showDims) for (const id of this.selected) parts.push(this.dimSvg(id));
    // 對齊導引線
    for (const g of this.guides) parts.push(g.axis === "x" ? `<line x1="${g.v * U}" y1="${vb.y}" x2="${g.v * U}" y2="${vb.y + vb.h}" class="guide" data-noexport/>` : `<line x1="${vb.x}" y1="${g.v * U}" x2="${vb.x + vb.w}" y2="${g.v * U}" class="guide" data-noexport/>`);
    // 選取把手
    if (this.editMode && this.selected.length === 1) parts.push(this.handleSvg(this.selected[0]));
    // 面積
    const area = polyArea(poly);
    parts.push(`<text x="${b.minX * U}" y="${b.minZ * U - (this.mode === "arcade" ? 70 : 26)}" class="area-label">${this.mode === "arcade" ? "騎樓" : s.space.walls ? "室內" : "場地"} ${area.toFixed(2)} ㎡ ≈ ${m2ToPing(area).toFixed(2)} 坪</text>`);
    this.svg.innerHTML = parts.join("");
    this.applyView();
  }

  private issueLevel(id: string) {
    let lv: "" | "warn" | "error" = "";
    for (const i of this.issues) if (i.ids.includes(id)) lv = i.level === "error" ? "error" : lv || (i.level === "warn" ? "warn" : lv);
    return lv;
  }

  private objSvg(o: SObj) {
    const cs = corners(o).map(([x, z]) => `${x * U},${z * U}`).join(" ");
    const sel = this.selected.includes(o.id) ? " sel" : "";
    const m = mountOf(o);
    const lv = this.issueLevel(o.id);
    const cls = `obj m-${m} t-${o.type}${sel}${lv ? " " + lv : ""}${o.locked ? " locked" : ""}${o.needsCheck ? " check" : ""}`;
    const fill = isZone(o.type) ? o.color || spec(o.type).color : o.color && !["steel"].includes(o.material || "") ? o.color : "";
    const style = fill ? ` style="--c:${fill}"` : "";
    const cx = o.x * U;
    const cy = o.z * U;
    const fs = Math.max(9, Math.min(15, Math.min(o.w, o.d) * U * 0.28));
    let extra = "";
    // 正面方向標記
    const r = (o.rot * Math.PI) / 180;
    const fx = -Math.sin(r);
    const fz = Math.cos(r);
    if (!isZone(o.type) && m !== "opening") extra += `<line x1="${cx}" y1="${cy}" x2="${cx + fx * o.d * U * 0.45}" y2="${cy + fz * o.d * U * 0.45}" class="front-mark"/>`;
    // 門扇範圍
    if (["door", "glassdoor"].includes(o.type)) {
      const flip = o.props?.flip ? -1 : 1;
      const hx = cx - Math.cos(r) * (o.w / 2) * U * flip;
      const hz = cy - Math.sin(r) * (o.w / 2) * U * flip;
      const sw = o.props?.swing === "out" ? -1 : 1;
      const ex = hx + fx * o.w * U * sw;
      const ez = hz + fz * o.w * U * sw;
      const tx = hx + Math.cos(r) * o.w * U * flip;
      const tz = hz + Math.sin(r) * o.w * U * flip;
      extra += `<path d="M${hx} ${hz}L${ex} ${ez}A${o.w * U} ${o.w * U} 0 0 ${flip * sw > 0 ? 0 : 1} ${tx} ${tz}" class="swing"/>`;
    }
    const label = o.name.length > 8 ? o.name.slice(0, 8) + "…" : o.name;
    const showLabel = Math.min(o.w, o.d) * U > 22 || isZone(o.type);
    return `<g data-id="${o.id}" class="${cls}"${style}><polygon points="${cs}"/>${extra}${showLabel ? `<text x="${cx}" y="${cy}" font-size="${fs}" class="olabel">${esc(label)}</text>` : ""}${o.stationId ? `<circle cx="${cx + o.w * U * 0.32}" cy="${cy - o.d * U * 0.3}" r="9" class="st-dot"/>` : ""}</g>`;
  }

  private handleSvg(id: string) {
    const o = this.obj(id);
    if (!o || o.locked) return "";
    const cs = corners(o);
    const r = (o.rot * Math.PI) / 180;
    const hx = o.x * U + Math.sin(r) * (o.d / 2 + 0.28) * U;
    const hy = o.z * U - Math.cos(r) * (o.d / 2 + 0.28) * U;
    const top = [(cs[0][0] + cs[1][0]) / 2 * U, (cs[0][1] + cs[1][1]) / 2 * U];
    const k = this.view.w / 900;
    return `<g data-noexport><line x1="${top[0]}" y1="${top[1]}" x2="${hx}" y2="${hy}" class="hline"/><circle cx="${hx}" cy="${hy}" r="${11 * k + 4}" class="handle rot" data-handle="rot" data-for="${id}"/><rect x="${cs[2][0] * U - 9 * k - 3}" y="${cs[2][1] * U - 9 * k - 3}" width="${18 * k + 6}" height="${18 * k + 6}" rx="4" class="handle size" data-handle="size" data-for="${id}"/></g>`;
  }

  private dimSvg(id: string) {
    const o = this.obj(id);
    const s = this.scheme;
    if (!o || !s) return "";
    const fb = corners(o);
    const xs = fb.map((c) => c[0]);
    const zs = fb.map((c) => c[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const out: string[] = [];
    out.push(`<text x="${o.x * U}" y="${maxZ * U + 22}" class="dim sel-dim">${this.fmt(o.w)}×${this.fmt(o.d)}${this.opts.unit === "cm" ? " cm" : " m"}・高 ${this.fmt(o.h)}</text>`);
    if (s.space.walls && !o.parentId) {
      const poly = polyOf(s);
      const b = bbox(poly);
      const line = (x1: number, y1: number, x2: number, y2: number, v: number) => {
        if (v < 0.005) return;
        const mx = ((x1 + x2) / 2) * U;
        const my = ((y1 + y2) / 2) * U;
        out.push(`<line x1="${x1 * U}" y1="${y1 * U}" x2="${x2 * U}" y2="${y2 * U}" class="gap"/><text x="${mx + 4}" y="${my - 4}" class="gap-t">${this.fmt(v)}</text>`);
      };
      line(b.minX, o.z, minX, o.z, minX - b.minX);
      line(maxX, o.z, b.maxX, o.z, b.maxX - maxX);
      line(o.x, b.minZ, o.x, minZ, minZ - b.minZ);
      line(o.x, maxZ, o.x, b.maxZ, b.maxZ - maxZ);
    }
    // 與最近設備的間距
    let best: { o: SObj; d: number } | null = null;
    for (const p of s.objects) {
      if (p.id === o.id || p.parentId || o.parentId === p.id || isZone(p.type) || p.hidden || mountOf(p) !== "floor") continue;
      const d = polyDistance(corners(o), corners(p));
      if (d > 0 && (!best || d < best.d)) best = { o: p, d };
    }
    if (best && best.d < 1.5) out.push(`<line x1="${o.x * U}" y1="${o.z * U}" x2="${best.o.x * U}" y2="${best.o.z * U}" class="gap near"/><text x="${((o.x + best.o.x) / 2) * U}" y="${((o.z + best.o.z) / 2) * U - 6}" class="gap-t near">間距 ${this.fmt(best.d)}</text>`);
    return `<g data-noexport-dims>${out.join("")}</g>`;
  }

  /** 匯出 PNG（隱藏格線、把手；尺寸標註可選擇保留） */
  async toPng(w: number, h: number, keepDims: boolean, bg = "#ffffff"): Promise<string> {
    const s = this.scheme!;
    const prevView = { ...this.view };
    const prevSel = this.selected;
    const prevGrid = this.opts.showGrid;
    const prevDims = this.opts.showDims;
    this.selected = [];
    this.opts.showGrid = false;
    this.opts.showDims = keepDims;
    const b = bbox(polyOf(s));
    const extra = s.space.walls ? s.space.outside : this.mode === "arcade" ? 1.0 : 0.4;
    const cw = (b.maxX - b.minX + 1.6) * U;
    const ch = (b.maxZ - b.minZ + extra + 1.6) * U;
    const ar = w / h;
    let vw = cw;
    let vh = ch;
    if (vw / vh < ar) vw = vh * ar;
    else vh = vw / ar;
    this.view = { x: (b.minX - 0.8) * U - (vw - cw) / 2, y: (b.minZ - 0.8) * U - (vh - ch) / 2, w: vw, h: vh };
    this.render();
    const clone = this.svg.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll("[data-noexport]").forEach((e) => e.remove());
    clone.setAttribute("viewBox", `${this.view.x} ${this.view.y} ${this.view.w} ${this.view.h}`);
    clone.setAttribute("width", String(w));
    clone.setAttribute("height", String(h));
    clone.setAttribute("xmlns", NS);
    const css = PLAN_CSS;
    clone.insertAdjacentHTML("afterbegin", `<style>${css}</style><rect x="${this.view.x}" y="${this.view.y}" width="${this.view.w}" height="${this.view.h}" fill="${bg}"/>`);
    this.view = prevView;
    this.selected = prevSel;
    this.opts.showGrid = prevGrid;
    this.opts.showDims = prevDims;
    this.render();
    const xml = new XMLSerializer().serializeToString(clone);
    const img = new Image();
    const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("平面圖轉成圖片失敗"));
      img.src = url;
    });
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    return c.toDataURL("image/png");
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** 平面圖樣式（畫面與匯出共用） */
export const PLAN_CSS = `
.grid-minor{stroke:#e4e6e1;stroke-width:1;fill:none;vector-effect:non-scaling-stroke}
.grid-major{stroke:#cfd3cc;stroke-width:1;fill:none;vector-effect:non-scaling-stroke}
.outside{fill:#ecebe6;stroke:#cfcac0;stroke-dasharray:8 6}
.floor.arcade{fill:#efe9dd}
.bldg{fill:#8d877c}
.bldg-door{fill:#5d6a6c}
.curb{fill:#b8b2a6}
.pillar2d{fill:#a39d92;stroke:#6f6a61;stroke-width:2}
.walkband{fill:rgba(84,160,110,.10);stroke:#4f9a68;stroke-width:3;stroke-dasharray:14 9}
.walkband.bad{fill:rgba(214,120,50,.12);stroke:#d4782f}
.walk-label{font:700 15px sans-serif;fill:#3f7d55}
.walk-label.bad{fill:#b9621f}
.outside-label{font:600 13px sans-serif;fill:#8a8a82;text-anchor:middle}
.floor{fill:#fbf8f1;stroke:none}
.wall{fill:#3d423f}
.dim{font:700 14px sans-serif;fill:#315b49;text-anchor:middle;dominant-baseline:middle;paint-order:stroke;stroke:#fff;stroke-width:4px}
.obj polygon{fill:var(--c,#d7e3d8);fill-opacity:.85;stroke:#4f5a53;stroke-width:1.5;vector-effect:non-scaling-stroke}
.obj.m-top polygon{fill:var(--c,#f3e7cf);stroke-dasharray:4 3}
.obj.m-wall polygon,.obj.m-facade polygon{fill:var(--c,#c5a47e);fill-opacity:.7}
.obj.m-ceiling polygon{fill:#c5a47e;fill-opacity:.12;stroke:#c5a47e;stroke-dasharray:3 3}
.high-outline{fill:none;stroke:#8b6b3e;stroke-width:1.2;stroke-dasharray:5 4;vector-effect:non-scaling-stroke;pointer-events:none;opacity:.8}
.obj.m-opening polygon{fill:#fff;stroke:#315b49;stroke-width:2}
.obj.t-zone-work polygon,.obj.t-zone-guest polygon{fill-opacity:.18;stroke-dasharray:10 6;stroke:var(--c)}
.obj .olabel{fill:#252925;text-anchor:middle;dominant-baseline:middle;font-weight:600;pointer-events:none;paint-order:stroke;stroke:#fffc;stroke-width:3px;font-family:sans-serif}
.obj.sel polygon{stroke:#315b49;stroke-width:3;fill-opacity:.95}
.obj.warn polygon{stroke:#d9a514;stroke-width:3}
.obj.error polygon{stroke:#d64545;stroke-width:3;fill:#f7d4d4}
.obj.check polygon{stroke-dasharray:6 4}
.obj.locked polygon{stroke:#7a7a7a}
.front-mark{stroke:#315b49;stroke-width:2;opacity:.55;vector-effect:non-scaling-stroke;pointer-events:none}
.swing{fill:none;stroke:#315b49;stroke-width:1.2;stroke-dasharray:4 3;vector-effect:non-scaling-stroke}
.st-dot{fill:#315b49;stroke:#fff;stroke-width:2}
.hline{stroke:#315b49;stroke-width:1.5;vector-effect:non-scaling-stroke}
.handle{fill:#fff;stroke:#315b49;stroke-width:2;vector-effect:non-scaling-stroke;cursor:grab}
.handle.rot{fill:#315b49}
.guide{stroke:#e0742b;stroke-width:1;stroke-dasharray:6 4;vector-effect:non-scaling-stroke}
.gap{stroke:#315b49;stroke-width:1;stroke-dasharray:3 3;vector-effect:non-scaling-stroke}
.gap.near{stroke:#c5a47e}
.gap-t{font:600 12px sans-serif;fill:#315b49;paint-order:stroke;stroke:#fff;stroke-width:3px}
.gap-t.near{fill:#8b6b3e}
.sel-dim{font-size:13px}
.area-label{font:700 15px sans-serif;fill:#315b49}
.ah.staff{fill:#2f7d5b}.ah.cust{fill:#d9822b}.ah.pick{fill:#c75b39}.ah.deliv{fill:#7a5cc2}.ah.supply{fill:#3f7cc0}
.hot{fill:#d64545}
.cross{fill:#d64545;stroke:#fff;stroke-width:3}
`;

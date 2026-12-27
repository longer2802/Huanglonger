import { boldBrand, readableOn } from "../core/color";
/**
 * 正面設計：只看店面正面（立面圖），點一下招牌、遮雨棚、門窗、門牌、燈、盆栽、立牌，
 * 就能從素材卡片直接替換，再調整文字、顏色、尺寸。改好按「完成・看 3D」看立體預覽。
 *
 * 畫面是依照方案資料即時畫出的向量立面圖（不是預先做好的圖片）；
 * 3D 模擬圖用同一份資料、同一套程式化模型產生。
 */
import { stepDefs } from "./steps";
import { applyPicture, cropImage, type CropShape } from "./crop";
import type { App } from "./app";
import { bbox, edges } from "../core/geom";
import { byId, facadeOf, makeObj, mountOf, moveObj, overlaps, polyOf, removeObj, settle } from "../core/model";
import { ARCADE_LAYOUTS, CANOPY_NAMES, CART_STYLES, applyArcadeLayout, applyCartStyle, arcadeZone, canopyOf, cartBase, cartStyle, cartTotalH, CART_CATS, type CartCat, fitChildren, isCart } from "../core/arcade";
import { spec, isZone } from "../core/catalog";
import { MATERIALS } from "../core/styles";
import { loadImageEl } from "../render/textures";
import { icon } from "./icons";
import { esc } from "./util";
import { applyFront, setSign, toggleAwning } from "./facade";
import type { SObj } from "../core/types";

// ───────── 素材（樣式）清單

interface Variant {
  k: string;
  n: string;
  /** 換成另一種物件（門窗互換） */
  type?: string;
  /** 換樣式時一併套用的尺寸、顏色 */
  set?: Partial<SObj>;
  props?: Record<string, unknown>;
}

const DOORS: Variant[] = [
  { k: "glassdoor", n: "玻璃門", type: "glassdoor" },
  { k: "door", n: "木門", type: "door", set: { color: "#7a5536" } },
  { k: "bigwindow", n: "落地窗", type: "bigwindow" },
  { k: "window", n: "窗戶", type: "window" },
  { k: "takeout", n: "外帶窗口", type: "takeout" },
  { k: "shutter", n: "鐵捲門", type: "shutter", props: { open: true } },
];

export const VARIANTS: Record<string, Variant[]> = {
  sign: [
    { k: "flat", n: "平面招牌" },
    { k: "lightbox", n: "燈箱招牌" },
    { k: "wood", n: "木頭招牌" },
    { k: "letters", n: "立體字" },
    { k: "neon", n: "霓虹燈" },
    { k: "banner", n: "布條" },
  ],
  awning: [
    { k: "stripe", n: "條紋布棚" },
    { k: "solid", n: "單色布棚" },
    { k: "scallop", n: "波浪邊布棚" },
    { k: "box", n: "平板雨遮", set: { h: 0.4 } },
  ],
  bladesign: [
    { k: "round", n: "圓形側招", set: { w: 0.6, h: 0.6 } },
    { k: "square", n: "方形側招", set: { w: 0.6, h: 0.6 } },
    { k: "vertical", n: "直式側招", set: { w: 0.45, h: 1.2 } },
  ],
  doorplate: [
    { k: "rect", n: "長方門牌" },
    { k: "round", n: "圓形門牌", set: { w: 0.3, h: 0.3 } },
    { k: "wood", n: "木牌" },
    { k: "metal", n: "金屬牌" },
  ],
  outlamp: [
    { k: "gooseneck", n: "鵝頸招牌燈", set: { w: 0.3, h: 0.35, d: 0.4 } },
    { k: "lantern", n: "燈籠", set: { w: 0.3, h: 0.45, d: 0.3 } },
    { k: "globe", n: "球形壁燈", set: { w: 0.25, h: 0.35, d: 0.3 } },
    { k: "bar", n: "洗牆燈條", set: { w: 1.2, h: 0.12, d: 0.12 } },
  ],
  plant: [
    { k: "bush", n: "圓葉盆栽", set: { w: 0.5, d: 0.5, h: 1.2 } },
    { k: "tall", n: "虎尾蘭", set: { w: 0.4, d: 0.4, h: 1.0 } },
    { k: "tree", n: "橄欖樹", set: { w: 0.6, d: 0.6, h: 1.8 } },
    { k: "flower", n: "花槽", set: { w: 1.0, d: 0.35, h: 0.6 } },
  ],
  menuboard: [
    { k: "aframe", n: "A 字黑板" },
    { k: "easel", n: "畫架菜單", set: { w: 0.6, d: 0.5, h: 1.5 } },
    { k: "standee", n: "直立看板", set: { w: 0.6, d: 0.35, h: 1.6 } },
  ],
  doormat: [
    { k: "plain", n: "素面地墊" },
    { k: "coir", n: "椰纖地墊" },
    { k: "logo", n: "店名地墊" },
  ],
};
for (const t of ["glassdoor", "door", "bigwindow", "window", "takeout", "shutter"]) VARIANTS[t] = DOORS;
VARIANTS.cart = CART_STYLES.map((c) => ({ k: c.key, n: c.name }));

/** 沒有指定顏色時，畫面與 3D 實際使用的顏色 */
const DEF_COLOR: Record<string, (v: string) => string> = {
  plant: (v) => (v === "flower" ? "#8a6440" : "#e8dfcf"),
  outlamp: () => "#1f2321",
  menuboard: () => "#6e4f36",
  doormat: (v) => (v === "coir" ? "#b08a55" : "#4a4038"),
  door: () => "#7a5536",
  takeout: () => "#c5a47e",
  shutter: () => "#b9bcbd",
  benchseat: () => "#c5a47e",
};

const variantOf = (o: SObj) => {
  if (o.type === "sign") return o.props?.style ?? "flat";
  if (isCart(o)) return cartStyle(o.props?.style).key;
  if (DOORS.some((d) => d.type === o.type)) return o.type;
  return o.props?.variant ?? VARIANTS[o.type]?.[0]?.k ?? "";
};

/** 「加入門口擺設」的項目 */
const ADDS: { type: string; n: string; v?: string }[] = [
  { type: "sign", n: "招牌" },
  { type: "awning", n: "遮雨棚" },
  { type: "bladesign", n: "側招牌" },
  { type: "doorplate", n: "門牌" },
  { type: "outlamp", n: "招牌燈" },
  { type: "plant", n: "盆栽" },
  { type: "plant", n: "花槽", v: "flower" },
  { type: "menuboard", n: "立牌菜單" },
  { type: "doormat", n: "腳踏墊" },
  { type: "outtable", n: "戶外座位" },
  { type: "benchseat", n: "長椅" },
  { type: "flag", n: "廣告旗" },
];

/** 騎樓攤車的「加入擺設」 */
const ARC_ADDS: { type: string; n: string; v?: string }[] = [
  { type: "minifridge", n: "小冰箱" },
  { type: "cooler", n: "冰桶" },
  { type: "foldtable", n: "摺疊桌" },
  { type: "plasticstool", n: "塑膠椅" },
  { type: "umbrella", n: "大陽傘" },
  { type: "menuboard", n: "立牌菜單" },
  { type: "flag", n: "廣告旗" },
  { type: "queue", n: "排隊欄柱" },
  { type: "banner", n: "品牌布條" },
  { type: "stringlights", n: "燈串" },
  { type: "plant", n: "盆栽" },
  { type: "trash", n: "垃圾桶" },
];

/** 騎樓後方店家門面 */
const STOREFRONTS: [string, string][] = [["shutter", "鐵捲門"], ["glass", "玻璃門"], ["wood", "木門"], ["open", "開放"]];

// ───────── 幾何

const WALL_TYPES = new Set(["facade", "opening"]);
const onGround = (o: SObj) => ["door", "glassdoor", "shutter"].includes(o.type);
const isWallItem = (o: SObj) => WALL_TYPES.has(mountOf(o));

function frontOf(app: App) {
  const s = app.s;
  if (app.p.mode === "arcade") {
    // 騎樓攤車：正面看過去是騎樓，後面是店家牆面（騎樓最裡面）
    const b = bbox(polyOf(s));
    return { e: null, b, x0: b.minX, x1: b.maxX, z: b.minZ, arc: true };
  }
  if (!s.space.walls) return null;
  const poly = polyOf(s);
  const b = bbox(poly);
  const e = edges(poly)
    .filter((x) => Math.abs(x.a[1] - b.maxZ) < 0.01 && Math.abs(x.b[1] - b.maxZ) < 0.01)
    .sort((a, c) => c.len - a.len)[0];
  if (!e) return null;
  return { e: e as typeof e | null, b, x0: Math.min(e.a[0], e.b[0]), x1: Math.max(e.a[0], e.b[0]), z: e.a[1], arc: false };
}

export const studioAvailable = (app: App) => (app.p.mode === "interior" || app.p.mode === "arcade") && !!frontOf(app);

/** 立面圖上要畫的物件（由遠到近） */
function frontObjects(app: App) {
  const f = frontOf(app)!;
  const s = app.s;
  const wallZ = f.arc ? -1e9 : f.z + s.space.wall * 0.5;
  const list = s.objects.filter((o) => {
    if (o.hidden || isZone(o.type) || o.parentId) return false;
    const m = mountOf(o);
    if (m === "opening") return !!f.e && o.props?.wall === f.e.i;
    if (m === "facade") return !!f.e && (o.props?.wall === f.e.i || o.z > f.z);
    return m === "floor" && o.z > wallZ;
  });
  const rank = (o: SObj) => (mountOf(o) === "opening" ? 0 : mountOf(o) === "facade" ? (o.type === "awning" ? 2 : 1) : 3);
  return list.sort((a, b) => rank(a) - rank(b) || a.z - b.z);
}

/** 正面看到的寬度（旋轉 90° 的物件看到的是深度） */
const faceW = (o: SObj) => {
  const r = (o.rot * Math.PI) / 180;
  return Math.abs(Math.cos(r)) * o.w + Math.abs(Math.sin(r)) * o.d;
};

/** 物件在立面圖上的範圍（公尺） */
function extent(o: SObj) {
  const w = faceW(o);
  let y0 = o.y;
  let y1 = o.y + o.h;
  let hw = w / 2;
  if (o.type === "awning" && o.props?.variant !== "box") y0 -= 0.16;
  if (o.type === "outtable") {
    y1 = Math.max(y1, 2.25);
    hw = Math.max(hw, Math.min(o.w, o.d) * 0.95 + 0.25);
  }
  if (o.type === "bladesign") hw = Math.max(0.12, (o.props?.variant === "round" || !o.props?.variant ? Math.min(o.w, o.h) / 2 : o.w / 2) * 0.5);
  if (o.type === "doormat") y1 = Math.max(y1, 0.04);
  if (isCart(o)) {
    y1 = o.y + cartTotalH(o);
    if (canopyOf(o) === "umbrella") hw = Math.max(hw, Math.max(0.8, o.w * 1.05) / 2 + 0.1);
    if (canopyOf(o) === "awning" || canopyOf(o) === "roof") hw += 0.15;
  }
  return { x0: o.x - hw, x1: o.x + hw, y0, y1 };
}

// ───────── 繪圖（單位：公分；原點在物件底部中央，往上是負 y）

interface Look {
  brand: App["p"]["brand"];
  frame: string;
  logo: string | null;
  /** 物件圖片的網址（還沒讀到回傳 undefined） */
  img?: (id: string) => string | undefined;
}

const n1 = (v: number) => Math.round(v * 10) / 10;
const rect = (x: number, y: number, w: number, h: number, a: string) => `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(Math.max(0, w))}" height="${n1(Math.max(0, h))}" ${a}/>`;

function signText(text: string, sub: string, cx: number, cy: number, maxW: number, H: number, fg: string, size: number, extra = "") {
  const len = Math.max(1, [...text].length);
  const main = Math.min(H * (sub ? 0.44 : 0.56) * size, (maxW / len) * 1.05);
  const subS = Math.min(H * 0.2 * size, (maxW / Math.max(1, sub.length)) * 1.7);
  const my = sub ? cy - H * 0.08 : cy;
  return `<text x="${n1(cx)}" y="${n1(my)}" font-size="${n1(main)}" fill="${fg}" font-weight="800" text-anchor="middle" dominant-baseline="central" ${extra}>${esc(text)}</text>${sub ? `<text x="${n1(cx)}" y="${n1(cy + H * 0.27)}" font-size="${n1(subS)}" fill="${fg}" font-weight="600" text-anchor="middle" dominant-baseline="central" opacity=".85" ${extra}>${esc(sub)}</text>` : ""}`;
}

function art(o: SObj, L: Look): string {
  const W = faceW(o) * 100;
  const H = o.h * 100;
  const p = o.props ?? {};
  const b = L.brand;
  const prim = b.primary;
  const v = variantOf(o);
  switch (o.type) {
    case "sign": {
      if (p.style === "picture") {
        const u = o.texture ? L.img?.(o.texture) : undefined;
        const fc = o.color2 || "#2a2a28";
        if (p.shape === "round") {
          const r = Math.min(W, H) / 2;
          return `<circle cx="0" cy="${n1(-H / 2)}" r="${n1(r + 2)}" fill="${fc}"/>` + (u ? `<clipPath id="fsc-${o.id}"><circle cx="0" cy="${n1(-H / 2)}" r="${n1(r - 0.5)}"/></clipPath><image href="${u}" x="${n1(-r)}" y="${n1(-H / 2 - r)}" width="${n1(r * 2)}" height="${n1(r * 2)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#fsc-${o.id})"/>` : "");
        }
        return rect(-W / 2, -H, W, H, `fill="${fc}" rx="1"`) + (u ? `<image href="${u}" x="${n1(-W / 2 + 1.5)}" y="${n1(-H + 1.5)}" width="${n1(W - 3)}" height="${n1(H - 3)}" preserveAspectRatio="xMidYMid slice"/>` : `<text x="0" y="${n1(-H / 2)}" font-size="${n1(Math.min(H * 0.3, 24))}" fill="#fff" text-anchor="middle" dominant-baseline="central">選一張圖片</text>`);
      }
      const bg = p.bg ?? prim;
      const fg = readableOn(bg, p.fg ?? b.accent);
      const text = p.text || b.nameZh || "店名";
      const sub = p.sub ?? (b.nameEn || b.slogan || "");
      const size = (p.size ?? 100) / 100;
      const logoOn = !!L.logo && p.logo !== "none";
      const ls = logoOn && p.logo !== "top" ? H * 0.78 : 0;
      const cx = ls ? (W * 0.06 + ls + H * 0.15 - W / 2 + W * 0.44) / 2 : 0;
      const maxW = ls ? W * 0.94 - (W * 0.06 + ls + H * 0.15) : W * 0.86;
      const logo = logoOn ? (p.logo === "top" ? `<image data-logo href="${L.logo}" x="${n1(-H * 0.21)}" y="${n1(-H * 0.94)}" width="${n1(H * 0.42)}" height="${n1(H * 0.42)}" preserveAspectRatio="xMidYMid meet"/>` : `<image data-logo href="${L.logo}" x="${n1(-W / 2 + W * 0.06)}" y="${n1(-H + H * 0.11)}" width="${n1(ls)}" height="${n1(ls)}" preserveAspectRatio="xMidYMid meet"/>`) : "";
      const ty = p.logo === "top" && logoOn ? -H * 0.3 : -H / 2;
      if (v === "letters" || v === "neon") {
        const glow = v === "neon" ? `filter="url(#fs-glow)"` : `stroke="#000" stroke-opacity=".25" stroke-width="${n1(H * 0.02)}" paint-order="stroke"`;
        return rect(-W / 2, -H, W, H, `fill="${p.panel ?? "#2b2b2b"}" opacity="${v === "neon" ? 1 : 0.9}" rx="2"`) + logo + signText(text, sub, cx, ty, maxW, H, fg, size, glow);
      }
      if (v === "banner")
        return rect(-W / 2, -H, W, H, `fill="${bg}"`) + rect(-W / 2 - 5, -H - 2, W + 10, 3, `fill="#8a6440"`) + rect(-W / 2 - 5, -1, W + 10, 3, `fill="#8a6440"`) + logo + signText(text, sub, cx, ty, maxW, H, fg, size);
      const frame = v === "wood" ? o.color2 || "#7a5a3a" : o.color2 || "#2a2a28";
      const grain = v === "wood" ? Array.from({ length: Math.floor(H / 6) }, (_, i) => rect(-W / 2, -H + i * 6 + 2, W, 1.2, `fill="#000" opacity=".1"`)).join("") : "";
      const lit = v === "lightbox" ? rect(-W / 2 + 3, -H + 3, W - 6, H - 6, `fill="#fff" opacity=".16"`) : "";
      const border = p.border !== false ? rect(-W / 2 + H * 0.06, -H + H * 0.06, W - H * 0.12, H * 0.88, `fill="none" stroke="${fg}" stroke-opacity=".8" stroke-width="${n1(Math.max(1.5, H * 0.03))}" rx="${n1(H * 0.06)}"`) : "";
      return rect(-W / 2 - 2, -H - 2, W + 4, H + 4, `fill="${frame}" rx="3"`) + rect(-W / 2, -H, W, H, `fill="${bg}" rx="2"`) + grain + lit + border + logo + signText(text, sub, cx, ty, maxW, H, fg, size, v === "lightbox" ? `filter="url(#fs-soft)"` : "");
    }
    case "awning": {
      const c1 = o.color || prim;
      const c2 = v === "stripe" ? o.color2 || "#ffffff" : c1;
      if (v === "box") return rect(-W / 2, -H, W, 12, `fill="${c1}" rx="2"`) + rect(-W / 2, -H + 12, W, 2, `fill="#fff4d6" opacity=".7"`) + `<path d="M${n1(-W / 2 + 15)} ${n1(-H + 2)} L${n1(-W / 2 + 15)} ${n1(-H - 45)} M${n1(W / 2 - 15)} ${n1(-H + 2)} L${n1(W / 2 - 15)} ${n1(-H - 45)}" stroke="#18191a" stroke-width="1.6"/>`;
      const n = Math.max(4, Math.round(W / 30));
      const sw = W / n;
      let out = "";
      for (let i = 0; i < n; i++) {
        const c = i % 2 ? c2 : c1;
        out += rect(-W / 2 + i * sw - 0.2, -H, sw + 0.4, H, `fill="${c}"`);
        if (v === "scallop") out += `<path d="M${n1(-W / 2 + i * sw)} 0 a${n1(sw / 2)} ${n1(sw / 2)} 0 0 0 ${n1(sw)} 0 z" fill="${c1}"/>`;
        else out += rect(-W / 2 + i * sw - 0.2, 0, sw + 0.4, 16, `fill="${c}"`);
      }
      return out + rect(-W / 2, -H, W, H * 0.35, `fill="#000" opacity=".08"`) + rect(-W / 2, -H - 3, W, 4, `fill="#18191a"`);
    }
    case "bladesign": {
      const col = o.color || prim;
      const t = esc([...(p.text || b.nameZh || "店")][0] ?? "店");
      if (v === "square" || v === "vertical") {
        const ww = Math.max(12, W * 0.5);
        return rect(-2, -H - 6, 4, 10, `fill="#18191a"`) + rect(-ww / 2, -H, ww, H, `fill="${col}" rx="2"`) + rect(-ww / 2, -H, ww * 0.25, H, `fill="#000" opacity=".15"`) + `<text x="0" y="${n1(-H / 2)}" font-size="${n1(Math.min(ww * 0.7, H * 0.4))}" fill="${b.accent}" font-weight="800" text-anchor="middle" dominant-baseline="central">${t}</text>`;
      }
      const r = Math.min(W, H) / 2;
      return rect(-2, -H - 4, 4, 8, `fill="#18191a"`) + `<ellipse cx="0" cy="${n1(-r)}" rx="${n1(r * 0.5)}" ry="${n1(r)}" fill="${col}"/><ellipse cx="${n1(-r * 0.12)}" cy="${n1(-r)}" rx="${n1(r * 0.36)}" ry="${n1(r * 0.86)}" fill="#fff" opacity=".18"/><text x="0" y="${n1(-r)}" font-size="${n1(r * 0.7)}" fill="${b.accent}" font-weight="800" text-anchor="middle" dominant-baseline="central">${t}</text>`;
    }
    case "doorplate": {
      const bg = p.bg ?? (v === "wood" ? "#8a6440" : v === "metal" ? "#c9ccce" : o.color || prim);
      const fg = p.fg ?? (v === "metal" ? "#2b2b2b" : "#ffffff");
      const text = esc(p.text || "1 號");
      const fs = Math.min(H * 0.42, (W * 0.85) / Math.max(1, [...(p.text || "1 號")].length) * 1.1);
      const shape = v === "round" ? `<circle cx="0" cy="${n1(-H / 2)}" r="${n1(Math.min(W, H) / 2)}" fill="${bg}" stroke="${fg}" stroke-opacity=".6" stroke-width="1"/>` : rect(-W / 2, -H, W, H, `fill="${bg}" rx="${v === "wood" ? 3 : 1.5}" ${v === "wood" ? "" : `stroke="${fg}" stroke-opacity=".6" stroke-width="1"`}`);
      return shape + `<text x="0" y="${n1(-H / 2)}" font-size="${n1(fs)}" fill="${fg}" font-weight="700" text-anchor="middle" dominant-baseline="central">${text}</text>`;
    }
    case "outlamp": {
      const c = o.color || "#1f2321";
      if (v === "lantern") return rect(-1, -H, 2, 8, `fill="${c}"`) + `<ellipse cx="0" cy="${n1(-H * 0.45)}" rx="${n1(W * 0.42)}" ry="${n1(H * 0.38)}" fill="${o.color2 || "#c8382d"}"/>` + rect(-W * 0.2, -H * 0.86, W * 0.4, 3, `fill="${c}"`) + rect(-W * 0.2, -H * 0.1, W * 0.4, 3, `fill="${c}"`) + `<path d="M${n1(-W * 0.3)} ${n1(-H * 0.45)}h${n1(W * 0.6)}" stroke="#000" opacity=".2"/>`;
      if (v === "globe") return rect(-5, -H * 0.85, 10, 14, `fill="${c}" rx="1"`) + `<circle cx="0" cy="${n1(-H * 0.45)}" r="${n1(Math.min(W, H) * 0.36)}" fill="#fff6dc" stroke="#e8d9a8"/>`;
      if (v === "bar") return rect(-W / 2, -H, W, H * 0.5, `fill="${c}" rx="1"`) + `<path d="M${n1(-W / 2)} ${n1(-H / 2)} L${n1(W / 2)} ${n1(-H / 2)} L${n1(W / 2 + 10)} ${n1(H * 2)} L${n1(-W / 2 - 10)} ${n1(H * 2)} z" fill="url(#fs-beam)"/>`;
      return rect(-5, -H, 10, 10, `fill="${c}" rx="1"`) + `<path d="M0 ${n1(-H + 5)} C ${n1(W * 0.4)} ${n1(-H + 5)}, ${n1(W * 0.4)} ${n1(-H * 0.5)}, 0 ${n1(-H * 0.35)}" fill="none" stroke="${c}" stroke-width="2.4"/><path d="M${n1(-W * 0.3)} ${n1(-H * 0.12)} L${n1(-W * 0.1)} ${n1(-H * 0.4)} L${n1(W * 0.1)} ${n1(-H * 0.4)} L${n1(W * 0.3)} ${n1(-H * 0.12)} z" fill="${c}"/><path d="M${n1(-W * 0.3)} ${n1(-H * 0.12)} L${n1(W * 0.3)} ${n1(-H * 0.12)} L${n1(W * 0.9)} ${n1(H * 1.2)} L${n1(-W * 0.9)} ${n1(H * 1.2)} z" fill="url(#fs-beam)"/>`;
    }
    case "glassdoor":
      return rect(-W / 2, -H, W, H, `fill="${L.frame}" rx="1"`) + rect(-W / 2 + 5, -H + 5, W - 10, H - 7, `fill="url(#fs-glass)"`) + rect(W * 0.25, -H * 0.6, 3, H * 0.25, `fill="#d9dcde" rx="1.5"`);
    case "door": {
      const c = o.color || "#7a5536";
      return rect(-W / 2, -H, W, H, `fill="${L.frame}"`) + rect(-W / 2 + 4, -H + 4, W - 8, H - 4, `fill="${c}"`) + rect(-W / 2 + 12, -H + 14, W - 24, H * 0.38, `fill="none" stroke="#000" stroke-opacity=".2" stroke-width="2"`) + rect(-W / 2 + 12, -H * 0.46, W - 24, H * 0.36, `fill="none" stroke="#000" stroke-opacity=".2" stroke-width="2"`) + `<circle cx="${n1(W / 2 - 12)}" cy="${n1(-H * 0.48)}" r="3" fill="#d7c08a"/>`;
    }
    case "window":
    case "bigwindow": {
      const c = o.color || L.frame;
      const n = o.type === "bigwindow" ? Math.max(1, Math.round(W / 120)) : 2;
      let m = "";
      for (let i = 1; i < n; i++) m += rect(-W / 2 + (W * i) / n - 2, -H, 4, H, `fill="${c}"`);
      if (o.type === "window") m += rect(-W / 2, -H / 2 - 2, W, 4, `fill="${c}"`);
      return rect(-W / 2, -H, W, H, `fill="${c}" rx="1"`) + rect(-W / 2 + 5, -H + 5, W - 10, H - 10, `fill="url(#fs-glass)"`) + m + rect(-W / 2 - 4, -4, W + 8, 5, `fill="#000" opacity=".15"`);
    }
    case "takeout":
      return rect(-W / 2, -H, W, H, `fill="${L.frame}"`) + rect(-W / 2 + 5, -H + 5, W - 10, H - 14, `fill="url(#fs-glass)"`) + rect(-2, -H + 5, 4, H - 14, `fill="${L.frame}"`) + rect(-W / 2 - 8, -9, W + 16, 9, `fill="${o.color || "#c5a47e"}" rx="1"`);
    case "shutter": {
      if (p.open !== false) return rect(-W / 2, -H, W, H, `fill="#cfd8d6"`) + rect(-W / 2, -H, W, H * 0.12, `fill="${L.frame}"`) + rect(-W / 2, -H * 0.88, W, H * 0.88, `fill="url(#fs-glass)" opacity=".6"`);
      let l = "";
      for (let y = 6; y < H; y += 7) l += rect(-W / 2, -H + y, W, 1.2, `fill="#000" opacity=".15"`);
      return rect(-W / 2, -H, W, H, `fill="${o.color || "#b9bcbd"}"`) + l;
    }
    case "plant": {
      const pot = o.color || (v === "flower" ? "#8a6440" : "#e8dfcf");
      if (v === "flower") {
        const ph = Math.min(35, H * 0.55);
        let fl = "";
        const cols = [o.color2 || "#e8728a", "#f2c14e", "#ffffff", "#b07cc6"];
        const n = Math.max(4, Math.round(W / 10));
        for (let i = 0; i < n; i++) {
          const x = -W / 2 + 6 + ((W - 12) * (i + 0.5)) / n;
          fl += `<circle cx="${n1(x)}" cy="${n1(-ph - 6)}" r="${n1(Math.min(7, W / n))}" fill="#4f7f5c"/><circle cx="${n1(x + 2)}" cy="${n1(-Math.min(H - 3, ph + 18))}" r="${n1(Math.min(4, W / n / 2))}" fill="${cols[i % cols.length]}"/>`;
        }
        return fl + rect(-W / 2, -ph, W, ph, `fill="${pot}" rx="2"`);
      }
      const ph = v === "tree" ? Math.min(50, H * 0.28) : Math.min(38, H * 0.35);
      const potEl = v === "tree" ? rect(-W * 0.7 / 2 - 4, -ph, W * 0.7 + 8, ph, `fill="${pot}" rx="2"`) : `<path d="M${n1(-W * 0.36)} ${n1(-ph)} L${n1(W * 0.36)} ${n1(-ph)} L${n1(W * 0.28)} 0 L${n1(-W * 0.28)} 0 z" fill="${pot}"/>`;
      if (v === "tall") {
        let bl = "";
        for (let i = 0; i < 7; i++) {
          const x = (i - 3) * W * 0.07;
          const hh = (H - ph) * (0.6 + ((i * 7) % 4) * 0.12);
          bl += `<path d="M${n1(x - 3)} ${n1(-ph)} Q ${n1(x + (i - 3) * 2)} ${n1(-ph - hh * 0.6)} ${n1(x + (i - 3) * 1.5)} ${n1(-ph - hh)} Q ${n1(x + 3)} ${n1(-ph - hh * 0.5)} ${n1(x + 3)} ${n1(-ph)} z" fill="${i % 2 ? "#4f7f5c" : "#7fae7d"}"/>`;
        }
        return bl + potEl;
      }
      if (v === "tree") {
        const tr = (H - ph) * 0.55;
        const cr = Math.max(20, W * 0.48);
        return rect(-2.5, -ph - tr, 5, tr, `fill="#6b5236"`) + `<circle cx="0" cy="${n1(-ph - tr - cr * 0.55)}" r="${n1(cr)}" fill="#7b9a63"/><circle cx="${n1(-cr * 0.45)}" cy="${n1(-ph - tr - cr * 0.2)}" r="${n1(cr * 0.6)}" fill="#8aa36f"/><circle cx="${n1(cr * 0.5)}" cy="${n1(-ph - tr - cr * 0.35)}" r="${n1(cr * 0.55)}" fill="#5f8556"/>` + potEl;
      }
      const r = W * 0.42;
      return `<circle cx="0" cy="${n1(-H + r)}" r="${n1(r)}" fill="#5f8f6e"/><circle cx="${n1(-r * 0.55)}" cy="${n1(-H + r * 1.8)}" r="${n1(r * 0.8)}" fill="#7fae7d"/><circle cx="${n1(r * 0.55)}" cy="${n1(-H + r * 1.7)}" r="${n1(r * 0.75)}" fill="#5f8f6e"/>` + rect(-1.5, -ph - 10, 3, 10, `fill="#6b5236"`) + potEl;
    }
    case "menuboard": {
      const c = o.color || "#6e4f36";
      const lines = (x: number, y: number, w: number, h: number) => Array.from({ length: 4 }, (_, i) => rect(x + w * 0.15, y + h * (0.25 + i * 0.17), w * (i % 2 ? 0.5 : 0.7), 1.6, `fill="#fff" opacity=".7"`)).join("");
      if (v === "easel") {
        const bh = H * 0.55;
        return `<path d="M${n1(-W * 0.42)} 0 L${n1(-W * 0.1)} ${n1(-H)} M${n1(W * 0.42)} 0 L${n1(W * 0.1)} ${n1(-H)}" stroke="${c}" stroke-width="3.5"/>` + rect(-W * 0.46, -H * 0.3 - bh, W * 0.92, bh, `fill="#2b3a33" stroke="${c}" stroke-width="2.5"`) + lines(-W * 0.46, -H * 0.3 - bh, W * 0.92, bh) + rect(-W / 2, -H * 0.3, W, 3, `fill="${c}"`);
      }
      if (v === "standee") {
        const t = esc(p.text || b.nameZh || "");
        return rect(-W * 0.45, -5, W * 0.9, 5, `fill="#18191a"`) + rect(-W / 2, -H, W, H - 5, `fill="${o.color2 || "#f7f3ea"}" stroke="#d4cdbf"`) + rect(-W / 2, -H, W, H * 0.3, `fill="${prim}"`) + `<text x="0" y="${n1(-H * 0.85)}" font-size="${n1(Math.min(W * 0.16, 10))}" fill="#fff" font-weight="800" text-anchor="middle" dominant-baseline="central">${t}</text>` + Array.from({ length: 5 }, (_, i) => rect(-W * 0.35, -H * 0.6 + i * H * 0.1, W * (i % 2 ? 0.45 : 0.7), 1.6, `fill="#6b6b6b" opacity=".6"`)).join("");
      }
      return `<path d="M${n1(-W / 2)} 0 L${n1(-W * 0.38)} ${n1(-H)} L${n1(W * 0.38)} ${n1(-H)} L${n1(W / 2)} 0 z" fill="${c}"/><path d="M${n1(-W * 0.42)} ${n1(-5)} L${n1(-W * 0.33)} ${n1(-H + 6)} L${n1(W * 0.33)} ${n1(-H + 6)} L${n1(W * 0.42)} ${n1(-5)} z" fill="#2b3a33"/>` + lines(-W * 0.35, -H + 6, W * 0.7, H - 12);
    }
    case "doormat": {
      const c = o.color || (v === "coir" ? "#b08a55" : "#4a4038");
      return rect(-W / 2, -Math.max(3, H), W, Math.max(3, H), `fill="${c}" rx="1"`) + (v === "logo" ? rect(-W * 0.3, -2.2, W * 0.6, 1, `fill="${o.color2 || "#f1e9d8"}"`) : "");
    }
    case "outtable": {
      const r = Math.min(o.w, o.d) * 50;
      const uc = o.color || b.secondary;
      const chair = (sx: number) => `<path d="M${n1(sx * (r + 15) - 18)} -45 h36 M${n1(sx * (r + 15) - 16)} -45 v45 M${n1(sx * (r + 15) + 16)} -45 v45 M${n1(sx * (r + 15) + sx * 16)} -45 v-38" stroke="#b8925f" stroke-width="3"/>`;
      return chair(-1) + chair(1) + rect(-1.2, -205, 2.4, 205, `fill="#a9aeb2"`) + `<path d="M${n1(-r * 1.9)} -190 L0 -225 L${n1(r * 1.9)} -190 z" fill="${uc}"/>` + rect(-r * 0.95, -H, r * 1.9, 3, `fill="#c5a47e"`) + rect(-1.5, -H, 3, H, `fill="#18191a"`);
    }
    case "benchseat":
      return rect(-W / 2, -H, W, 5, `fill="${o.color || "#c5a47e"}" rx="1"`) + rect(-W / 2 + 6, -H + 5, 4, H - 5, `fill="#6b5236"`) + rect(W / 2 - 10, -H + 5, 4, H - 5, `fill="#6b5236"`);
    case "flag": {
      const t = esc(p.text || b.nameZh || "");
      return rect(-1, -H, 2, H, `fill="#a9aeb2"`) + `<path d="M1 ${n1(-H + 5)} h${n1(W * 0.8)} v${n1(H * 0.72)} q ${n1(-W * 0.4)} 8 ${n1(-W * 0.8)} 0 z" fill="${o.color || prim}"/><text x="${n1(W * 0.4)}" y="${n1(-H * 0.6)}" font-size="${n1(Math.min(W * 0.5, 12))}" fill="${readableOn(o.color || prim)}" font-weight="800" text-anchor="middle" writing-mode="tb">${t}</text>`;
    }
    case "cart": {
      const st = cartStyle(p.style);
      const kind = canopyOf(o);
      const body = o.color || prim;
      const trim = o.color2 || "#efe5d1";
      const cc = p.canopyColor || st.canopyColor || b.secondary;
      const T = cartTotalH(o) * 100;
      const nW = p.wheels ?? st.wheels;
      const bs = cartBase(st.key);
      const wr = bs === "bike" || bs === "tricycle" ? 22 : 12;
      const lift = nW ? Math.min(wr + 4, H * 0.3) : 0;
      const text = esc(p.signText ?? b.nameZh ?? "");
      const steel = bs === "steel" || o.material === "steel";
      const tri = bs === "tricycle" || bs === "bike";
      // 三輪車、腳踏車：前方餐箱（右邊）＋後方腳踏車（左邊）
      const fullW = W;
      const draw = (W: number) => {
      let out = "";
      // 遮棚支柱
      if (["awning", "flat", "signbox", "roof"].includes(kind)) for (const sx of [-1, 1]) out += rect(sx * (W / 2 - 4) - 2, -T + 10, 4, T - H, `fill="#2b2b2b"`);
      // 車體
      if (kind === "box") out += rect(-W / 2, -T, W, T - lift, `fill="${body}" rx="6"`) + rect(-W / 2 + 12, -T + 40, W - 24, T - H - 50, `fill="url(#fs-glass)"`) + rect(-W / 2 - 4, -T + 36, W + 8, 6, `fill="${trim}"`);
      else out += rect(-W / 2, -H, W, H - lift, `fill="${body}" rx="${st.key === "coffee" ? 14 : 4}"`) + (steel ? rect(-W / 2 + 8, -H - 40, W - 16, 40, `fill="url(#fs-glass)" stroke="#a9aeb2" stroke-width="2"`) : "") + rect(-W / 2 - 5, -H - 4, W + 10, 6, `fill="${steel ? "#c9ccce" : "#c5a47e"}" rx="1"`) + rect(-W / 2, -lift - (H - lift) * 0.22, W, 5, `fill="${trim}"`) + (steel && p.band !== false ? rect(-W / 2, -H + 6, W, 7, `fill="${p.bandColor || b.primary}"`) + rect(-W / 2, -lift - 6, W, 6, `fill="${p.bandColor || b.primary}"`) : "");
      if (p.bodySign !== false && kind !== "box") out += `<text x="0" y="${n1(-lift - (H - lift) * 0.58)}" font-size="${n1(Math.min(H * 0.24, (W * 0.8) / Math.max(1, [...(p.signText ?? b.nameZh ?? "")].length)))}" fill="${readableOn(body, trim)}" font-weight="800" text-anchor="middle" dominant-baseline="central">${text}</text>`;
      // 輪子
      if (nW) for (const x of nW === 2 || nW === 3 ? [-W * 0.3, W * 0.3] : [-W / 2 + 18, W / 2 - 18]) out += `<circle cx="${n1(x)}" cy="${n1(-wr)}" r="${wr}" fill="#2b2b2b"/><circle cx="${n1(x)}" cy="${n1(-wr)}" r="${n1(wr * 0.4)}" fill="#9a9c98"/>`;
      // 遮棚
      if (kind === "awning") {
        const n = Math.max(4, Math.round((W + 20) / 25));
        const sw = (W + 20) / n;
        for (let i = 0; i < n; i++) out += rect(-W / 2 - 10 + i * sw - 0.2, -T, sw + 0.4, 34, `fill="${i % 2 ? "#ffffff" : cc}"`) + `<path d="M${n1(-W / 2 - 10 + i * sw)} -${n1(T - 34)} a${n1(sw / 2)} ${n1(sw / 2)} 0 0 0 ${n1(sw)} 0 z" fill="${i % 2 ? "#ffffff" : cc}"/>`;
      } else if (kind === "roof") {
        out += `<path d="M${n1(-W / 2 - 18)} ${n1(-T + 30)} L${n1(-W / 2 + 6)} ${n1(-T)} L${n1(W / 2 - 6)} ${n1(-T)} L${n1(W / 2 + 18)} ${n1(-T + 30)} z" fill="${cc}"/>`;
        if (p.noren !== false) {
          const nc = p.norenColor || "#24364a";
          for (let i = 0; i < 3; i++) out += rect(-W / 2 + 8 + ((W - 16) / 3) * i + 1, -T + 30, (W - 16) / 3 - 2, 34, `fill="${nc}"`);
          if (p.norenText) out += `<text x="0" y="${n1(-T + 48)}" font-size="14" fill="#fff" font-weight="700" text-anchor="middle" dominant-baseline="central">${esc(p.norenText)}</text>`;
        }
        if (p.lantern !== false) out += `<ellipse cx="${n1(W / 2 + 6)}" cy="${n1(-T + 58)}" rx="10" ry="14" fill="#c8382d"/>`;
      } else if (kind === "flat") out += rect(-W / 2 - 8, -T, W + 16, 10, `fill="${cc}" rx="2"`);
      else if (kind === "signbox") out += rect(-W / 2, -T, W, 34, `fill="${cc}" rx="2"`) + `<text x="0" y="${n1(-T + 17)}" font-size="${n1(Math.min(22, W / Math.max(2, [...(p.signText ?? b.nameZh ?? "")].length)))}" fill="${readableOn(cc)}" font-weight="800" text-anchor="middle" dominant-baseline="central">${text}</text>`;
      else if (kind === "umbrella") {
        const R = Math.max(80, W * 1.05) / 2;
        const px = W * 0.3;
        out += rect(px - 1.5, -T + 15, 3, T - H - 15, `fill="#a9aeb2"`) + `<path d="M${n1(px - R)} ${n1(-T + 30)} Q ${n1(px)} ${n1(-T - 12)} ${n1(px + R)} ${n1(-T + 30)} z" fill="${cc}"/>`;
      } else if (kind === "box") out += rect(-W / 2 + 6, -T + 6, W - 12, 26, `fill="${cc}" rx="2"`) + `<text x="0" y="${n1(-T + 19)}" font-size="${n1(Math.min(18, W / Math.max(2, [...(p.signText ?? b.nameZh ?? "")].length)))}" fill="${readableOn(cc)}" font-weight="800" text-anchor="middle" dominant-baseline="central">${text}</text>`;
      if (p.stringLights) for (let i = 0; i < 7; i++) out += `<circle cx="${n1(-W / 2 + (W * (i + 0.5)) / 7)}" cy="${n1(-T + 44 + Math.sin((i / 6) * Math.PI) * 8)}" r="3" fill="#ffe7a3"/>`;
      return out;
      };
      if (!tri) return draw(W);
      const bw = fullW * (bs === "bike" ? 0.48 : 0.58);
      const bx = fullW / 2 - bw / 2;
      const rx = -fullW / 2 + 32;
      const fc = p.frameColor || "#2f3432";
      const seat = [rx + 28, -85];
      const crank = [rx + 42, -30];
      const head = [bx - bw / 2 - 2, -85];
      const ln = (a: number[], c: number[], w = 3.5) => `<line x1="${n1(a[0])}" y1="${n1(a[1])}" x2="${n1(c[0])}" y2="${n1(c[1])}" stroke="${fc}" stroke-width="${w}" stroke-linecap="round"/>`;
      const bike = `<circle cx="${n1(rx)}" cy="-30" r="30" fill="none" stroke="#2b2b2b" stroke-width="5"/><circle cx="${n1(rx)}" cy="-30" r="4" fill="#9a9c98"/>` + ln([rx, -30], crank) + ln([rx, -30], seat) + ln(crank, seat) + ln(crank, [bx - bw / 2, -H * 0.55]) + ln(seat, head) + ln(head, [bx - bw / 2, -H * 0.45]) + rect(seat[0] - 12, seat[1] - 4, 24, 5, `fill="#1f1f1f" rx="2"`) + ln([head[0], head[1] - 6], [head[0] - 10, head[1] - 8], 3);
      return bike + `<g transform="translate(${n1(bx)} 0)">${draw(bw)}</g>`;
    }
    case "minifridge":
      return rect(-W / 2, -H, W, H, `fill="${o.color || "#e9ecec"}" stroke="#b9bcbd" rx="3"`) + rect(-W / 2 + 5, -H + 5, W - 10, H - 20, `fill="url(#fs-glass)"`) + [0.3, 0.55, 0.8].map((k) => rect(-W / 2 + 8, -H + 5 + (H - 20) * k - 2, W - 16, 2, `fill="#9aa"`) + [0, 1, 2].map((j) => rect(-W / 2 + 10 + j * ((W - 20) / 3), -H + 5 + (H - 20) * k - 14, 6, 12, `fill="${["#c8382d", "#f2c14e", "#3b82c4"][j]}" rx="1"`)).join("")).join("") + rect(-W / 2 + 6, -12, W - 12, 6, `fill="#2b2b2b" opacity=".6"`);
    case "cooler":
      return rect(-W / 2, -H, W, H, `fill="${o.color || "#3b82c4"}" rx="4"`) + rect(-W / 2 - 2, -H - 3, W + 4, 9, `fill="#f3f3f1" rx="3"`) + rect(-8, -H * 0.55, 16, 4, `fill="#fff" opacity=".8"`);
    case "foldtable":
      return rect(-W / 2, -H, W, 4, `fill="${o.color || "#e8e3d8"}" rx="1"`) + `<path d="M${n1(-W / 2 + 8)} ${n1(-H + 4)} L${n1(-W / 2 + 14)} 0 M${n1(W / 2 - 8)} ${n1(-H + 4)} L${n1(W / 2 - 14)} 0" stroke="#7a7d7c" stroke-width="2.5"/>`;
    case "plasticstool":
      return rect(-W / 2, -H, W, 5, `fill="${o.color || "#d64541"}" rx="2"`) + `<path d="M${n1(-W / 2 + 3)} ${n1(-H + 5)} L${n1(-W / 2 - 1)} 0 L${n1(-W / 2 + 6)} 0 L${n1(-W / 2 + 9)} ${n1(-H + 5)} z M${n1(W / 2 - 3)} ${n1(-H + 5)} L${n1(W / 2 + 1)} 0 L${n1(W / 2 - 6)} 0 L${n1(W / 2 - 9)} ${n1(-H + 5)} z" fill="${o.color || "#d64541"}"/>`;
    case "queue":
      return [-1, 1].map((sx) => rect(sx * (W / 2 - 3) - 2, -H, 4, H, `fill="#a9aeb2"`) + rect(sx * (W / 2 - 3) - 12, -3, 24, 3, `fill="#555"`)).join("") + rect(-W / 2 + 3, -H * 0.9, W - 6, 4, `fill="${o.color || "#c8382d"}"`);
    case "trash":
      return rect(-W / 2, -H, W, H, `fill="${o.color || "#6b6f6c"}" rx="4"`) + rect(-W / 2 - 2, -H - 3, W + 4, 6, `fill="#4a4d4b" rx="2"`);
    case "banner": {
      const t = esc(p.text || b.nameZh || "");
      return rect(-W / 2, -H, W, H, `fill="${o.color || prim}"`) + `<text x="0" y="${n1(-H / 2)}" font-size="${n1(Math.min(H * 0.6, (W * 0.85) / Math.max(1, [...(p.text || b.nameZh || "")].length)))}" fill="${readableOn(o.color || prim)}" font-weight="800" text-anchor="middle" dominant-baseline="central">${t}</text>`;
    }
    case "stringlights": {
      let l = `<path d="M${n1(-W / 2)} ${n1(-H)} Q 0 ${n1(-H + 30)} ${n1(W / 2)} ${n1(-H)}" fill="none" stroke="#333" stroke-width="1"/>`;
      const n = Math.max(5, Math.round(W / 30));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = -W / 2 + W * t;
        const y = -H + 2 * t * (1 - t) * 30 + 4;
        l += `<circle cx="${n1(x)}" cy="${n1(y)}" r="3.5" fill="#ffe7a3" stroke="#e0b94f" stroke-width=".8"/>`;
      }
      return l;
    }
    case "umbrella":
      return rect(-1.5, -H, 3, H, `fill="#a9aeb2"`) + `<path d="M${n1(-W / 2)} ${n1(-H + 30)} Q 0 ${n1(-H - 15)} ${n1(W / 2)} ${n1(-H + 30)} z" fill="${o.color || b.secondary}"/>` + rect(-25, -5, 50, 5, `fill="#555"`);
    default:
      return rect(-W / 2, -H, W, H, `fill="${o.color || spec(o.type).color || "#d6d2c8"}" stroke="#000" stroke-opacity=".2" rx="3"`) + `<text x="0" y="${n1(-H / 2)}" font-size="${n1(Math.min(14, W / Math.max(2, o.name.length)))}" fill="#333" text-anchor="middle" dominant-baseline="central">${esc(o.name)}</text>`;
  }
}

const DEFS = `<defs>
<linearGradient id="fs-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9f2f4"/><stop offset=".55" stop-color="#cfdfe3"/><stop offset=".56" stop-color="#e3eef0"/><stop offset="1" stop-color="#c3d5da"/></linearGradient>
<linearGradient id="fs-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c4" stop-opacity=".55"/><stop offset="1" stop-color="#fff2c4" stop-opacity="0"/></linearGradient>
<filter id="fs-glow" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="fs-soft" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation=".8" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<pattern id="fs-tile-white" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="#000" stroke-opacity=".08"/></pattern>
<pattern id="fs-tile-retro" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#000" stroke-opacity=".1"/><rect x="2" y="2" width="6" height="6" fill="#fff" opacity=".12"/></pattern>
<pattern id="fs-wood" width="14" height="300" patternUnits="userSpaceOnUse"><path d="M14 0V300" stroke="#000" stroke-opacity=".14"/><path d="M5 0V300" stroke="#000" stroke-opacity=".05"/></pattern>
<pattern id="fs-concrete" width="120" height="60" patternUnits="userSpaceOnUse"><path d="M120 0H0V60" fill="none" stroke="#000" stroke-opacity=".06"/><circle cx="30" cy="20" r="1" fill="#000" opacity=".08"/><circle cx="80" cy="45" r="1.2" fill="#000" opacity=".06"/></pattern>
<pattern id="fs-marble" width="160" height="120" patternUnits="userSpaceOnUse"><path d="M0 30 Q 40 10 80 40 T 160 30 M0 90 Q 50 70 100 100 T 160 95" fill="none" stroke="#000" stroke-opacity=".06"/></pattern>
</defs>`;

const PAT: Record<string, string> = { "tile-white": "fs-tile-white", "tile-retro": "fs-tile-retro", "wood-light": "fs-wood", "wood-dark": "fs-wood", concrete: "fs-concrete", marble: "fs-marble" };

/** 素材卡片的小圖 */
function thumb(o: SObj, L: Look) {
  const e = extent(o);
  const pad = Math.max(e.x1 - e.x0, e.y1 - e.y0) * 0.08 + 0.02;
  const x = (e.x0 - o.x - pad) * 100;
  const y = -(e.y1 - o.y + pad) * 100;
  const w = (e.x1 - e.x0 + pad * 2) * 100;
  const h = (e.y1 - e.y0 + pad * 2) * 100;
  const wallBg = isWallItem(o) ? `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" fill="#ece7dd"/>` : "";
  return `<svg viewBox="${n1(x)} ${n1(y + (o.y - e.y0 < 0 ? 0 : 0))} ${n1(w)} ${n1(h)}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${DEFS}${wallBg}<g transform="translate(0 ${n1(-(o.y - e.y0) * 100)})">${art(o, L)}</g></svg>`;
}

// ───────── 工作室

interface View {
  x: number;
  y: number;
  w: number;
  h: number;
}

class FrontStudio {
  app!: App;
  el: HTMLElement | null = null;
  sel: string | null = null;
  view: View | null = null;
  logo: string | null = null;
  private ptrs = new Map<number, { x: number; y: number }>();
  private act: null | { kind: "move" | "size" | "pan" | "pinch"; id?: string; sx: number; sy: number; o?: { x: number; y: number; w: number; d: number; h: number }; v: View; moved: boolean; d0?: number; c0?: [number, number] } = null;
  private lastTap = { t: 0, id: "" };
  private editing = false;
  /** 還沒手動縮放：畫面大小改變時自動看全部 */
  private auto = true;

  get open() {
    return !!this.el && !this.el.hidden;
  }

  show(app: App) {
    this.app = app;
    if (!studioAvailable(app)) return false;
    if (!this.el) this.build();
    this.el!.hidden = false;
    document.documentElement.classList.add("fs-on");
    this.place();
    this.sel = null;
    this.view = null;
    this.auto = true;
    this.el!.classList.remove("has-sel");
    const dl = this.el!.querySelector<HTMLElement>("[data-fs-done-l]");
    if (dl) dl.textContent = app.step === "facade" ? `完成・下一步：${nextStepName(app)}` : "完成・看 3D";
    const id = app.p.brand.logoId;
    this.logo = null;
    if (id)
      loadImageEl(id).then((im) => {
        if (im && app.p.brand.logoId === id) {
          this.logo = im.src;
          this.refresh();
        }
      });
    this.refresh();
    return true;
  }

  hide() {
    if (!this.el) return;
    this.el.hidden = true;
    document.documentElement.classList.remove("fs-on");
    this.hud("");
  }

  /** 工作室蓋在步驟列下方 */
  place() {
    if (!this.el) return;
    const st = document.querySelector<HTMLElement>("#steps");
    const top = document.querySelector<HTMLElement>(".top");
    const r = (st && st.getBoundingClientRect().height > 0 ? st : top)?.getBoundingClientRect();
    this.el.style.top = `${Math.max(0, Math.round(r ? r.bottom : 0))}px`;
  }

  private build() {
    const el = document.createElement("div");
    el.className = "fstudio";
    el.id = "fstudio";
    el.innerHTML = `<div class="fs-top"><div class="fs-title"><b>${icon("store", 18)} 正面設計</b><small>點一下招牌、門窗、盆栽…就能替換素材</small></div>
      <div class="fs-zoom"><button data-fs="zout" title="縮小" aria-label="縮小">${icon("zoomout", 18)}</button><button data-fs="fit" title="看整個正面" aria-label="看整個正面">${icon("fit", 18)}</button><button data-fs="zin" title="放大" aria-label="放大">${icon("zoomin", 18)}</button></div>
      <button class="btn primary fs-done" data-fs="done">${icon("cube", 16)}<span class="l" data-fs-done-l>完成・看 3D</span><span class="s">完成</span></button></div>
      <div class="fs-canvas"><svg class="fs-svg" xmlns="http://www.w3.org/2000/svg">${DEFS}<g class="fs-content"></g><g class="fs-over"></g></svg><div class="fs-hud" hidden></div><p class="fs-tip">兩指縮放・點兩下放大物件・拖曳移動・拉角落改大小</p></div>
      <aside class="fs-sheet"></aside>`;
    (document.getElementById("app") ?? document.body).appendChild(el);
    this.el = el;
    el.addEventListener("click", (e) => this.onClick(e));
    el.addEventListener("input", (e) => {
      // 輸入法選字中先不套用，選完字再套用
      if ((e as InputEvent).isComposing || this.composing) return;
      this.onInput(e, true);
    });
    el.addEventListener("compositionstart", () => (this.composing = true));
    el.addEventListener("compositionend", (e) => {
      this.composing = false;
      this.onInput(e, true);
    });
    el.addEventListener("change", (e) => this.onInput(e, false));
    el.addEventListener("focusin", (e) => {
      if ((e.target as HTMLElement).matches("input[type=text],input[type=number],textarea")) this.editing = true;
    });
    el.addEventListener("focusout", () => {
      this.editing = false;
      setTimeout(() => !this.editing && this.renderSheet(), 0);
    });
    const svg = this.svg();
    svg.addEventListener("pointerdown", (e) => this.down(e));
    svg.addEventListener("pointermove", (e) => this.move(e));
    svg.addEventListener("pointerup", (e) => this.up(e));
    svg.addEventListener("pointercancel", (e) => this.up(e, true));
    svg.addEventListener("wheel", (e) => {
      e.preventDefault();
      const k = Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * (e.ctrlKey ? 0.01 : 0.0025))));
      this.zoomAt(this.toSvg(e.clientX, e.clientY), k);
    }, { passive: false });
    // Safari 觸控板捏合
    svg.addEventListener("gesturestart", (e) => e.preventDefault());
    window.addEventListener("resize", () => this.open && this.place());
    // 畫面大小改變（面板展開、轉向）：沒有手動縮放就重新置中，否則保持中心與比例
    new ResizeObserver(() => {
      if (!this.open || !this.view) return;
      if (this.auto) this.view = null;
      else {
        const r = this.svg().getBoundingClientRect();
        if (r.width < 10 || r.height < 10) return;
        const v = this.view;
        const h = (v.w * r.height) / r.width;
        this.view = { x: v.x, y: v.y + (v.h - h) / 2, w: v.w, h };
      }
      this.applyView();
    }).observe(el.querySelector(".fs-canvas")!);
  }

  private svg() {
    return this.el!.querySelector<SVGSVGElement>(".fs-svg")!;
  }

  private look(): Look {
    return { brand: boldBrand(this.app.p.brand), frame: facadeOf(this.app.s, this.app.p.mode).frameColor, logo: this.logo, img: (id) => this.imgUrl(id) };
  }

  /** 整個正面的範圍（公分） */
  private bounds(): View {
    const f = frontOf(this.app)!;
    const s = this.app.s;
    let x0 = f.x0;
    let x1 = f.x1;
    let top = s.space.h + 0.3;
    for (const o of frontObjects(this.app)) {
      const e = extent(o);
      x0 = Math.min(x0, e.x0);
      x1 = Math.max(x1, e.x1);
      top = Math.max(top, e.y1 + 0.1);
    }
    const fa = facadeOf(s, this.app.p.mode);
    if (fa.upper > 0) top = Math.max(top, s.space.h + (f.arc ? 1.2 : 0.9));
    return { x: (x0 - 0.4) * 100, y: -top * 100, w: (x1 - x0 + 0.8) * 100, h: (top + 0.35) * 100 };
  }

  /** 依畫面比例調整 viewBox */
  private fit(v: View): View {
    const r = this.svg().getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return v;
    const ar = r.width / r.height;
    const out = { ...v };
    if (v.w / v.h > ar) {
      out.h = v.w / ar;
      out.y = v.y - (out.h - v.h) / 2;
    } else {
      out.w = v.h * ar;
      out.x = v.x - (out.w - v.w) / 2;
    }
    return out;
  }

  private applyView() {
    if (!this.el) return;
    if (!this.view) this.view = this.fit(this.bounds());
    const v = this.view;
    this.svg().setAttribute("viewBox", `${n1(v.x)} ${n1(v.y)} ${n1(v.w)} ${n1(v.h)}`);
    this.renderOver();
  }

  private toSvg(cx: number, cy: number): [number, number] {
    const r = this.svg().getBoundingClientRect();
    const v = this.view!;
    return [v.x + ((cx - r.left) / r.width) * v.w, v.y + ((cy - r.top) / r.height) * v.h];
  }

  /** 每個螢幕像素等於幾公分 */
  private cmPerPx() {
    const r = this.svg().getBoundingClientRect();
    return this.view ? this.view.w / Math.max(1, r.width) : 1;
  }

  zoomAt(p: [number, number], k: number) {
    this.auto = false;
    const v = this.view!;
    const full = this.fit(this.bounds());
    const w = Math.max(40, Math.min(full.w * 1.6, v.w * k));
    const kk = w / v.w;
    this.view = { x: p[0] - (p[0] - v.x) * kk, y: p[1] - (p[1] - v.y) * kk, w, h: v.h * kk };
    this.applyView();
  }

  /** 放大到某個物件（點兩下） */
  zoomTo(id: string) {
    this.auto = false;
    const o = byId(this.app.s, id);
    if (!o) return;
    const e = extent(o);
    const m = Math.max(0.3, (e.x1 - e.x0) * 0.35);
    this.view = this.fit({ x: (e.x0 - m) * 100, y: -(e.y1 + m) * 100, w: (e.x1 - e.x0 + m * 2) * 100, h: (e.y1 - e.y0 + m * 2) * 100 });
    this.applyView();
  }

  refresh() {
    if (!this.open) return;
    if (!studioAvailable(this.app)) return this.hide();
    if (this.sel && this.sel !== "@wall" && !byId(this.app.s, this.sel)) this.sel = null;
    // 正在面板裡打字時不要重畫面板（輸入框會被換掉、游標跳走）
    const a = document.activeElement;
    const typing = !!a && !!this.el?.querySelector(".fs-sheet")?.contains(a) && a.matches("input[type=text],input[type=number],input[type=search],textarea");
    if (!this.editing && !typing) this.renderSheet();
    this.renderSvg();
  }

  private renderSvg() {
    const app = this.app;
    const s = app.s;
    const f = frontOf(app)!;
    const fa = facadeOf(s, app.p.mode);
    const L = this.look();
    const H = s.space.h * 100;
    const X0 = f.x0 * 100;
    const W = (f.x1 - f.x0) * 100;
    const pat = PAT[fa.wallMat];
    let out = "";
    // 地面、人行道
    out += rect(X0 - 2000, 0, W + 4000, 60, `fill="#d9d4ca"`) + rect(X0 - 2000, 0, W + 4000, 3, `fill="#c4beb2"`);
    if (fa.street) out += rect(X0 - 2000, 30, W + 4000, 30, `fill="#9a9c98"`);
    // 樓上
    if (fa.upper > 0) {
      const off = f.arc ? 28 : 0;
      out += `<g transform="translate(0 ${-off})">`;
      out += rect(X0 - 6, -H - 160, W + 12, 160, `fill="${fa.upperColor}"`);
      const n = Math.max(1, Math.round(W / 160));
      for (let i = 0; i < n; i++) out += rect(X0 + (W / n) * (i + 0.5) - 50, -H - 130, 100, 90, `fill="url(#fs-glass)" stroke="${fa.frameColor}" stroke-width="4" opacity=".85"`);
      out += rect(X0 - 10, -H - 6, W + 20, 8, `fill="#000" opacity=".12"`) + "</g>";
    }
    // 外牆（騎樓攤車：後方店家的牆面與門面）
    let door = "";
    if (f.arc) {
      const ow = Math.min(W - 100, 340);
      const oh = Math.min(270, H - 35);
      const cx = X0 + W / 2;
      const ox = cx - ow / 2;
      if (fa.storefront === "shutter") {
        door = rect(ox, -oh, ow, oh, `fill="#b9bcbb"`);
        for (let y = 9; y < oh; y += 9) door += rect(ox, -oh + y, ow, 1.2, `fill="#000" opacity=".14"`);
        door += rect(ox - 5, -oh - 32, ow + 10, 32, `fill="${fa.frameColor}"`);
      } else if (fa.storefront === "glass" || fa.storefront === "wood") {
        const n = Math.max(2, Math.round(ow / 100));
        door = rect(ox, -oh, ow, oh, `fill="#3c3a36"`);
        for (let i = 0; i < n; i++) {
          const x = ox + (ow / n) * i;
          door += fa.storefront === "glass" ? rect(x + 3, -oh + 3, ow / n - 6, oh - 6, `fill="url(#fs-glass)" opacity=".85"`) : rect(x + 3, -oh + 3, ow / n - 6, oh - 6, `fill="#7a5536"`) + (i !== Math.floor(n / 2) ? rect(x + ow / n * 0.2, -oh * 0.68, ow / n * 0.6, oh * 0.35, `fill="url(#fs-glass)"`) : "");
          door += rect(x - 2, -oh, 4, oh, `fill="${fa.frameColor}"`);
        }
        door += rect(ox + ow - 2, -oh, 4, oh, `fill="${fa.frameColor}"`);
      } else door = rect(ox, -oh, ow, oh, `fill="#4a4741"`);
      door += rect(ox - 6, -oh - 4, ow + 12, 4, `fill="${fa.frameColor}"`);
    }
    out += `<g class="fs-el ${this.sel === "@wall" ? "on" : ""}" data-id="@wall">${rect(X0, -H, W, H, `fill="${fa.wallColor}"`)}${pat ? rect(X0, -H, W, H, `fill="url(#${pat})"`) : ""}${rect(X0, -H, W, 6, `fill="#000" opacity=".08"`)}${door}</g>`;
    if (f.arc && fa.ceiling) out += rect(X0 - 20, -H - 28, W + 40, 28, `fill="${fa.ceilColor}" stroke="#000" stroke-opacity=".08" pointer-events="none"`);
    // 物件
    for (const o of frontObjects(app)) {
      const e = extent(o);
      // 小東西加一個透明點擊範圍；大的東西（陽傘座位、落地窗）用圖形本身，才點得到後面的物件
      // 攤車：遮棚支柱之間是空的，點那裡也要選到攤車，所以點擊範圍放在攤車圖形後面
      const under = isWallItem(o) || isCart(o);
      const small = e.x1 - e.x0 < 0.7 || e.y1 - e.y0 < 0.35 || under;
      const hit = small ? rect(e.x0 * 100 - 4, -e.y1 * 100 - 4, (e.x1 - e.x0) * 100 + 8, (e.y1 - e.y0) * 100 + 8, `class="fs-hit"`) : "";
      out += `<g class="fs-el ${this.sel === o.id ? "on" : ""}${o.locked ? " locked" : ""}" data-id="${o.id}">${under ? hit : ""}<g transform="translate(${n1(o.x * 100)} ${n1(-o.y * 100)})">${art(o, L)}</g>${under ? "" : hit}</g>`;
    }
    // 騎樓柱（在最前面，畫成半透明，只供參考，不能點）
    const az = f.arc ? arcadeZone(s, app.p.mode) : null;
    if (az && fa.pillars) {
      const pw = fa.pillarW * 100;
      for (const x of az.pillars) out += rect(x * 100 - pw / 2, -H, pw, H, `fill="${fa.pillarColor}" opacity=".35" stroke="#000" stroke-opacity=".15" pointer-events="none"`);
    } else if (fa.arcade && fa.pillars) {
      const pw = fa.pillarW * 100;
      const n = Math.max(1, Math.round((f.x1 - f.x0) / fa.pillarSpacing));
      for (let i = 0; i <= n; i++) {
        const x = X0 + (W * i) / n - (i === 0 ? 0 : i === n ? pw : pw / 2);
        out += rect(x, -H - 10, pw, H + 10, `fill="${fa.pillarColor}" opacity=".35" stroke="#000" stroke-opacity=".15" pointer-events="none"`);
      }
    }
    this.el!.querySelector(".fs-content")!.innerHTML = out;
    this.applyView();
  }

  /** 選取框與縮放把手（大小依畫面縮放固定） */
  private renderOver() {
    const g = this.el?.querySelector(".fs-over");
    if (!g) return;
    const o = this.sel && this.sel !== "@wall" ? byId(this.app.s, this.sel) : undefined;
    if (!o) return void (g.innerHTML = "");
    const e = extent(o);
    const k = this.cmPerPx();
    const x = e.x0 * 100;
    const y = -e.y1 * 100;
    const w = (e.x1 - e.x0) * 100;
    const h = (e.y1 - e.y0) * 100;
    const r = 11 * k;
    g.innerHTML = rect(x - 3 * k, y - 3 * k, w + 6 * k, h + 6 * k, `fill="none" stroke="#315B49" stroke-width="${n1(2 * k)}" stroke-dasharray="${n1(6 * k)} ${n1(4 * k)}" pointer-events="none"`) + (o.locked ? "" : `<circle class="fs-handle" data-h="size" cx="${n1(x + w + 3 * k)}" cy="${n1(y - 3 * k)}" r="${n1(r)}" fill="#fff" stroke="#315B49" stroke-width="${n1(2.5 * k)}"/><path d="M${n1(x + w + 3 * k - r * 0.45)} ${n1(y - 3 * k + r * 0.45)} L${n1(x + w + 3 * k + r * 0.45)} ${n1(y - 3 * k - r * 0.45)}" stroke="#315B49" stroke-width="${n1(2 * k)}" pointer-events="none"/>`);
  }

  // ───────── 側邊／底部面板

  private composing = false;
  private urls = new Map<string, string | null>();
  /** 物件圖片的網址；第一次用到時讀取，讀到後重畫 */
  private imgUrl(id: string) {
    if (this.urls.has(id)) return this.urls.get(id) ?? undefined;
    this.urls.set(id, null);
    loadImageEl(id).then((im) => {
      if (!im) return;
      this.urls.set(id, im.src);
      this.refresh();
    });
    return undefined;
  }
  /** 正面設計裡目前看哪一類攤車 */
  private cartCat: CartCat | null = null;

  private renderSheet() {
    const sh = this.el?.querySelector<HTMLElement>(".fs-sheet");
    if (!sh) return;
    const app = this.app;
    const L = this.look();
    const o = this.sel && this.sel !== "@wall" ? byId(app.s, this.sel) : undefined;
    if (this.sel === "@wall") sh.innerHTML = this.wallSheet();
    else if (o) sh.innerHTML = this.objSheet(o, L);
    else sh.innerHTML = this.homeSheet(L);
    sh.scrollTop = 0;
  }

  private homeSheet(L: Look) {
    const s = this.app.s;
    if (frontOf(this.app)?.arc) return this.arcHome(L);
    const cards = ADDS.map((a) => {
      const sample = makeObj(a.type, 0, 0, a.v ? { ...(VARIANTS[a.type]?.find((x) => x.k === a.v)?.set ?? {}), props: { variant: a.v } } : {});
      const has = (a.type === "sign" || a.type === "awning") && s.objects.some((x) => x.type === a.type);
      return `<button class="fs-card" data-fs="add" data-k="${a.type}" ${a.v ? `data-v="${a.v}"` : ""}>${thumb(sample, L)}<b>${a.n}</b>${has ? `<small>已放・點我編輯</small>` : ""}</button>`;
    }).join("");
    const presets: [string, string][] = [["glass", "全玻璃落地窗"], ["wood", "木框門窗"], ["shutter", "鐵捲門開放式"], ["takeout", "外帶窗口型"]];
    return `<div class="fs-sh-head"><b>店門口要放什麼？</b><small>點畫面上的東西可以直接換樣式</small></div>
      <h4>加入門口擺設</h4><div class="fs-cards">${cards}</div>
      <h4>門面範本</h4><div class="chips">${presets.map(([k, n]) => `<button class="chip" data-fs="preset" data-k="${k}">${n}</button>`).join("")}</div>
      <p class="note">套用範本會換掉正面牆上的門窗，招牌和擺設會保留。</p>
      <h4>外牆</h4><button class="btn" data-fs="sel" data-k="@wall">${icon("palette", 16)} 換外牆材質與顏色</button>
      <p class="note small">這是設計溝通用的正面示意，尺寸請以現場丈量為準。</p>`;
  }

  /** 騎樓攤車：攤車、周邊擺設、擺設範本、後方店面 */
  private arcHome(L: Look) {
    const s = this.app.s;
    const cart = s.objects.find(isCart);
    const cards = ARC_ADDS.map((a) => `<button class="fs-card" data-fs="add" data-k="${a.type}">${thumb(makeObj(a.type, 0, 0), L)}<b>${a.n}</b></button>`).join("");
    // 攤車外型步驟只談攤車本身；桌椅、瓦斯桶等在第 3 步「周邊擺設」
    if (this.app.step === "facade")
      return `<div class="fs-sh-head"><b>第 1 步：攤車外型</b><small>點畫面上的攤車，換款式、尺寸、遮棚、招牌</small></div>
      ${cart ? `<button class="btn primary fs-wide" data-fs="sel" data-k="${cart.id}">${icon("store", 16)} 設計攤車（款式、遮棚、招牌）</button>` : `<button class="btn primary fs-wide" data-fs="addcart">${icon("plus", 16)} 放一台攤車</button>`}
      <p class="note">煎台、檯面設備在第 2 步「攤車細節」；桌椅、瓦斯桶、水桶、冰桶在第 3 步「周邊擺設」。</p>
      <h4>後方店面</h4><button class="btn" data-fs="sel" data-k="@wall">${icon("palette", 16)} 換店面門面、外牆材質與顏色</button>
      <p class="note small">騎樓是公共通行空間，擺攤前請先向所在縣市確認；這裡只是設計溝通用的正面示意。</p>`;
    return `<div class="fs-sh-head"><b>騎樓要怎麼擺？</b><small>點畫面上的攤車、桌椅、冰箱可以直接換樣式</small></div>
      ${cart ? `<button class="btn primary fs-wide" data-fs="sel" data-k="${cart.id}">${icon("store", 16)} 設計攤車（款式、遮棚、招牌）</button>` : `<button class="btn primary fs-wide" data-fs="addcart">${icon("plus", 16)} 放一台攤車</button>`}
      <h4>加入周邊擺設</h4><div class="fs-cards">${cards}</div>
      <h4>擺設範本</h4><div class="chips">${ARCADE_LAYOUTS.map((l) => `<button class="chip" data-fs="layout" data-k="${l.key}" title="${esc(l.desc)}">${l.name}</button>`).join("")}</div>
      <p class="note">套用範本會保留攤車與檯面設備，重新擺放周邊物件。</p>
      <h4>後方店面</h4><button class="btn" data-fs="sel" data-k="@wall">${icon("palette", 16)} 換店面門面、外牆材質與顏色</button>
      <p class="note small">騎樓是公共通行空間，擺攤前請先向所在縣市確認；這裡只是設計溝通用的正面示意。騎樓柱、天花、樓上樓層在「外觀」面板設定。</p>`;
  }

  private wallSheet() {
    const fa = facadeOf(this.app.s, this.app.p.mode);
    const arc = !!frontOf(this.app)?.arc;
    const swatches = ["#ece7dd", "#f6f5f1", "#ffffff", "#d9cdb7", "#bdbab4", "#3a3f3c", "#315B49", "#24364a", "#8a6440", "#c8382d"];
    const mats = MATERIALS.filter((m) => m.kind === "any");
    return `<div class="fs-sh-head"><b>${arc ? "後方店面" : "外牆"}</b><button class="x" data-fs="desel" aria-label="關閉">${icon("x", 18)}</button></div>
      ${arc ? `<h4>店面門面</h4><div class="chips">${STOREFRONTS.map(([k, n]) => `<button class="chip ${fa.storefront === k ? "on" : ""}" data-fs="storefront" data-k="${k}">${n}</button>`).join("")}</div>` : ""}
      <h4>材質</h4><div class="fs-mats">${mats.map((m) => `<button class="fs-mat ${fa.wallMat === m.key ? "on" : ""}" data-fs="wallmat" data-k="${m.key}"><svg viewBox="0 0 60 40">${DEFS}<rect width="60" height="40" fill="${fa.wallColor}"/>${PAT[m.key] ? `<rect width="60" height="40" fill="url(#${PAT[m.key]})"/>` : ""}</svg><b>${m.name}</b></button>`).join("")}</div>
      <h4>外牆顏色</h4><div class="fs-sw">${swatches.map((c) => `<button class="sw ${fa.wallColor.toLowerCase() === c.toLowerCase() ? "on" : ""}" style="background:${c}" data-fs="wallcolor" data-k="${c}" aria-label="${c}"></button>`).join("")}<label class="sw pick" title="自訂顏色"><input type="color" data-fsin="wall.wallColor" value="${fa.wallColor}"></label></div>
      <h4>門窗框顏色</h4><div class="fs-sw">${["#2f3432", "#18191a", "#ffffff", "#7a5536", "#a9aeb2", "#315B49"].map((c) => `<button class="sw ${fa.frameColor.toLowerCase() === c.toLowerCase() ? "on" : ""}" style="background:${c}" data-fs="framecolor" data-k="${c}" aria-label="${c}"></button>`).join("")}<label class="sw pick" title="自訂顏色"><input type="color" data-fsin="wall.frameColor" value="${fa.frameColor}"></label></div>`;
  }

  private cartSheet(o: SObj, L: Look) {
    const p = o.props ?? {};
    const b = this.app.p.brand;
    const st = cartStyle(p.style);
    const kind = canopyOf(o);
    const cat = this.cartCat ?? st.cat;
    const tabs = `<div class="chips fs-tabs">${CART_CATS.map(([k, n]) => `<button class="chip ${cat === k ? "on" : ""}" data-fs="cartcat" data-k="${k}">${n}</button>`).join("")}</div>`;
    const cards = CART_STYLES.filter((c) => c.cat === cat).map((c) => {
      const t: SObj = structuredClone(o);
      applyCartStyle(t, c.key, b);
      t.props = { ...t.props, signText: p.signText, stringLights: p.stringLights };
      return `<button class="fs-card ${st.key === c.key ? "on" : ""}" data-fs="variant" data-k="${c.key}">${thumb(t, L)}<b>${c.name}</b></button>`;
    }).join("");
    const canopies = CANOPY_NAMES.map(([k, n]) => {
      const t: SObj = structuredClone(o);
      t.props = { ...t.props, canopy: k };
      return `<button class="fs-card ${kind === k ? "on" : ""}" data-fs="canopy" data-k="${k}">${thumb(t, L)}<b>${n}</b></button>`;
    }).join("");
    const col = (key: string, label: string, val: string) => `<label class="fld color"><span>${label}</span><input type="color" data-fsin="${key}" value="${val}"></label>`;
    const cm = (m: number) => String(Math.round(m * 100));
    return `<div class="fs-sh-head"><b>${esc(o.name)}</b><button class="x" data-fs="desel" aria-label="關閉">${icon("x", 18)}</button></div>
      <h4>攤車款式</h4>${tabs}<div class="fs-cards">${cards}</div>
      <p class="note small">${esc(st.desc)}</p>
      <h4>遮棚</h4><div class="fs-cards">${canopies}</div>
      <h4>細節</h4>
      <label class="fld"><span>招牌文字</span><input type="text" data-fsin="p.signText" value="${esc(p.signText ?? "")}" placeholder="${esc(b.nameZh)}"></label>
      <div class="grid2">${col("o.color", "車體顏色", o.color || b.primary)}${col("p.canopyColor", "遮棚顏色", p.canopyColor || st.canopyColor || b.secondary)}</div>
      <label class="chk"><input type="checkbox" data-fsin="p.bodySign" ${p.bodySign !== false ? "checked" : ""}><span>車體正面也放店名</span></label>
      <label class="chk"><input type="checkbox" data-fsin="p.stringLights" ${p.stringLights ? "checked" : ""}><span>燈泡串</span></label>
      <h4>尺寸</h4><div class="grid3"><label class="fld"><span>寬（公分）</span><input type="number" inputmode="decimal" data-fsin="s.w" value="${cm(o.w)}"></label><label class="fld"><span>深（公分）</span><input type="number" inputmode="decimal" data-fsin="s.d" value="${cm(o.d)}"></label><label class="fld"><span>檯面高（公分）</span><input type="number" inputmode="decimal" data-fsin="s.h" value="${cm(o.h)}"></label></div>
      <p class="note small">左右拖曳移動攤車（檯面上的設備會一起移動）；前後位置請到「平面配置」調整。</p>
      <div class="fs-acts"><button class="btn" data-fs="cartmore">${icon("menu", 16)} 更多攤車設定</button><button class="btn" data-fs="zoom">${icon("zoomin", 16)} 放大看</button><button class="btn" data-fs="look3d">${icon("cube", 16)} 看 3D</button><button class="btn danger" data-fs="del">${icon("trash", 16)} 刪除</button></div>
      <p class="note small">「更多攤車設定」有暖簾、燈籠、輪子、檯面材質、貼 Logo 菜單。</p>`;
  }

  private objSheet(o: SObj, L: Look) {
    if (isCart(o)) return this.cartSheet(o, L);
    const p = o.props ?? {};
    const vs = VARIANTS[o.type];
    const cur = variantOf(o);
    const b = this.app.p.brand;
    const cards = vs
      ? `<h4>換一個樣式</h4><div class="fs-cards">${vs
          .map((v) => {
            const sample: SObj = { ...o, ...(v.type ? makeObj(v.type, o.x, o.z, { w: o.w }) : {}), ...(v.set ?? {}), x: 0, y: o.y, z: 0, rot: 0, props: { ...(v.type ? {} : p), ...(v.props ?? {}), ...(v.type || o.type === "sign" ? {} : { variant: v.k }), ...(o.type === "sign" ? { style: v.k } : {}) } };
            if (v.type) sample.type = v.type;
            if (v.type && !v.set?.color) sample.color = v.type === "door" ? "#7a5536" : undefined;
            sample.w = o.w;
            if (v.type) sample.h = spec(v.type).h;
            return `<button class="fs-card ${cur === v.k ? "on" : ""}" data-fs="variant" data-k="${v.k}">${thumb(sample, L)}<b>${v.n}</b></button>`;
          })
          .join("")}</div>`
      : "";
    const fld = (key: string, label: string, val: string, type = "text", ph = "") => `<label class="fld"><span>${label}</span><input type="${type}" data-fsin="${key}" value="${esc(val)}" placeholder="${esc(ph)}" ${type === "number" ? `inputmode="decimal" min="1" step="1"` : ""}></label>`;
    const col = (key: string, label: string, val: string) => `<label class="fld color"><span>${label}</span><input type="color" data-fsin="${key}" value="${val}"></label>`;
    let detail = "";
    if (o.type === "sign")
      detail = fld("p.text", "店名／主要文字", p.text ?? "", "text", b.nameZh) + fld("p.sub", "副標（英文名、標語）", p.sub ?? "", "text", b.nameEn || b.slogan) + `<div class="grid2">${col("p.bg", "底色", p.bg ?? b.primary)}${col("p.fg", "文字顏色", p.fg ?? b.accent)}</div>` + `<div class="seg small"><span>Logo</span>${[["left", "左側"], ["top", "上方"], ["none", "不放"]].map(([k, n]) => `<button data-fs="logo" data-k="${k}" class="${(p.logo ?? "left") === k ? "on" : ""}">${n}</button>`).join("")}</div>${b.logoId ? "" : `<p class="note small">還沒有上傳 Logo（在「品牌」上傳後會自動放上招牌）。</p>`}<label class="chk"><input type="checkbox" data-fsin="p.lit" ${p.lit ? "checked" : ""}><span>夜間打燈</span></label>`;
    else if (o.type === "doorplate") detail = fld("p.text", "門牌文字", p.text ?? "", "text", "例如：1 號、營業時間 11:00–20:00");
    else if (o.type === "flag" || o.type === "bladesign" || (o.type === "menuboard" && cur === "standee") || (o.type === "doormat" && cur === "logo")) detail = fld("p.text", "文字（空白＝店名）", p.text ?? "", "text", b.nameZh);
    let picSec = "";
    if (o.type === "sign") {
      const pic = p.style === "picture";
      const shapes: [string, string][] = [["rect", "長方形"], ["square", "方形"], ["round", "圓形"], ["wide", "橫幅"]];
      picSec = `<h4>用圖片當招牌</h4><p class="note small">上傳的招牌、菜單或設計圖可以直接做成招牌，選好形狀後拖曳、放大裁切。</p>
        <div class="chips">${shapes.map(([k, n]) => `<button class="chip ${pic && (p.shape ?? "rect") === k ? "on" : ""}" data-fs="signpic" data-k="${k}">${n}</button>`).join("")}</div>
        ${pic ? `<div class="fs-acts"><button class="btn" data-fs="signpic-new">${icon("image", 16)} 換一張圖片</button><button class="btn" data-fs="signpic-off">${icon("edit", 16)} 改回文字招牌</button></div>` : ""}`;
      if (pic) detail = `<label class="chk"><input type="checkbox" data-fsin="p.lit" ${p.lit ? "checked" : ""}><span>夜間打燈</span></label>${col("o.color2", "外框顏色", o.color2 || "#2a2a28")}`;
    }
    if (o.type === "awning") detail += `<div class="grid2">${col("o.color", "主色", o.color || b.primary)}${cur === "stripe" ? col("o.color2", "條紋色", o.color2 || "#ffffff") : ""}</div>`;
    else if (o.type !== "sign" && !["glassdoor", "bigwindow", "window"].includes(o.type)) detail += `<div class="grid2">${col("o.color", o.type === "plant" ? "盆器顏色" : "顏色", o.color || spec(o.type).color || DEF_COLOR[o.type]?.(cur) || "#cccccc")}${["plant", "outlamp", "menuboard"].includes(o.type) && (cur === "flower" || cur === "lantern" || cur === "standee") ? col("o.color2", cur === "flower" ? "花色" : cur === "lantern" ? "燈籠顏色" : "看板底色", o.color2 || (cur === "flower" ? "#e8728a" : cur === "lantern" ? "#c8382d" : "#f7f3ea")) : ""}</div>`;
    if (o.type === "shutter") detail += `<label class="chk"><input type="checkbox" data-fsin="p.open" ${p.open !== false ? "checked" : ""}><span>拉起（營業中）</span></label>`;
    const cm = (m: number) => String(Math.round(m * 100));
    const sizes = `<div class="grid3">${fld("s.w", "寬（公分）", cm(o.w), "number")}${fld("s.h", "高（公分）", cm(o.h), "number")}${isWallItem(o) && !onGround(o) ? fld("s.y", "離地（公分）", cm(o.y), "number") : fld("s.d", "深（公分）", cm(o.d), "number")}</div>`;
    return `<div class="fs-sh-head"><b>${esc(o.name)}</b><button class="x" data-fs="desel" aria-label="關閉">${icon("x", 18)}</button></div>
      ${cards}
      ${picSec}
      ${detail ? `<h4>細節</h4>${detail}` : ""}
      <h4>尺寸與位置</h4>${sizes}
      <p class="note small">${isWallItem(o) ? "左右拖曳移動、上下拖曳改高度；拉右上角圓點改大小。" : "左右拖曳移動；拉右上角圓點等比例改大小。前後位置請到「平面配置」調整。"}</p>
      <div class="fs-acts"><button class="btn" data-fs="zoom">${icon("zoomin", 16)} 放大看</button><button class="btn" data-fs="dup">${icon("copy", 16)} 複製</button><button class="btn" data-fs="look3d">${icon("cube", 16)} 看 3D</button><button class="btn danger" data-fs="del">${icon("trash", 16)} 刪除</button></div>`;
  }

  // ───────── 動作

  private async onClick(e: MouseEvent) {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-fs]");
    if (!t) return;
    const app = this.app;
    const k = t.dataset.k ?? "";
    const a = t.dataset.fs;
    const o = this.sel && this.sel !== "@wall" ? byId(app.s, this.sel) : undefined;
    switch (t.dataset.fs) {
      case "done":
        return this.done();
      case "zin":
      case "zout": {
        const v = this.view!;
        return this.zoomAt([v.x + v.w / 2, v.y + v.h / 2], t.dataset.fs === "zin" ? 0.7 : 1.4);
      }
      case "fit":
        this.auto = true;
        this.view = null;
        return this.applyView();
      case "desel":
        return this.select(null);
      case "sel":
        return this.select(k);
      case "add":
        return this.add(k, t.dataset.v);
      case "preset":
        applyFront(app, k);
        return;
      case "layout":
        app.mutate(() => applyArcadeLayout(app.s, app.p.mode, k, app.p.brand));
        app.analyzeNow();
        app.toast("已重新擺放周邊物件。", "ok");
        return;
      case "storefront":
        return app.mutate(() => (facadeOf(app.s, app.p.mode).storefront = k as "shutter"));
      case "signpic":
      case "signpic-new": {
        if (!o) return;
        const r = await cropImage({ title: "招牌圖片", imageId: a === "signpic" ? o.props?.srcImg : undefined, shape: (a === "signpic" ? k : o.props?.shape) as CropShape, shapes: ["rect", "square", "round", "wide", "tall"], kind: "poster" });
        if (!r) return;
        app.commit();
        app.placeWatch([o.id]);
        app.mutate(() => {
          o.props = { ...(o.props ?? {}), style: "picture" };
          applyPicture(o, r, { top: app.s.space.h + 0.3 });
          settle(app.s, o);
        });
        app.placeReport([o.id]);
        return this.renderSheet();
      }
      case "signpic-off":
        if (o) app.mutate(() => (o.props = { ...(o.props ?? {}), style: "flat" }));
        return this.renderSheet();
      case "cartcat":
        this.cartCat = k as CartCat;
        return this.renderSheet();
      case "canopy":
        if (o) app.mutate(() => (o.props = { ...(o.props ?? {}), canopy: k }));
        return;
      case "cartmore":
        if (o) {
          app.openPanel("facade");
          app.select(o.id);
        }
        return;
      case "addcart": {
        const z = arcadeZone(app.s, app.p.mode);
        const f = frontOf(app)!;
        const c = makeObj("cart", (f.x0 + f.x1) / 2, z ? z.z0 + 0.8 + 0.45 : f.z + 1.2, { name: "攤車" });
        applyCartStyle(c, "classic", app.p.brand);
        app.commit();
        app.placeWatch([c.id]);
        app.mutate(() => {
          app.s.objects.push(c);
          settle(app.s, c);
        });
        app.placeReport([c.id]);
        return this.select(c.id);
      }
      case "variant":
        if (o) this.setVariant(o, k);
        return;
      case "logo":
        if (o) app.mutate(() => (o.props = { ...(o.props ?? {}), logo: k }));
        return;
      case "wallmat":
        return app.mutate(() => (facadeOf(app.s, app.p.mode).wallMat = k));
      case "wallcolor":
        return app.mutate(() => (facadeOf(app.s, app.p.mode).wallColor = k));
      case "framecolor":
        return app.mutate(() => (facadeOf(app.s, app.p.mode).frameColor = k));
      case "zoom":
        if (o) this.zoomTo(o.id);
        return;
      case "dup":
        if (o) {
          const c: SObj = { ...structuredClone(o), id: makeObj(o.type, 0, 0).id, x: o.x + faceW(o) + 0.1 };
          app.commit();
          app.placeWatch([c.id]);
          app.mutate(() => {
            app.s.objects.push(c);
            if (isWallItem(c)) settle(app.s, c);
          });
          app.placeReport([c.id]);
          this.select(c.id);
        }
        return;
      case "del":
        if (o) {
          app.mutate(() => removeObj(app.s, o.id));
          this.select(null);
          app.toast(`已刪除「${o.name}」，可以按上方復原。`, "info", 2500);
        }
        return;
      case "look3d":
        return this.done(o?.id);
    }
  }

  private onInput(e: Event, live: boolean) {
    const t = e.target as HTMLInputElement;
    const key = t.dataset.fsin;
    if (!key) return;
    if (live && t.type === "checkbox") return;
    const app = this.app;
    const [ns, f] = key.split(".");
    const val = t.type === "checkbox" ? t.checked : t.value;
    if (ns === "wall") {
      app.begin();
      (facadeOf(app.s, app.p.mode) as any)[f] = val;
      if (!live) app.commit();
      app.changed({ fields: true });
      return;
    }
    const o = this.sel ? byId(app.s, this.sel) : undefined;
    if (!o) return;
    if (ns === "s") {
      const n = Number(val) / 100;
      if (!(n > 0) && !(f === "y" && n === 0)) return;
      if (live && t.type === "number") return; // 數字輸入完成（離開欄位、Enter）才套用
      app.commit();
      app.placeWatch([o.id]);
      app.mutate(() => {
        const old = { w: o.w, d: o.d };
        (o as any)[f] = Math.round(n * 1000) / 1000;
        if (isWallItem(o)) settle(app.s, o);
        if (isCart(o)) fitChildren(app.s, o, old);
      });
      app.placeReport([o.id]);
      return;
    }
    app.begin();
    if (ns === "p") o.props = { ...(o.props ?? {}), [f]: val };
    else (o as any)[f] = val;
    if (!live) app.commit();
    app.changed({ fields: true });
  }

  select(id: string | null) {
    if (id !== this.sel) this.cartCat = null;
    this.sel = id;
    this.el?.classList.toggle("has-sel", !!id);
    this.renderSheet();
    this.renderSvg();
  }

  private setVariant(o: SObj, k: string) {
    const app = this.app;
    if (isCart(o)) {
      app.commit();
      app.placeWatch([o.id]);
      app.mutate(() => {
        const old = { w: o.w, d: o.d };
        const keep = { signText: o.props?.signText, stringLights: o.props?.stringLights };
        applyCartStyle(o, k, app.p.brand);
        o.props = { ...o.props, ...keep };
        settle(app.s, o);
        fitChildren(app.s, o, old);
      });
      app.analyzeNow();
      app.placeReport([o.id]);
      return;
    }
    const v = VARIANTS[o.type]?.find((x) => x.k === k);
    if (!v) return;
    if (v.type && v.type !== o.type) {
      // 門窗互換：保留位置與寬度
      const n = makeObj(v.type, o.x, o.z, { w: o.w, ...(v.set ?? {}), props: { ...(v.props ?? {}) } });
      if (v.type === "shutter") n.w = Math.max(o.w, 1.2);
      app.commit();
      app.placeWatch([n.id]);
      app.mutate(() => {
        removeObj(app.s, o.id);
        app.s.objects.push(n);
        settle(app.s, n);
      });
      app.placeReport([n.id]);
      this.select(n.id);
      return;
    }
    app.commit();
    app.placeWatch([o.id]);
    app.mutate(() => {
      if (o.type === "sign") {
        o.props = { ...(o.props ?? {}), style: k };
        o.d = k === "letters" || k === "neon" ? 0.06 : Math.max(o.d, 0.12);
      } else {
        o.props = { ...(o.props ?? {}), variant: k, ...(v.props ?? {}) };
        Object.assign(o, v.set ?? {});
      }
      if (isWallItem(o)) settle(app.s, o);
    });
    app.placeReport([o.id]);
  }

  /** 加入門口擺設：自動找一個空位 */
  private add(type: string, variant?: string) {
    const app = this.app;
    const s = app.s;
    const f = frontOf(app)!;
    const exist = s.objects.find((x) => x.type === type);
    if (type === "sign") {
      if (!exist) setSign(app, "flat");
      return this.select(s.objects.find((x) => x.type === "sign")?.id ?? null);
    }
    if (type === "awning") {
      if (!exist) toggleAwning(app);
      return this.select(s.objects.find((x) => x.type === "awning")?.id ?? null);
    }
    const vset = variant ? VARIANTS[type]?.find((x) => x.k === variant)?.set ?? {} : {};
    const sp = spec(type);
    const o = makeObj(type, (f.x0 + f.x1) / 2, f.z + 0.3, { ...vset, ...(variant ? { props: { variant } } : {}) });
    const doors = f.e ? s.objects.filter((x) => ["door", "glassdoor"].includes(x.type) && x.props?.wall === f.e!.i) : [];
    const sign = s.objects.find((x) => x.type === "sign");
    const outZ = f.arc ? f.z + 0.3 : f.z + s.space.wall;
    if (sp.mount === "facade") {
      if (type === "doorplate" && doors[0]) o.x = Math.min(f.x1 - o.w, doors[0].x + doors[0].w / 2 + 0.3);
      else if (type === "outlamp" && sign) {
        if (sign.y + sign.h + 0.05 + o.h <= s.space.h) {
          // 招牌上方有空間：裝在上面往下照
          o.x = sign.x - sign.w * 0.3;
          o.y = sign.y + sign.h + 0.05;
        } else {
          // 沒有空間：裝在招牌旁邊
          const left = sign.x - sign.w / 2 - o.w / 2 - 0.1;
          o.x = left - o.w / 2 >= f.x0 ? left : sign.x + sign.w / 2 + o.w / 2 + 0.1;
          o.y = Math.max(0, sign.y + sign.h - o.h);
        }
      } else if (type === "bladesign") o.x = f.x1 - 0.5;
      o.z = f.z + 0.2;
      // 和其他牆上的東西重疊時，沿著牆找空位（先同高度左右找，再往下找）
      const others = s.objects.filter((x) => mountOf(x) === "facade" && !x.hidden);
      const free = () => {
        const t = { ...o };
        settle(s, t);
        return !others.some((x) => overlaps(t, x));
      };
      if (!free()) {
        const x0 = o.x;
        const y0 = o.y;
        let ok = false;
        const ys = [y0, y0 + 0.3, ...Array.from({ length: 12 }, (_, i) => y0 - 0.2 * (i + 1))].filter((v) => v >= 0.8 && v + o.h <= s.space.h);
        for (const y of ys) {
          for (let i = 1; i < 80 && !ok; i++) {
            const dx = Math.ceil(i / 2) * 0.1 * (i % 2 ? 1 : -1);
            o.x = x0 + dx;
            o.y = y;
            if (o.x - o.w / 2 < f.x0 || o.x + o.w / 2 > f.x1) continue;
            ok = free();
          }
          if (ok) break;
        }
        if (!ok) {
          o.x = x0;
          o.y = y0;
        }
      }
    } else {
      // 地面：放在室外，避開門前
      if (f.arc) {
        // 騎樓：放在攤車旁邊（同一排），不要擋到前面的行人通道
        const cart = s.objects.find(isCart);
        o.z = cart ? cart.z : f.z + 1.2;
      } else o.z = type === "doormat" ? outZ + o.d / 2 + 0.02 : Math.min(outZ + s.space.outside - o.d / 2 - 0.05, outZ + 0.25 + o.d / 2);
      if (type === "doormat" && doors[0]) o.x = doors[0].x;
      else {
        const taken = frontObjects(app)
          .filter((x) => mountOf(x) === "floor" && x.h > 0.05)
          .map((x) => [x.x - faceW(x) / 2 - 0.1, x.x + faceW(x) / 2 + 0.1]);
        for (const d of doors) taken.push([d.x - d.w / 2 - 0.2, d.x + d.w / 2 + 0.2]);
        const w = faceW(o);
        let best: number | null = null;
        for (let x = f.x0 + w / 2 + 0.1; x <= f.x1 - w / 2 - 0.1 + 1e-6; x += 0.05) if (!taken.some(([a, b]) => x + w / 2 > a && x - w / 2 < b)) {
          best = x;
          break;
        }
        o.x = best ?? f.x0 + w / 2 + 0.1;
      }
    }
    o.x = Math.round(o.x * 100) / 100;
    app.commit();
    app.placeWatch([o.id]);
    app.mutate(() => {
      s.objects.push(o);
      settle(s, o);
    });
    app.placeReport([o.id]);
    this.select(o.id);
    app.toast(`已加入「${o.name}」：可以拖曳移動、點樣式卡片替換。`, "ok", 2200);
  }

  done(focus?: string) {
    const app = this.app;
    this.hide();
    if (!focus && app.step === "facade") {
      app.nextStep();
      return;
    }
    app.closeDrawer();
    app.s3?.setPreset("front");
    if (focus && app.s3) app.select(focus);
    app.renderCamBar();
    app.updateStudioBtn();
    app.toast("已自動儲存。這是 3D 預覽，可以旋轉、切換日夜；要再改正面按「正面設計」。", "ok", 4000);
  }

  // ───────── 觸控、滑鼠

  private hud(t: string) {
    const h = this.el?.querySelector<HTMLElement>(".fs-hud");
    if (!h) return;
    h.hidden = !t;
    h.textContent = t;
  }

  private down(e: PointerEvent) {
    const svg = this.svg();
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      /* 合成事件 */
    }
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const v = { ...this.view! };
    if (this.ptrs.size === 2) {
      // 第二指：取消拖曳，改成縮放
      const act = this.act;
      if (act && (act.kind === "move" || act.kind === "size") && act.moved) this.endEdit(true);
      const [a, b] = [...this.ptrs.values()];
      this.act = { kind: "pinch", sx: 0, sy: 0, v, moved: true, d0: Math.hypot(a.x - b.x, a.y - b.y), c0: this.toSvg((a.x + b.x) / 2, (a.y + b.y) / 2) };
      return;
    }
    if (this.ptrs.size > 2) return;
    const t = e.target as Element;
    const h = t.closest("[data-h]");
    const g = t.closest<SVGGElement>(".fs-el");
    const id = g?.dataset.id;
    if (h && this.sel) {
      const o = byId(this.app.s, this.sel)!;
      this.act = { kind: "size", id: o.id, sx: e.clientX, sy: e.clientY, o: { x: o.x, y: o.y, w: o.w, d: o.d, h: o.h }, v, moved: false };
      return;
    }
    if (id && id !== "@wall") {
      const o = byId(this.app.s, id)!;
      this.act = { kind: "move", id, sx: e.clientX, sy: e.clientY, o: { x: o.x, y: o.y, w: o.w, d: o.d, h: o.h }, v, moved: false };
      return;
    }
    this.act = { kind: "pan", id, sx: e.clientX, sy: e.clientY, v, moved: false };
  }

  private move(e: PointerEvent) {
    if (!this.ptrs.has(e.pointerId)) return;
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const a = this.act;
    if (!a) return;
    const app = this.app;
    if (a.kind === "pinch") {
      this.auto = false;
      const [p, q] = [...this.ptrs.values()];
      if (!q) return;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      const k = a.d0! / Math.max(10, d);
      const full = this.fit(this.bounds());
      const w = Math.max(40, Math.min(full.w * 1.6, a.v.w * k));
      const kk = w / a.v.w;
      // 讓兩指中點下的那一點跟著手指
      const r = this.svg().getBoundingClientRect();
      const mx = ((p.x + q.x) / 2 - r.left) / r.width;
      const my = ((p.y + q.y) / 2 - r.top) / r.height;
      this.view = { x: a.c0![0] - mx * w, y: a.c0![1] - my * a.v.h * kk, w, h: a.v.h * kk };
      this.applyView();
      return;
    }
    const dxp = e.clientX - a.sx;
    const dyp = e.clientY - a.sy;
    if (!a.moved && Math.hypot(dxp, dyp) < 6) return;
    const k = this.cmPerPx();
    const dx = (dxp * k) / 100;
    const dy = (-dyp * k) / 100;
    if (a.kind === "pan") {
      a.moved = true;
      this.auto = false;
      this.view = { ...a.v, x: a.v.x - dxp * (a.v.w / this.svg().getBoundingClientRect().width), y: a.v.y - dyp * (a.v.w / this.svg().getBoundingClientRect().width) };
      this.applyView();
      return;
    }
    const o = byId(app.s, a.id!);
    if (!o || o.locked) return;
    if (!a.moved) {
      a.moved = true;
      if (this.sel !== o.id) {
        this.sel = o.id;
        this.renderSheet();
        this.el?.classList.add("has-sel");
      }
      app.commit();
      app.placeWatch([o.id]);
      app.begin();
    }
    const f = frontOf(app)!;
    const snap = (m: number) => Math.round(m / 0.05) * 0.05;
    const s0 = a.o!;
    if (a.kind === "move") {
      const fw = faceW(o);
      const pad = isWallItem(o) || f.arc ? 0 : 1;
      const lo = f.x0 - pad + fw / 2;
      const hi = f.x1 + pad - fw / 2;
      moveObj(app.s, o, Math.round(Math.min(hi, Math.max(lo, snap(s0.x + dx))) * 1000) / 1000, o.z);
      if (isWallItem(o) && !onGround(o)) o.y = Math.round(Math.min(app.s.space.h + 0.6 - o.h, Math.max(0, snap(s0.y + dy))) * 1000) / 1000;
      this.hud(`距離左${f.arc ? "邊" : "牆"} ${Math.round((o.x - fw / 2 - f.x0) * 100)} 公分${isWallItem(o) && !onGround(o) ? `・離地 ${Math.round(o.y * 100)} 公分` : ""}`);
    } else {
      if (isWallItem(o)) {
        o.w = Math.max(0.1, snap(s0.w + dx * 2));
        o.h = Math.max(0.08, snap(s0.h + dy));
        this.hud(`寬 ${Math.round(o.w * 100)} × 高 ${Math.round(o.h * 100)} 公分`);
      } else if (isCart(o)) {
        // 攤車只改寬度（檯面高、遮棚高在面板設定）
        o.w = Math.max(0.6, snap(s0.w + dx * 2));
        this.hud(`攤車寬 ${Math.round(o.w * 100)} 公分`);
      } else {
        const kk = Math.max(0.3, Math.min(4, (s0.w + dx * 2) / s0.w));
        o.w = Math.round(s0.w * kk * 100) / 100;
        o.d = Math.round(s0.d * kk * 100) / 100;
        o.h = Math.round(s0.h * kk * 100) / 100;
        this.hud(`寬 ${Math.round(o.w * 100)} × 深 ${Math.round(o.d * 100)} × 高 ${Math.round(o.h * 100)} 公分`);
      }
    }
    app.changed({ light: [o.id] });
  }

  private endEdit(cancel = false) {
    const a = this.act;
    const app = this.app;
    if (!a || !a.id) return;
    const o = byId(app.s, a.id);
    if (o && isWallItem(o)) settle(app.s, o);
    if (o && isCart(o) && a.o) fitChildren(app.s, o, { w: a.o.w, d: a.o.d });
    app.commit();
    app.changed();
    if (!cancel) app.placeReport([a.id]);
    this.hud("");
  }

  private up(e: PointerEvent, cancel = false) {
    this.ptrs.delete(e.pointerId);
    const a = this.act;
    if (!a) return;
    if (a.kind === "pinch") {
      if (this.ptrs.size === 0) this.act = null;
      return;
    }
    this.act = null;
    if (a.moved) {
      if (a.kind !== "pan") this.endEdit(cancel);
      return;
    }
    if (cancel) return;
    // 點一下：選取；點兩下：放大到物件（空白處＝看全部）
    const id = a.id ?? "";
    const now = performance.now();
    const dbl = now - this.lastTap.t < 320 && this.lastTap.id === id;
    this.lastTap = { t: dbl ? 0 : now, id };
    if (dbl) {
      if (id && id !== "@wall") this.zoomTo(id);
      else {
        this.auto = true;
        this.view = null;
        this.applyView();
      }
      return;
    }
    if (a.kind === "size") return;
    this.select(id || null);
  }
}

export const studio = new FrontStudio();
export const openStudio = (app: App) => studio.show(app);

function nextStepName(app: App) {
  const d = stepDefs(app.p.mode);
  return d[d.findIndex((x) => x.k === app.step) + 1]?.n ?? "";
}

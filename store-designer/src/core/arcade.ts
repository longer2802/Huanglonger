import { bold } from "./color";
/**
 * 騎樓攤車：攤車款式、騎樓範圍、行人通道計算、周邊擺設範本。
 * 攤車款式參考常見的台灣與日式攤車類型（經典推車、日式屋台、三輪餐車、咖啡吧台車、
 * 封閉式售貨亭、白鐵夜市攤車、木箱市集攤、冰品腳踏車），3D 造型全部由程式產生。
 */
import { corners, bbox, type P2 } from "./geom";
import { makeObj, polyOf, facadeOf, mountOf, removeObj, settle, childrenOf, restack } from "./model";
import { spec, isZone } from "./catalog";
import type { Brand, Mode, Scheme, SObj } from "./types";

export type Canopy = "awning" | "roof" | "flat" | "umbrella" | "signbox" | "box" | "none";

export interface CartStyle {
  key: string;
  name: string;
  desc: string;
  w: number;
  d: number;
  /** 檯面高度 */
  h: number;
  canopy: Canopy;
  wheels: number;
  material: string;
  color?: string;
  color2?: string;
  canopyColor?: string;
  /** 遮棚／屋頂頂端離地高度 */
  topH: number;
  /** 3D 造型沿用哪一種車體（沒填＝自己的 key） */
  base?: string;
  /** 分類：推車、白鐵、木作、三輪車、腳踏車、售貨亭 */
  cat: CartCat;
  /** 套用款式時一起設定的細節（例如不要玻璃櫃） */
  props?: Record<string, unknown>;
}

export type CartCat = "push" | "steel" | "wood" | "tricycle" | "bike" | "kiosk";
export const CART_CATS: [CartCat, string][] = [
  ["push", "推車"],
  ["steel", "白鐵"],
  ["wood", "木作"],
  ["tricycle", "三輪車"],
  ["bike", "腳踏車"],
  ["kiosk", "售貨亭"],
];

export const CART_STYLES: CartStyle[] = [
  // 推車
  { key: "classic", cat: "push", name: "經典推車", desc: "烤漆車體、條紋遮雨棚、推把與四輪，早餐、雞蛋糕最常見。", w: 1.8, d: 0.9, h: 0.95, canopy: "awning", wheels: 4, material: "paint", topH: 2.2 },
  { key: "retro", cat: "push", base: "classic", name: "復古紅白推車", desc: "紅白配色、兩輪、平頂棚，古早味點心、粉圓、豆花。", w: 1.5, d: 0.8, h: 0.92, canopy: "flat", wheels: 2, material: "paint", color: "#b8332b", color2: "#f4efe4", canopyColor: "#f4efe4", topH: 2.1 },
  { key: "coffee", cat: "push", name: "咖啡吧台車", desc: "圓角車身、木頭檯面與平頂棚，適合咖啡、手搖飲。", w: 1.6, d: 0.8, h: 1.0, canopy: "flat", wheels: 4, material: "paint", color2: "#3b3530", topH: 2.15 },
  { key: "mini", cat: "push", base: "classic", name: "迷你推車", desc: "1.2 公尺小車加陽傘，一個人顧攤、快閃、試賣。", w: 1.2, d: 0.7, h: 0.92, canopy: "umbrella", wheels: 4, material: "paint", topH: 2.2 },
  // 白鐵
  { key: "steel", cat: "steel", name: "白鐵夜市攤車", desc: "不鏽鋼車體、玻璃展示櫃、頂部燈箱招牌，夜市小吃常見。", w: 1.5, d: 0.9, h: 0.9, canopy: "signbox", wheels: 4, material: "steel", color: "#d3d7da", topH: 2.0 },
  { key: "steel-big", cat: "steel", base: "steel", name: "白鐵大型麵攤車", desc: "1.8 公尺大檯面、玻璃櫃、燈箱招牌，麵攤、滷味、鹹酥雞。", w: 1.8, d: 1.0, h: 0.9, canopy: "signbox", wheels: 4, material: "steel", color: "#d3d7da", topH: 2.1 },
  { key: "steel-open", cat: "steel", base: "steel", name: "白鐵平台車", desc: "不鏽鋼車體、不放玻璃櫃、平頂棚，煎台、鐵板、關東煮。", w: 1.6, d: 0.9, h: 0.88, canopy: "flat", wheels: 4, material: "steel", color: "#d3d7da", topH: 2.05, props: { glass: false } },
  { key: "steel-mini", cat: "steel", base: "steel", name: "白鐵小推車", desc: "1.2 公尺不鏽鋼小車加陽傘，雞蛋糕、烤香腸、車輪餅。", w: 1.2, d: 0.7, h: 0.9, canopy: "umbrella", wheels: 4, material: "steel", color: "#d3d7da", topH: 2.2, props: { glass: false } },
  // 木作
  { key: "yatai", cat: "wood", name: "日式屋台", desc: "木作車體、斜屋頂、暖簾與燈籠，適合拉麵、關東煮、串燒。", w: 1.8, d: 1.0, h: 0.95, canopy: "roof", wheels: 2, material: "wood-light", color: "#a87b52", color2: "#3d2f25", canopyColor: "#2e3a46", topH: 2.25 },
  { key: "yatai-mini", cat: "wood", base: "yatai", name: "小型屋台", desc: "1.4 公尺木作屋台，不放長凳，騎樓、市集都放得下。", w: 1.4, d: 0.85, h: 0.95, canopy: "roof", wheels: 2, material: "wood-light", color: "#c39a6b", color2: "#4a3628", canopyColor: "#5a3f2a", topH: 2.2, props: { bench: false } },
  { key: "woodcart", cat: "wood", base: "classic", name: "木作推車", desc: "原木車體、帆布平頂棚，文青市集、手作甜點、咖啡。", w: 1.6, d: 0.8, h: 0.95, canopy: "flat", wheels: 4, material: "wood-light", color: "#b48a5e", color2: "#e8dcc6", canopyColor: "#e8dcc6", topH: 2.15 },
  { key: "crate", cat: "wood", name: "木箱市集攤", desc: "木箱堆疊成吧台，搭配大陽傘，適合市集、快閃。", w: 1.5, d: 0.7, h: 0.95, canopy: "umbrella", wheels: 0, material: "wood-light", color: "#c49a6c", topH: 2.4 },
  // 三輪車
  { key: "tricycle", cat: "tricycle", name: "三輪餐車", desc: "前方餐箱、後方腳踏車，可以騎到不同地點擺攤，可加陽傘。", w: 1.9, d: 0.9, h: 1.0, canopy: "umbrella", wheels: 3, material: "paint", topH: 2.3 },
  { key: "tri-coffee", cat: "tricycle", base: "tricycle", name: "三輪咖啡車", desc: "深色餐箱、平頂棚，行動咖啡、手沖、茶飲。", w: 1.9, d: 0.85, h: 1.0, canopy: "flat", wheels: 3, material: "paint", color: "#2f3a36", canopyColor: "#c5a47e", topH: 2.2 },
  { key: "tri-wood", cat: "tricycle", base: "tricycle", name: "木箱三輪車", desc: "木作餐箱、條紋遮雨棚，烤地瓜、爆米花、手工餅乾。", w: 1.9, d: 0.85, h: 1.0, canopy: "awning", wheels: 3, material: "wood-light", color: "#b48a5e", topH: 2.25 },
  { key: "tri-steel", cat: "tricycle", base: "tricycle", name: "白鐵三輪車", desc: "不鏽鋼餐箱加陽傘，烤香腸、糖葫蘆、古早味冰品。", w: 1.9, d: 0.85, h: 0.95, canopy: "umbrella", wheels: 3, material: "steel", color: "#d3d7da", topH: 2.3 },
  // 腳踏車
  { key: "bike", cat: "bike", name: "冰品腳踏車", desc: "腳踏車前方冰櫃加小陽傘，適合冰品、豆花、飲料。", w: 1.7, d: 0.7, h: 0.85, canopy: "umbrella", wheels: 3, material: "paint", color: "#f4efe4", topH: 2.05 },
  { key: "bike-coffee", cat: "bike", base: "bike", name: "腳踏車咖啡", desc: "前方小吧台箱、不加遮棚，騎著到處賣咖啡、檸檬飲。", w: 1.7, d: 0.65, h: 0.95, canopy: "none", wheels: 3, material: "paint", color: "#6f8f7f", topH: 2.0 },
  { key: "bike-wood", cat: "bike", base: "bike", name: "木箱腳踏車", desc: "前方木箱加陽傘，花店、麵包、手作小物。", w: 1.7, d: 0.7, h: 0.9, canopy: "umbrella", wheels: 3, material: "wood-light", color: "#c49a6c", topH: 2.05 },
  // 售貨亭
  { key: "kiosk", cat: "kiosk", name: "封閉式售貨亭", desc: "四面封閉、前方掀蓋窗口出餐，雨天也能營業。", w: 2.0, d: 1.3, h: 1.05, canopy: "box", wheels: 4, material: "paint", topH: 2.3 },
  { key: "kiosk-wood", cat: "kiosk", base: "kiosk", name: "木作售貨亭", desc: "木頭外殼、前方掀蓋窗口，咖啡、甜點、市集常設攤。", w: 1.8, d: 1.2, h: 1.05, canopy: "box", wheels: 4, material: "wood-light", color: "#b48a5e", canopyColor: "#3d2f25", topH: 2.3 },
];

export const CANOPY_NAMES: [Canopy, string][] = [
  ["awning", "條紋遮雨棚"],
  ["roof", "斜屋頂（屋台）"],
  ["flat", "平頂棚"],
  ["umbrella", "陽傘"],
  ["signbox", "頂部燈箱招牌"],
  ["box", "封閉式車廂"],
  ["none", "不要遮棚"],
];

export const cartStyle = (key?: string) => CART_STYLES.find((c) => c.key === key) ?? CART_STYLES[0];
/** 3D 造型用的車體（新款式沿用既有車體，換材質、尺寸、遮棚） */
export const cartBase = (key?: string) => {
  const st = cartStyle(key);
  return st.base ?? st.key;
};
/** 遮棚樣式（舊資料的 canopy 是 true/false） */
export function canopyOf(o: SObj): Canopy {
  const c = o.props?.canopy;
  if (c === false) return "none";
  if (typeof c === "string") return c as Canopy;
  return cartStyle(o.props?.style).canopy;
}
export const isCart = (o: SObj) => o.type === "cart";

/** 攤車整體高度（含遮棚） */
export function cartTotalH(o: SObj) {
  const st = cartStyle(o.props?.style);
  if (canopyOf(o) === "none") return o.h;
  return Math.max(o.h + 0.6, o.props?.topH ?? st.topH);
}

/** 套用攤車款式：尺寸、顏色、遮棚換成該款式的預設值 */
export function applyCartStyle(o: SObj, key: string, brand: Brand) {
  const st = cartStyle(key);
  o.w = st.w;
  o.d = st.d;
  o.h = st.h;
  o.material = st.material;
  o.color = st.color ?? brand.primary;
  o.color2 = st.color2 ?? "#efe5d1";
  const { glass: _g, bench: _b, ...rest } = o.props ?? {};
  o.props = { ...rest, style: st.key, canopy: st.canopy, wheels: st.wheels, topH: st.topH, canopyColor: st.canopyColor ?? bold(brand.secondary), light: true, ...(st.props ?? {}) };
}

/** 攤車尺寸改變後：檯面上的設備跟著新檯面高度，並留在新的檯面範圍內 */
export function fitChildren(s: Scheme, c: SObj, old?: { w: number; d: number }) {
  const a = (-c.rot * Math.PI) / 180;
  for (const k of childrenOf(s, c.id)) {
    const dx = k.x - c.x;
    const dz = k.z - c.z;
    // 轉到攤車的本地座標；尺寸改變時依比例縮放位置
    let lx = (dx * Math.cos(-a) - dz * Math.sin(-a)) * (old ? c.w / old.w : 1);
    let lz = (dx * Math.sin(-a) + dz * Math.cos(-a)) * (old ? c.d / old.d : 1);
    const turned = Math.round((((k.rot - c.rot) % 180) + 180) % 180) === 90;
    const hx = Math.max(0, c.w / 2 - (turned ? k.d : k.w) / 2);
    const hz = Math.max(0, c.d / 2 - (turned ? k.w : k.d) / 2);
    lx = Math.max(-hx, Math.min(hx, lx));
    lz = Math.max(-hz, Math.min(hz, lz));
    k.x = c.x + lx * Math.cos(a) - lz * Math.sin(a);
    k.z = c.z + lx * Math.sin(a) + lz * Math.cos(a);
  }
  restack(s, c);
}

// ───────── 騎樓範圍

export interface ArcadeZone {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** 柱子佔用的深度（騎樓外緣） */
  pillarD: number;
  /** 柱子中心 x */
  pillars: number[];
  /** 後方店家出入口（x 範圍） */
  door: [number, number] | null;
}

export function arcadeZone(s: Scheme, mode: Mode): ArcadeZone | null {
  const f = facadeOf(s, mode);
  const b = bbox(polyOf(s));
  if (mode === "arcade") {
    const W = b.maxX - b.minX;
    const ow = Math.min(W - 1.0, 3.4);
    const cx = (b.minX + b.maxX) / 2;
    return { x0: b.minX, x1: b.maxX, z0: b.minZ, z1: b.maxZ, pillarD: f.pillars ? f.pillarW : 0, pillars: f.pillars ? pillarCenters(b.minX, b.maxX, f.pillarW, f.pillarSpacing) : [], door: f.storefront === "shutter" ? null : [cx - ow / 2, cx + ow / 2] };
  }
  if (mode === "interior" && s.space.walls && f.arcade) {
    const T = s.space.wall;
    return { x0: b.minX - T, x1: b.maxX + T, z0: b.maxZ + T, z1: b.maxZ + T + s.space.outside, pillarD: f.pillars ? f.pillarW : 0, pillars: f.pillars ? pillarCenters(b.minX - T, b.maxX + T, f.pillarW, f.pillarSpacing) : [], door: null };
  }
  return null;
}

export function pillarCenters(x0: number, x1: number, pw: number, spacing: number) {
  const a = x0 + pw / 2;
  const b = x1 - pw / 2;
  const n = Math.max(1, Math.round((b - a) / Math.max(1.5, spacing)));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

/** 行人走過不會被擋住的物件（陽傘只有中間一根桿子、燈串、布條） */
const OVERHEAD = new Set(["umbrella", "tent", "stringlights", "banner", "awning"]);

/**
 * 騎樓行人通道：找出從騎樓一端走到另一端、沒有被任何地面物件擋住的最寬帶狀空間。
 * 回傳通道的 z 範圍與寬度。
 */
export function walkway(s: Scheme, z: ArcadeZone): { z0: number; z1: number; width: number } {
  const lim0 = z.z0;
  const lim1 = z.z1 - z.pillarD;
  const iv: [number, number][] = [];
  for (const o of s.objects) {
    if (o.hidden || isZone(o.type) || o.parentId || mountOf(o) !== "floor" || o.h < 0.05) continue;
    let cs: P2[] = corners(o);
    if (OVERHEAD.has(o.type)) cs = corners({ x: o.x, z: o.z, w: 0.12, d: 0.12, rot: 0 });
    const xs = cs.map((c) => c[0]);
    if (Math.max(...xs) < z.x0 || Math.min(...xs) > z.x1) continue;
    const zs = cs.map((c) => c[1]);
    const a = Math.max(lim0, Math.min(...zs));
    const b = Math.min(lim1, Math.max(...zs));
    if (b > a) iv.push([a, b]);
  }
  iv.sort((a, b) => a[0] - b[0]);
  let best = { z0: lim0, z1: lim0, width: 0 };
  let cur = lim0;
  for (const [a, b] of iv) {
    if (a > cur && a - cur > best.width) best = { z0: cur, z1: a, width: a - cur };
    cur = Math.max(cur, b);
  }
  if (lim1 - cur > best.width) best = { z0: cur, z1: lim1, width: lim1 - cur };
  return best;
}

// ───────── 周邊擺設範本

export const ARCADE_LAYOUTS: { key: string; name: string; desc: string }[] = [
  { key: "wall", name: "攤車靠店面", desc: "攤車背靠店家，員工站在攤車後面；前方留行人通道，小冰箱放旁邊。" },
  { key: "pillar", name: "攤車靠柱子", desc: "攤車靠騎樓外側柱子、面向騎樓；小桌放在柱子旁，店面前方留給行人。" },
  { key: "seating", name: "攤車＋座位區", desc: "攤車在一側，另一側擺兩張摺疊桌、塑膠椅與冰箱。" },
  { key: "takeout", name: "外帶排隊", desc: "攤車旁設排隊欄柱、旗幟與立牌菜單，適合尖峰外帶。" },
];

/**
 * 套用擺設範本：保留攤車（含檯面上的設備與貼圖），重新擺放周邊物件。
 * 只改變擺設，不產生任何營運數據。
 */
export function applyArcadeLayout(s: Scheme, mode: Mode, key: string, brand: Brand) {
  const z = arcadeZone(s, mode);
  if (!z) return;
  let cart = s.objects.find(isCart);
  // 移除攤車以外的地面物件（掛在攤車上的設備保留）
  const keep = new Set<string>();
  if (cart) {
    keep.add(cart.id);
    const walk = (id: string) => childrenOf(s, id).forEach((c) => (keep.add(c.id), walk(c.id)));
    walk(cart.id);
  }
  for (const o of [...s.objects]) if (!keep.has(o.id) && !isZone(o.type) && mountOf(o) === "floor") removeObj(s, o.id);
  if (!cart) {
    cart = makeObj("cart", 0, 0, { name: "攤車" });
    applyCartStyle(cart, "classic", brand);
    s.objects.push(cart);
    keep.add(cart.id);
  }
  const cx = (z.x0 + z.x1) / 2;
  const inner = z.z1 - z.pillarD;
  const put = (type: string, x: number, zz: number, extra: Partial<SObj> = {}) => {
    const o = makeObj(type, x, zz, extra);
    s.objects.push(o);
    settle(s, o);
    return o;
  };
  const moveCart = (x: number, zz: number, rot: number) => {
    const dx = x - cart!.x;
    const dz = zz - cart!.z;
    for (const id of keep) {
      const o = s.objects.find((q) => q.id === id)!;
      o.x += dx;
      o.z += dz;
    }
    const drot = rot - cart!.rot;
    if (drot) {
      const a = (drot * Math.PI) / 180;
      for (const id of keep) {
        if (id === cart!.id) continue;
        const o = s.objects.find((q) => q.id === id)!;
        const rx = o.x - cart!.x;
        const rz = o.z - cart!.z;
        o.x = cart!.x + rx * Math.cos(a) - rz * Math.sin(a);
        o.z = cart!.z + rx * Math.sin(a) + rz * Math.cos(a);
        o.rot = (o.rot + drot + 360) % 360;
      }
      cart!.rot = rot;
    }
  };
  const cw = cart.w;
  const cd = cart.d;
  // 廣告旗放在柱子旁（柱列上），不佔行人通道
  const flagAt = (preferX: number) => {
    if (z.pillars.length) {
      const px = z.pillars.reduce((a, b) => (Math.abs(b - preferX) < Math.abs(a - preferX) ? b : a));
      const side = px + z.pillarD / 2 + 0.35 > z.x1 ? -1 : 1;
      return put("flag", px + side * (z.pillarD / 2 + 0.3), z.z1 - Math.max(0.2, z.pillarD / 2), { name: "廣告旗" });
    }
    return put("flag", preferX, z.z1 - 0.25, { name: "廣告旗" });
  };
  if (key === "wall") {
    moveCart(cx, z.z0 + 0.8 + cd / 2, 0);
    put("minifridge", cx + cw / 2 + 0.45, z.z0 + 0.35, { name: "小冰箱" });
    put("trash", cx - cw / 2 - 0.35, z.z0 + 0.3, { name: "垃圾桶" });
    put("menuboard", Math.max(z.x0 + 0.4, cx - cw / 2 - 0.5), z.z0 + 0.8 + cd / 2, { name: "立牌菜單", rot: 0 });
  } else if (key === "pillar") {
    const cxp = z.x0 + 0.4 + cw / 2;
    moveCart(cxp, inner - 0.6 - cd / 2, 180);
    put("minifridge", cxp + cw / 2 + 0.4, inner - 0.35, { name: "小冰箱", rot: 180 });
    // 小桌沿著柱列擺放，椅子在桌子兩側，不往騎樓中間伸
    let tx = cxp + cw / 2 + 1.35;
    let i = 0;
    while (tx + 0.75 <= z.x1 && i < 2) {
      const tz = inner - 0.4;
      put("foldtable", tx, tz, { name: `摺疊桌${i + 1}`, w: 0.6, d: 0.6 });
      put("plasticstool", tx - 0.5, tz, { name: "塑膠椅" });
      put("plasticstool", tx + 0.5, tz, { name: "塑膠椅" });
      tx += 1.6;
      i++;
    }
  } else if (key === "seating") {
    const left = z.x0 + 0.95 + cw / 2;
    moveCart(left, z.z0 + 0.8 + cd / 2, 0);
    put("minifridge", z.x0 + 0.35, z.z0 + 0.35, { name: "小冰箱" });
    const sx = Math.min(z.x1 - 0.8, left + cw / 2 + 1.3);
    for (const [i, tx] of [sx, sx + 1.4].entries()) {
      if (tx + 0.5 > z.x1) continue;
      put("foldtable", tx, z.z0 + 0.5, { name: `摺疊桌${i + 1}` });
      put("plasticstool", tx - 0.32, z.z0 + 1.05, { name: "塑膠椅" });
      put("plasticstool", tx + 0.32, z.z0 + 1.05, { name: "塑膠椅" });
    }
    flagAt(z.x1 - 0.8);
  } else {
    moveCart(cx - 0.4, z.z0 + 0.8 + cd / 2, 0);
    // 排隊區在攤車右側、垂直於店面，顧客沿欄柱排隊，不擋騎樓通道
    const qx = Math.min(z.x1 - 0.3, cx - 0.4 + cw / 2 + 0.75);
    put("queue", qx, z.z0 + 0.95, { name: "排隊欄柱", w: 1.4, rot: 90 });
    flagAt(cx - 0.4 - cw / 2);
    put("menuboard", Math.min(z.x1 - 0.35, qx + 0.6), z.z0 + 0.4, { name: "立牌菜單" });
    put("minifridge", cx - 0.4 - cw / 2 - 0.4, z.z0 + 0.35, { name: "小冰箱" });
  }
  fitChildren(s, cart);
  void spec;
}

/**
 * 示範專案：艾格森蛋餅（早餐店）、艾格森行動攤車、艾格森市集攤位。
 * 尺寸是示範用，不是真實店面測量資料；Logo 與吉祥物是可替換的文字占位素材。
 * 工作站作業秒數與每日單量是「示範數值」，請依實際情況修改。
 */
import { applyArcadeLayout, applyCartStyle } from "./arcade";
import { facadeOf, makeObj, makeProject, makeSpace, settle, CART_STATIONS, clone, uid, BREAKFAST_STATIONS } from "./model";
import { styleByKey } from "./styles";
import type { Decal, Project, SObj, Scheme } from "./types";

export const EGG_BRAND = {
  nameZh: "艾格森蛋餅",
  nameEn: "Egg Grove",
  slogan: "小森林的早安，森間的蛋香日常",
  primary: "#2f5d46",
  secondary: "#f2c14e",
  accent: "#fbf6ea",
  font: "round" as const,
  mascotName: "艾森熊",
};

export interface DemoImages {
  logo: string;
  menu: string;
  mascot: string;
}

function put(s: Scheme, type: string, x: number, z: number, extra: Partial<SObj> = {}) {
  const o = makeObj(type, x, z, extra);
  s.objects.push(o);
  settle(s, o);
  return o;
}

function decal(s: Scheme, targetId: string, imageId: string, extra: Partial<Decal>): Decal {
  const d: Decal = { id: uid("d"), targetId, face: "front", u: 0.5, v: 0.55, w: 0.5, aspect: 1, rot: 0, opacity: 1, imageId, name: "Logo", keep: true, ...extra };
  s.decals.push(d);
  return d;
}

const DEMO_SEC: Record<string, number> = { st1: 30, st2: 40, st3: 90, st4: 60, st5: 45, st6: 20, st7: 15 };

export function demoShop(img: DemoImages): Project {
  const p = makeProject("interior", "早餐店", "艾格森蛋餅（示範）", makeSpace(4, 8, 3));
  p.demo = true;
  p.brand = { ...p.brand, ...EGG_BRAND, logoId: img.logo, menuId: img.menu, mascotId: img.mascot };
  const s = p.schemes[0];
  s.name = "方案A：原始配置";
  s.style = clone(styleByKey("forest").s);
  s.note = "示範尺寸：寬 4 公尺、深 8 公尺、高 3 公尺（約 9.68 坪），不是真實店面測量資料。";
  // 區域
  put(s, "zone-work", 2, 2.6, { w: 4, d: 5.2, name: "工作區域" });
  put(s, "zone-guest", 1.25, 6.6, { w: 2.5, d: 2.8, name: "顧客區域" });
  // 門面（前牆 z = 8）
  put(s, "glassdoor", 0.7, 8, { name: "玻璃門" });
  put(s, "bigwindow", 2.0, 8, { w: 1.3, name: "落地窗" });
  put(s, "takeout", 3.35, 8, { w: 1.0, name: "外帶窗口" });
  const sign = put(s, "sign", 1.6, 8.2, { w: 2.9, h: 0.5, y: 2.55, name: "店面招牌", props: { style: "wood", text: "", sub: "", lit: true } });
  put(s, "awning", 2, 8.4, { w: 3.8, d: 0.9, y: 2.05, color: EGG_BRAND.primary, color2: "#fbf6ea", name: "遮雨棚" });
  put(s, "bladesign", 3.6, 8.2, { y: 2.55, name: "圓形側招牌", props: { style: "round" } });
  put(s, "menuboard", 3.45, 8.75, { name: "立牌菜單", texture: img.menu });
  put(s, "plant", 0.0 + 1.55, 8.55, { name: "門口植栽", w: 0.45, d: 0.45 });
  const ot = put(s, "outtable", 2.45, 9.0, { name: "戶外座位" });
  void ot;
  // 後牆（z = 0）
  put(s, "handsink", 2.45, 0.225, { name: "洗手台" });
  put(s, "sink2", 1.55, 0.3, { name: "雙槽洗滌台" });
  put(s, "rack", 0.45, 0.225, { name: "置物架" });
  const fridge = put(s, "fridge", 3.35, 0.35, { name: "直立式冰箱" });
  void fridge;
  put(s, "ac", 1.55, 0.2, { name: "冷氣" });
  // 左牆煎台線（正面朝右）
  const line = put(s, "prep", 0.35, 2.1, { rot: 270, name: "煎台工作檯" });
  line.rot = 270;
  const griddle = put(s, "griddle", 0.35, 2.1, { rot: 270, name: "煎台", stationId: "st3" });
  put(s, "hood", 0.3, 2.1, { name: "排油煙機", w: 1.4 });
  put(s, "fryer", 0.3, 3.2, { rot: 270, name: "炸爐" });
  const ovenBench = put(s, "bench", 0.3, 4.05, { rot: 270, name: "烤台工作檯" });
  void ovenBench;
  put(s, "oven", 0.3, 4.3, { rot: 270, name: "烤箱", stationId: "st4" });
  put(s, "toaster", 0.3, 3.75, { rot: 270, name: "烤麵包機" });
  // 中島備料
  put(s, "prep", 2.25, 2.0, { w: 1.2, name: "備料台", stationId: "st2" });
  // 右牆飲料、包裝
  put(s, "underfridge", 3.65, 3.8, { rot: 90, name: "飲料區工作檯冰箱" });
  put(s, "urn", 3.7, 3.35, { rot: 90, name: "紅茶桶", stationId: "st5" });
  put(s, "urn", 3.7, 3.75, { rot: 90, name: "豆漿桶" });
  put(s, "sealer", 3.75, 4.25, { rot: 90, name: "封口機" });
  put(s, "bench", 3.7, 5.15, { rot: 90, name: "包裝台", stationId: "st6" });
  put(s, "pass", 1.85, 5.0, { w: 1.2, name: "出餐台", stationId: "st7" });
  // 收銀
  const counter = put(s, "counter", 3.4, 7.0, { w: 1.2, name: "收銀櫃台", stationId: "st1" });
  put(s, "pos", 3.5, 7.0, { name: "POS機" });
  // 用餐區
  put(s, "table4", 0.6, 6.15, { rot: 90, name: "四人桌" });
  put(s, "chair", 0.35, 5.6 - 0.25, { rot: 0, name: "木椅" });
  put(s, "chair", 1.15, 5.85, { rot: 90, name: "木椅" });
  put(s, "chair", 1.15, 6.45, { rot: 90, name: "木椅" });
  put(s, "table2", 1.75, 6.35, { name: "雙人桌" });
  put(s, "chair", 1.75, 5.8, { rot: 0, name: "木椅" });
  put(s, "chair", 1.75, 6.9, { rot: 180, name: "木椅" });
  put(s, "wallshelf", 0.1, 6.2, { name: "木質層架" });
  const lightbox = put(s, "lightbox", 3.9, 6.6, { name: "點餐菜單燈箱", texture: img.menu, w: 1.3, h: 0.95, y: 1.55 });
  void lightbox;
  put(s, "pendant", 0.6, 6.15, { name: "吊燈" });
  put(s, "pendant", 1.95, 6.35, { name: "吊燈" });
  put(s, "track", 2, 2.4, { name: "軌道燈", w: 2.4 });
  put(s, "clock", 3.9, 2.0, { name: "時鐘" });
  const brandWall = put(s, "painting", 0.06, 4.6 + 0.0, { name: "品牌牆", w: 1.2, h: 0.9, y: 1.3, texture: img.mascot });
  void brandWall;
  // 品牌貼圖
  decal(s, counter.id, img.logo, { face: "front", u: 0.5, v: 0.55, w: 0.55, name: "收銀台 Logo" });
  decal(s, griddle.id, img.logo, { face: "front", u: 0.5, v: 0.5, w: 0.12, name: "煎台小 Logo", keep: false });
  void sign;
  // 營運示範數值
  s.stations = BREAKFAST_STATIONS.map((st) => ({ ...st, sec: DEMO_SEC[st.id] }));
  s.ops = { ...s.ops, staff: 3, speed: 1, ordersPerDay: 150, openHours: 5, includeMove: true };
  // 方案 B：多一個包裝台，縮短動線
  return p;
}

export function demoCart(img: DemoImages): Project {
  const sp = makeSpace(5, 3.6, 3, false);
  const p = makeProject("cart", "早餐攤車", "艾格森行動攤車（示範）", sp);
  p.demo = true;
  p.brand = { ...p.brand, ...EGG_BRAND, logoId: img.logo, menuId: img.menu, mascotId: img.mascot };
  const s = p.schemes[0];
  s.name = "方案A：早餐攤車";
  s.style = clone(styleByKey("forest").s);
  s.style.floorMat = "concrete";
  s.style.floorColor = "#bdb8ae";
  s.note = "示範尺寸：攤車長 2.4 公尺、寬 1.1 公尺、檯面高 95 公分。";
  const cart = put(s, "cart", 2.5, 1.5, { name: "艾格森攤車", color: EGG_BRAND.primary, color2: "#e9dcc3", props: { canopy: true, wheels: 4, canopyColor: EGG_BRAND.secondary, light: true } });
  put(s, "griddle", 2.1, 1.45, { name: "煎台", stationId: "st2" });
  put(s, "urn", 3.25, 1.3, { name: "紅茶桶", stationId: "st3" });
  put(s, "urn", 3.6, 1.3, { name: "豆漿桶" });
  put(s, "pos", 1.55, 1.7, { name: "POS機", rot: 180, stationId: "st1" });
  put(s, "menuboard", 4.2, 2.7, { name: "立牌菜單", texture: img.menu, rot: 340 });
  put(s, "stool", 1.6, 0.55, { name: "員工椅" });
  put(s, "trash", 4.0, 0.6, { name: "垃圾桶" });
  decal(s, cart.id, img.logo, { face: "front", u: 0.5, v: 0.5, w: 0.55, name: "攤車正面 Logo" });
  decal(s, cart.id, img.menu, { face: "left", u: 0.5, v: 0.5, w: 0.62, aspect: 0.75, name: "側面菜單" });
  s.stations = clone(CART_STATIONS).map((st, i) => ({ ...st, sec: [25, 80, 20][i] }));
  s.ops = { ...s.ops, staff: 2, speed: 1, ordersPerDay: 80, openHours: 4, sequence: s.stations.map((x) => x.id), includeMove: true };
  return p;
}

export function demoBooth(img: DemoImages): Project {
  const sp = makeSpace(3, 3, 3, false);
  const p = makeProject("booth", "3×3公尺", "艾格森市集攤位（示範）", sp);
  p.demo = true;
  p.brand = { ...p.brand, ...EGG_BRAND, logoId: img.logo, menuId: img.menu, mascotId: img.mascot };
  const s = p.schemes[0];
  s.name = "方案A：3×3 帳篷攤位";
  s.style = clone(styleByKey("forest").s);
  s.style.floorMat = "concrete";
  s.style.floorColor = "#c9c3b6";
  s.note = "示範尺寸：3 × 3 公尺市集攤位。";
  put(s, "tent", 1.5, 1.5, { name: "帳篷", color: "#fbf6ea", color2: EGG_BRAND.primary });
  const back = put(s, "backdrop", 1.5, 0.12, { name: "品牌背板", texture: img.mascot, color: EGG_BRAND.primary });
  void back;
  const table = put(s, "booth-table", 1.5, 2.45, { name: "展示桌", color: EGG_BRAND.primary, stationId: "st3" });
  put(s, "goods", 0.95, 2.45, { name: "商品展示" });
  put(s, "goods", 1.55, 2.45, { name: "商品展示" });
  put(s, "griddle", 1.5, 1.25, { name: "煎台" });
  const prep = put(s, "bench", 1.5, 1.25, { name: "製作檯", stationId: "st2" });
  void prep;
  put(s, "cashbox", 2.55, 1.8, { name: "收銀區", rot: 270, stationId: "st1" });
  put(s, "pos", 2.55, 1.8, { name: "POS機", rot: 270 });
  put(s, "booth-rack", 0.35, 1.5, { name: "展示架", rot: 90 });
  put(s, "banner", 1.5, 2.95, { name: "品牌布條", y: 2.05, texture: img.logo, color: EGG_BRAND.primary });
  put(s, "stringlights", 1.5, 2.9, { name: "燈串", y: 2.35, w: 2.9 });
  decal(s, table.id, img.logo, { face: "front", u: 0.5, v: 0.5, w: 0.45, name: "桌巾 Logo" });
  s.stations = clone(CART_STATIONS).map((st, i) => ({ ...st, sec: [25, 80, 20][i] }));
  s.ops = { ...s.ops, staff: 2, speed: 1, ordersPerDay: 100, openHours: 6, sequence: s.stations.map((x) => x.id), includeMove: true };
  // 修正放置順序：煎台要在製作檯建立之後放上去
  const g = s.objects.find((o) => o.type === "griddle")!;
  settle(s, g);
  return p;
}

/** 空白新專案的起始內容 */
export function starter(p: Project) {
  const s = p.schemes[0];
  if (p.mode === "interior") {
    const w = s.space.w;
    const d = s.space.d;
    put(s, "glassdoor", Math.min(1, w / 4), d);
    put(s, "bigwindow", w * 0.62, d, { w: Math.min(1.8, w * 0.4) });
    put(s, "sign", w / 2, d + 0.2, { w: Math.min(3.6, w * 0.85), h: 0.5, y: Math.min(2.48, s.space.h - 0.6), props: { style: "flat" } });
  } else if (p.mode === "arcade") {
    const cart = makeObj("cart", s.space.w / 2, 0.8 + 0.45, { name: p.kind });
    const key = p.kind === "日式屋台" ? "yatai" : p.kind === "咖啡攤車" ? "coffee" : p.kind === "夜市小吃" ? "steel" : p.kind === "飲料攤車" ? "kiosk" : "classic";
    applyCartStyle(cart, key, p.brand);
    s.objects.push(cart);
    settle(s, cart);
    applyArcadeLayout(s, "arcade", "wall", p.brand);
  } else if (p.mode === "cart") {
    put(s, "cart", s.space.w / 2, s.space.d / 2, { props: { canopy: true, wheels: 4 } });
  } else {
    put(s, "tent", s.space.w / 2, s.space.d / 2, { w: s.space.w, d: s.space.d });
    put(s, "booth-table", s.space.w / 2, s.space.d - 0.5, { w: Math.min(1.8, s.space.w - 0.4) });
  }
}

/** 騎樓攤車示範：店門口騎樓擺一台早餐攤車，旁邊小冰箱、兩張摺疊桌 */
export function demoArcade(img: DemoImages): Project {
  const sp = makeSpace(6.4, 3.6, 3.2, false);
  const p = makeProject("arcade", "早餐攤車", "艾格森騎樓攤車（示範）", sp);
  p.demo = true;
  p.brand = { ...p.brand, ...EGG_BRAND, logoId: img.logo, menuId: img.menu, mascotId: img.mascot };
  const s = p.schemes[0];
  s.name = "方案A：攤車＋座位區";
  s.style = clone(styleByKey("forest").s);
  const f = facadeOf(s, "arcade");
  f.storefront = "shutter";
  f.upper = 2;
  f.walkway = 1.2;
  s.note = "示範：騎樓寬 6.4 公尺、深 3.6 公尺、淨高 3.2 公尺；攤車 180×90 公分。騎樓能否擺攤請先向所在縣市確認。";
  const cart = makeObj("cart", 2, 1.3, { name: "艾格森攤車" });
  applyCartStyle(cart, "classic", p.brand);
  cart.props = { ...cart.props, signText: "艾格森蛋餅", stringLights: true };
  s.objects.push(cart);
  settle(s, cart);
  put(s, "griddle", 1.9, 1.25, { name: "煎台" });
  put(s, "urn", 2.6, 1.15, { name: "紅茶桶" });
  put(s, "pos", 1.3, 1.5, { name: "POS機", rot: 180 });
  applyArcadeLayout(s, "arcade", "seating", p.brand);
  decal(s, cart.id, img.menu, { face: "right", u: 0.5, v: 0.5, w: 0.6, aspect: 0.75, name: "側面菜單" });
  decal(s, cart.id, img.logo, { face: "front", u: 0.2, v: 0.5, w: 0.3, name: "攤車正面 Logo" });
  return p;
}

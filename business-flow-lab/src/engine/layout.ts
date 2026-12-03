/**
 * 工作區規劃：場地長寬、機具與桌位擺放、配置檢查。
 * 單位是公分，左上角為原點，x 往右、y 往下。
 * 屬於某個工作站的機具，台數就是那一站可以同時處理的訂單數；桌位是內用送餐的目的地。
 */
import type { ProjectConfig, Station } from "./types";

export type Rot = 0 | 90 | 180 | 270;
export const addRot = (r: Rot, deg: number) => ((((r + deg) % 360) + 360) % 360) as Rot;

export interface LayoutItem {
  id: string;
  /** 內建機具代號，自訂機具為 "custom" */
  type: string;
  name: string;
  /** 未旋轉時的寬（左右）與深（前後） */
  w: number;
  d: number;
  /** 高度（公分），只做標示，不影響平面配置與模擬 */
  h?: number;
  x: number;
  y: number;
  /** 旋轉角度（順時針）；90、270 時寬深互換 */
  rot: Rot;
  /** 鏡像（左右翻轉）：門的鉸鏈換到另一邊 */
  flip?: boolean;
  /** 屬於哪一個工作站；桌位、冰箱、層架等設施為 null */
  stationId: string | null;
  /** 圖層：數字大的畫在上面（重疊時看得到）；沒設定時平台在下、其他在上 */
  layer?: number;
  /** 當作平台（工作台等，上面可以放機具）；沒設定時依種類判斷 */
  platform?: boolean;
  /** 也可以共用這台機具的其他工作站（同一時間只能一站在用） */
  shareStationIds?: string[];
}

/** 標示的走道（長方形）。只是標示，人員走路不受限於走道；配置檢查會提醒機具佔到走道。 */
export interface Aisle {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  d: number;
}

export interface FloorLayout {
  widthCm: number;
  depthCm: number;
  /** 最小走道寬度 */
  aisleCm: number;
  items: LayoutItem[];
  aisles?: Aisle[];
  /** 裝修配置：門窗、隔間、燈具（隔間會擋路，門窗與燈只是標示） */
  fixtures?: LayoutItem[];
  /** 鎖定場地尺寸：鎖定後不能改場地寬、深（欄位停用、邊框把手隱藏） */
  sizeLocked?: boolean;
}

export interface EquipmentSpec {
  key: string;
  name: string;
  w: number;
  d: number;
  group: string;
}

/** 餐飲業常見機具與桌位（常見尺寸，擺放後可修改）。 */
export const EQUIPMENT_LIBRARY: EquipmentSpec[] = [
  { key: "counter", name: "點餐櫃檯", w: 120, d: 60, group: "前場" },
  { key: "pos", name: "收銀台", w: 100, d: 60, group: "前場" },
  { key: "pass", name: "出餐檯", w: 150, d: 50, group: "前場" },
  { key: "pickup", name: "外送取餐架", w: 90, d: 40, group: "前場" },
  { key: "showcase", name: "展示冰櫃", w: 120, d: 80, group: "前場" },
  { key: "griddle", name: "煎台", w: 90, d: 70, group: "廚房" },
  { key: "stove", name: "瓦斯爐台", w: 120, d: 75, group: "廚房" },
  { key: "fryer", name: "炸爐", w: 50, d: 70, group: "廚房" },
  { key: "oven", name: "烤箱", w: 60, d: 60, group: "廚房" },
  { key: "steamer", name: "蒸櫃", w: 80, d: 70, group: "廚房" },
  { key: "toaster", name: "烤麵包機", w: 45, d: 40, group: "廚房" },
  { key: "microwave", name: "微波爐", w: 50, d: 40, group: "廚房" },
  { key: "sink", name: "水槽", w: 90, d: 60, group: "廚房" },
  { key: "bench", name: "工作台", w: 120, d: 60, group: "工作台" },
  { key: "prep", name: "備料台", w: 150, d: 70, group: "工作台" },
  { key: "packing", name: "包裝台", w: 120, d: 70, group: "工作台" },
  { key: "fridge1", name: "單門冰箱", w: 70, d: 75, group: "冷藏與飲料" },
  { key: "fridge2", name: "雙門冰箱", w: 120, d: 75, group: "冷藏與飲料" },
  { key: "underfridge", name: "工作台冰箱", w: 150, d: 70, group: "冷藏與飲料" },
  { key: "teabar", name: "飲料吧台", w: 180, d: 70, group: "冷藏與飲料" },
  { key: "coffee", name: "咖啡機", w: 80, d: 60, group: "冷藏與飲料" },
  { key: "ice", name: "製冰機", w: 60, d: 70, group: "冷藏與飲料" },
  { key: "shelf", name: "層架", w: 90, d: 45, group: "冷藏與飲料" },
  { key: "table2", name: "兩人桌", w: 70, d: 70, group: "用餐區" },
  { key: "table4", name: "四人桌", w: 120, d: 75, group: "用餐區" },
  { key: "table6", name: "六人長桌", w: 180, d: 75, group: "用餐區" },
  { key: "chair", name: "椅子", w: 45, d: 45, group: "用餐區" },
  { key: "stool", name: "吧台椅", w: 40, d: 40, group: "用餐區" },
  { key: "longbench", name: "長椅", w: 120, d: 40, group: "用餐區" },
  { key: "trash", name: "回收台", w: 60, d: 40, group: "用餐區" },
];

export const findSpec = (key: string) => EQUIPMENT_LIBRARY.find((e) => e.key === key) ?? FIXTURE_LIBRARY.find((e) => e.key === key);

/** 裝修配置：門窗、隔間、燈具（常見尺寸，擺放後可修改）。 */
export const FIXTURE_LIBRARY: EquipmentSpec[] = [
  { key: "fx-door", name: "單開門", w: 90, d: 10, group: "門窗" },
  { key: "fx-door2", name: "雙開門", w: 160, d: 10, group: "門窗" },
  { key: "fx-slide", name: "推拉門", w: 120, d: 10, group: "門窗" },
  { key: "fx-auto", name: "自動門", w: 180, d: 10, group: "門窗" },
  { key: "fx-window", name: "窗戶", w: 120, d: 10, group: "門窗" },
  { key: "fx-wall", name: "隔間牆", w: 200, d: 12, group: "隔間" },
  { key: "fx-half", name: "半高隔板", w: 120, d: 6, group: "隔間" },
  { key: "fx-glass", name: "玻璃隔間", w: 200, d: 6, group: "隔間" },
  { key: "fx-pillar", name: "柱子", w: 40, d: 40, group: "隔間" },
  { key: "fx-ceiling", name: "吸頂燈", w: 50, d: 50, group: "燈具" },
  { key: "fx-down", name: "嵌燈", w: 15, d: 15, group: "燈具" },
  { key: "fx-pendant", name: "吊燈", w: 40, d: 40, group: "燈具" },
  { key: "fx-track", name: "軌道燈", w: 120, d: 8, group: "燈具" },
];

export type FixtureKind = "door" | "window" | "wall" | "light";
export function fixtureKind(type: string): FixtureKind {
  if (type === "fx-window") return "window";
  if (type.startsWith("fx-door") || type === "fx-slide" || type === "fx-auto") return "door";
  if (type === "fx-wall" || type === "fx-half" || type === "fx-glass" || type === "fx-pillar") return "wall";
  return "light";
}
/** 會擋住人員走路的裝修（隔間、柱子） */
export const blocksWalking = (it: LayoutItem) => fixtureKind(it.type) === "wall";

/** 門往哪邊開：rot 0 往上開、90 往右、180 往下、270 往左；鏡像時鉸鏈換到另一端。 */
const SWING_DIR: Record<Rot, [number, number]> = { 0: [0, -1], 90: [1, 0], 180: [0, 1], 270: [-1, 0] };

export interface DoorLeaf {
  hinge: { x: number; y: number };
  closed: { x: number; y: number };
  open: { x: number; y: number };
  len: number;
}

/** 單開、雙開門的門片與開門需要的空間（推拉門、自動門沒有）。開門範圍可以超出場地（往外開的門）。 */
export function doorSwing(it: LayoutItem): { leaves: DoorLeaf[]; area: { x1: number; y1: number; x2: number; y2: number } } | null {
  if (it.type !== "fx-door" && it.type !== "fx-door2") return null;
  const r = rectOf(it);
  const [dx, dy] = SWING_DIR[it.rot] ?? SWING_DIR[0];
  const [ax, ay] = [-dy, dx];
  const half = it.d / 2;
  const ex = (r.x1 + r.x2) / 2 + dx * half;
  const ey = (r.y1 + r.y2) / 2 + dy * half;
  const e1 = { x: ex - (ax * it.w) / 2, y: ey - (ay * it.w) / 2 };
  const e2 = { x: ex + (ax * it.w) / 2, y: ey + (ay * it.w) / 2 };
  const leaf = (hinge: { x: number; y: number }, closed: { x: number; y: number }, len: number): DoorLeaf => ({ hinge, closed, len, open: { x: hinge.x + dx * len, y: hinge.y + dy * len } });
  const leaves = it.type === "fx-door2" ? [leaf(e1, { x: ex, y: ey }, it.w / 2), leaf(e2, { x: ex, y: ey }, it.w / 2)] : it.flip ? [leaf(e2, e1, it.w)] : [leaf(e1, e2, it.w)];
  const L = it.type === "fx-door2" ? it.w / 2 : it.w;
  const xs = [e1.x, e2.x, e1.x + dx * L, e2.x + dx * L];
  const ys = [e1.y, e2.y, e1.y + dy * L, e2.y + dy * L];
  return { leaves, area: { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) } };
}

/** 常見高度（公分）；沒列出的工作台類用 85 公分。 */
const HEIGHTS: Record<string, number> = { chair: 85, stool: 75, longbench: 45, "fx-door": 210, "fx-door2": 210, "fx-slide": 210, "fx-auto": 220, "fx-window": 120, "fx-wall": 270, "fx-half": 110, "fx-glass": 270, "fx-pillar": 300, "fx-ceiling": 270, "fx-down": 270, "fx-pendant": 200, "fx-track": 270, fridge1: 185, fridge2: 185, showcase: 120, shelf: 180, ice: 90, coffee: 60, table2: 75, table4: 75, table6: 75, toaster: 30, microwave: 30, pickup: 150, hood: 60 };
export const defaultHeight = (key: string) => HEIGHTS[key] ?? 85;
export const isTable = (it: LayoutItem) => it.type.startsWith("table");
/** 椅子類（畫成座位顏色；會擋路，但不是送餐目的地） */
/** 預設當作平台的種類：上面可以放烤麵包機、咖啡機等機具。 */
export const PLATFORM_TYPES = new Set(["bench", "prep", "packing", "underfridge"]);
export const isPlatform = (it: LayoutItem) => it.platform ?? PLATFORM_TYPES.has(it.type);
export const layerOf = (it: LayoutItem) => it.layer ?? (isPlatform(it) ? -1 : 0);
/** 依圖層排序（下層先畫），同一層維持原本順序。 */
export function drawOrder<T extends LayoutItem>(items: T[]): T[] {
  return items.map((it, i) => ({ it, i })).sort((a, b) => layerOf(a.it) - layerOf(b.it) || a.i - b.i).map((x) => x.it);
}
/** 放在平台上的機具 id（和某個平台重疊、本身不是平台）。 */
export function stackedOn(items: LayoutItem[]) {
  const out = new Map<string, string>();
  for (const a of items) {
    if (isPlatform(a)) continue;
    const ra = rectOf(a);
    for (const b of items) {
      if (b === a || !isPlatform(b)) continue;
      const rb = rectOf(b);
      if (Math.min(ra.x2, rb.x2) - Math.max(ra.x1, rb.x1) > 0.5 && Math.min(ra.y2, rb.y2) - Math.max(ra.y1, rb.y1) > 0.5) {
        out.set(a.id, b.id);
        break;
      }
    }
  }
  return out;
}

export const isSeat = (it: LayoutItem) => it.type === "chair" || it.type === "stool" || it.type === "longbench";

/** 建議配置時，依工作站圖示放哪一種機具。 */
const ICON_TO_EQUIPMENT: Record<string, string> = {
  ClipboardList: "counter",
  Receipt: "pos",
  Package: "prep",
  ChefHat: "griddle",
  Flame: "stove",
  ShieldCheck: "packing",
  ShoppingBag: "packing",
  CupSoda: "teabar",
  Coffee: "coffee",
  Utensils: "pass",
  Bike: "pickup",
};

export function stationEquipment(icon: string): EquipmentSpec {
  return findSpec(ICON_TO_EQUIPMENT[icon] ?? "bench") ?? EQUIPMENT_LIBRARY[0];
}

let seq = 0;
export const itemId = () => `it_${Date.now().toString(36)}${(seq++).toString(36)}`;

export function footprint(it: LayoutItem) {
  return it.rot === 90 || it.rot === 270 ? { w: it.d, h: it.w } : { w: it.w, h: it.d };
}

export function rectOf(it: LayoutItem) {
  const f = footprint(it);
  return { x1: it.x, y1: it.y, x2: it.x + f.w, y2: it.y + f.h };
}

/** 某一站在工作區裡的機具（台數＝同時處理量）。 */
export function stationItems(layout: FloorLayout, stationId: string) {
  return layout.items.filter((it) => it.stationId === stationId || !!it.shareStationIds?.includes(stationId));
}

/** 這台機具給哪些工作站用（主要站在前）。 */
export function itemStationIds(it: LayoutItem): string[] {
  return it.stationId ? [it.stationId, ...(it.shareStationIds ?? []).filter((x) => x !== it.stationId)] : [...(it.shareStationIds ?? [])];
}

/** 把某一站從機具上拿掉；如果是主要站，換下一個共用站當主要站。 */
export function withoutStation(it: LayoutItem, stationId: string): LayoutItem {
  const rest = itemStationIds(it).filter((x) => x !== stationId);
  return { ...it, stationId: rest[0] ?? null, shareStationIds: rest.length > 1 ? rest.slice(1) : undefined };
}

/** 把某一站加進機具（沒有主要站就當主要站，否則變共用）。 */
export function withStation(it: LayoutItem, stationId: string): LayoutItem {
  const ids = itemStationIds(it);
  if (ids.includes(stationId)) return it;
  const all = [...ids, stationId];
  return { ...it, stationId: all[0], shareStationIds: all.length > 1 ? all.slice(1) : undefined };
}

/**
 * 建議配置：工作站機具依流程順序沿牆排成 U 字型（上牆左→右、右牆上→下、下牆右→左、左牆下→上），
 * 若場地夠大，在下方留用餐區放四人桌。放不下的機具放在中間並會被標示重疊。
 */
export function suggestLayout(stations: Station[], widthCm: number, depthCm: number, aisleCm = 90, withTables = true): { layout: FloorLayout; overflow: number } {
  const W = Math.max(200, widthCm);
  const fullH = Math.max(200, depthCm);
  // 深度 5 公尺以上才切出下方 40% 當用餐區
  const diningH = withTables && fullH >= 500 ? Math.round(fullH * 0.4) : 0;
  const H = fullH - diningH;
  const gap = 10;
  const queue: LayoutItem[] = stations.map((s) => {
    const spec = stationEquipment(s.icon);
    return { id: itemId(), type: spec.key, name: `${s.name}・${spec.name}`, w: spec.w, d: spec.d, x: 0, y: 0, rot: 0, stationId: s.id };
  });
  const placed: LayoutItem[] = [];
  let topX = 0;
  let topDepth = 0;
  let rightY = 0;
  let rightDepth = 0;
  let bottomX = W;
  let bottomDepth = 0;
  let leftY = H;
  let wall = 0;
  let overflow = 0;
  for (const it of queue) {
    let done = false;
    while (!done && wall < 4) {
      if (wall === 0) {
        if (topX + it.w <= W) {
          placed.push({ ...it, x: topX, y: 0 });
          topX += it.w + gap;
          topDepth = Math.max(topDepth, it.d);
          done = true;
        } else wall = 1;
      } else if (wall === 1) {
        const y0 = Math.max(rightY, topDepth + gap);
        if (y0 + it.w <= H) {
          placed.push({ ...it, x: W - it.d, y: y0, rot: 90 });
          rightY = y0 + it.w + gap;
          rightDepth = Math.max(rightDepth, it.d);
          done = true;
        } else wall = 2;
      } else if (wall === 2) {
        const xEnd = Math.min(bottomX, W - rightDepth - gap);
        if (xEnd - it.w >= 0) {
          placed.push({ ...it, x: xEnd - it.w, y: H - it.d });
          bottomX = xEnd - it.w - gap;
          bottomDepth = Math.max(bottomDepth, it.d);
          done = true;
        } else wall = 3;
      } else {
        const yEnd = Math.min(leftY, H - bottomDepth - gap);
        if (yEnd - it.w >= topDepth + gap) {
          placed.push({ ...it, x: 0, y: yEnd - it.w, rot: 90 });
          leftY = yEnd - it.w - gap;
          done = true;
        } else wall = 4;
      }
    }
    if (!done) {
      overflow++;
      placed.push({ ...it, x: Math.max(0, (W - it.w) / 2), y: Math.max(0, (H - it.d) / 2) });
    }
  }
  if (diningH) {
    const t = findSpec("table4")!;
    const y = H + Math.max(aisleCm, (diningH - t.d) / 2);
    const n = Math.max(1, Math.floor((W + aisleCm) / (t.w + aisleCm)));
    const span = n * t.w + (n - 1) * aisleCm;
    for (let k = 0; k < n; k++) placed.push({ id: itemId(), type: t.key, name: `四人桌${k + 1}`, w: t.w, d: t.d, x: (W - span) / 2 + k * (t.w + aisleCm), y: Math.min(y, fullH - t.d), rot: 0, stationId: null });
  }
  return { layout: { widthCm: W, depthCm: fullH, aisleCm, items: placed }, overflow };
}

export interface LayoutIssue {
  kind: "overlap" | "outside" | "narrow" | "aisle" | "door";
  ids: string[];
  text: string;
}

export interface LayoutCheck {
  floorM2: number;
  itemsM2: number;
  coverage: number;
  tables: number;
  aisleM2: number;
  fixtures: number;
  issues: LayoutIssue[];
}

export function checkLayout(layout: FloorLayout): LayoutCheck {
  const { widthCm: W, depthCm: H, items } = layout;
  const issues: LayoutIssue[] = [];
  let area = 0;
  for (const it of items) {
    const r = rectOf(it);
    area += (r.x2 - r.x1) * (r.y2 - r.y1);
    if (r.x1 < -0.5 || r.y1 < -0.5 || r.x2 > W + 0.5 || r.y2 > H + 0.5) issues.push({ kind: "outside", ids: [it.id], text: `「${it.name}」超出場地範圍` });
  }
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = rectOf(items[i]);
      const b = rectOf(items[j]);
      const ox = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
      const oy = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
      if (ox > 0.5 && oy > 0.5) {
        // 機具放在平台（工作台）上：正常，不算重疊
        if (isPlatform(items[i]) !== isPlatform(items[j])) continue;
        issues.push({ kind: "overlap", ids: [items[i].id, items[j].id], text: `「${items[i].name}」和「${items[j].name}」重疊` });
        continue;
      }
      // 面對面（另一方向有重疊）且距離小於走道寬度；小於一個人肩寬（45 公分）的縫隙視為併排、不是通道
      const gapX = Math.max(a.x1, b.x1) - Math.min(a.x2, b.x2);
      const gapY = Math.max(a.y1, b.y1) - Math.min(a.y2, b.y2);
      const gap = oy > 0 ? gapX : ox > 0 ? gapY : Infinity;
      if (gap >= 45 && gap < layout.aisleCm) issues.push({ kind: "narrow", ids: [items[i].id, items[j].id], text: `「${items[i].name}」和「${items[j].name}」之間只有 ${Math.round(gap)} 公分，小於走道 ${layout.aisleCm} 公分` });
    }
  }
  let aisleArea = 0;
  for (const a of layout.aisles ?? []) {
    aisleArea += a.w * a.d;
    const width = Math.min(a.w, a.d);
    if (width < layout.aisleCm) issues.push({ kind: "aisle", ids: [a.id], text: `「${a.name}」寬 ${Math.round(width)} 公分，小於最小走道 ${layout.aisleCm} 公分` });
    for (const it of items) {
      const r = rectOf(it);
      const ox = Math.min(r.x2, a.x + a.w) - Math.max(r.x1, a.x);
      const oy = Math.min(r.y2, a.y + a.d) - Math.max(r.y1, a.y);
      if (ox > 1 && oy > 1) issues.push({ kind: "aisle", ids: [a.id, it.id], text: `「${it.name}」佔到「${a.name}」` });
    }
  }
  const fixtures = layout.fixtures ?? [];
  const hit = (a: { x1: number; y1: number; x2: number; y2: number }, b: { x1: number; y1: number; x2: number; y2: number }) => Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) > 1 && Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) > 1;
  for (const f of fixtures) {
    const fr = rectOf(f);
    // 裝修（例如往外開的門）可以超出場地，不提醒
    if (blocksWalking(f)) for (const it of items) if (hit(fr, rectOf(it))) issues.push({ kind: "overlap", ids: [f.id, it.id], text: `「${it.name}」和「${f.name}」重疊` });
    const sw = doorSwing(f)?.area;
    if (sw) for (const it of [...items, ...fixtures.filter(blocksWalking)]) if (it.id !== f.id && hit(sw, rectOf(it))) issues.push({ kind: "door", ids: [f.id, it.id], text: `「${it.name}」擋到「${f.name}」開門的空間` });
  }
  const floor = W * H;
  return { floorM2: floor / 10000, itemsM2: area / 10000, coverage: floor ? area / floor : 0, tables: items.filter(isTable).length, aisleM2: aisleArea / 10000, fixtures: fixtures.length, issues };
}

/** 方便 UI 使用：每站有幾台機具。 */
export function equipmentCounts(config: ProjectConfig) {
  return config.stations.map((s) => stationItems(config.layout, s.id).length);
}

/**
 * 整個場地順時針轉 90 度：寬深互換，所有機具、桌位、走道跟著轉（機具的寬深方向一起轉）。
 * 原本 (x, y) 的點 → (原深 − y, x)。
 */
export function rotateLayoutCW(l: FloorLayout): FloorLayout {
  const H = l.depthCm;
  return {
    ...l,
    widthCm: l.depthCm,
    depthCm: l.widthCm,
    items: l.items.map((it) => {
      const r = rectOf(it);
      return { ...it, x: H - r.y2, y: r.x1, rot: addRot(it.rot, 90) };
    }),
    aisles: (l.aisles ?? []).map((a) => ({ ...a, x: H - (a.y + a.d), y: a.x, w: a.d, d: a.w })),
    fixtures: (l.fixtures ?? []).map((it) => {
      const r = rectOf(it);
      return { ...it, x: H - r.y2, y: r.x1, rot: addRot(it.rot, 90) };
    }),
  };
}

/** 機具原地旋轉（預設 90 度，也可 180 度）：以中心點為軸，位置不會跑掉。 */
export function rotateItemInPlace(it: LayoutItem, deg: 90 | 180 = 90): LayoutItem {
  if (deg === 180) return { ...it, rot: addRot(it.rot, 180) };
  const f = footprint(it);
  const cx = it.x + f.w / 2;
  const cy = it.y + f.h / 2;
  // 轉完後佔用的寬＝原本的高
  return { ...it, rot: addRot(it.rot, 90), x: cx - f.h / 2, y: cy - f.w / 2 };
}

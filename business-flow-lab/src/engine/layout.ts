/**
 * 工作區規劃：場地長寬、機具擺放、建議配置與動線計算。
 * 單位一律是公分（cm），左上角為原點，x 往右、y 往下。
 * 這裡只是平面配置，不影響模擬結果；可把動線距離換算成「移動至下一站」秒數再套用到模擬。
 */
import type { ProjectConfig } from "./types";

export interface LayoutItem {
  id: string;
  /** 內建機具代號，自訂機具為 "custom" */
  type: string;
  name: string;
  /** 寬（左右）與深（前後），未旋轉時的尺寸 */
  w: number;
  d: number;
  /** 左上角位置 */
  x: number;
  y: number;
  rot: 0 | 90;
  /** 屬於哪一個工作站；null 代表一般設施（例如座位、層架） */
  stationId: string | null;
}

export interface FloorLayout {
  widthCm: number;
  depthCm: number;
  /** 最小走道寬度，低於這個距離會提醒 */
  aisleCm: number;
  items: LayoutItem[];
}

export interface EquipmentSpec {
  key: string;
  name: string;
  w: number;
  d: number;
  group: string;
}

/** 內建機具清單（常見尺寸，可在擺放後自行修改）。 */
export const EQUIPMENT_LIBRARY: EquipmentSpec[] = [
  { key: "counter", name: "點餐櫃檯", w: 120, d: 60, group: "前場服務" },
  { key: "pos", name: "收銀台", w: 100, d: 60, group: "前場服務" },
  { key: "pass", name: "出餐檯", w: 150, d: 50, group: "前場服務" },
  { key: "showcase", name: "展示冰櫃", w: 120, d: 80, group: "前場服務" },
  { key: "griddle", name: "煎台", w: 90, d: 70, group: "廚房設備" },
  { key: "stove", name: "瓦斯爐台", w: 120, d: 75, group: "廚房設備" },
  { key: "fryer", name: "油炸機", w: 50, d: 70, group: "廚房設備" },
  { key: "oven", name: "烤箱", w: 60, d: 60, group: "廚房設備" },
  { key: "toaster", name: "烤麵包機", w: 45, d: 40, group: "廚房設備" },
  { key: "hood", name: "排油煙罩", w: 180, d: 90, group: "廚房設備" },
  { key: "sink", name: "水槽", w: 90, d: 60, group: "廚房設備" },
  { key: "fridge1", name: "單門冰箱", w: 70, d: 75, group: "冷藏冷凍" },
  { key: "fridge2", name: "雙門冰箱", w: 120, d: 75, group: "冷藏冷凍" },
  { key: "underfridge", name: "工作台冰箱", w: 150, d: 70, group: "冷藏冷凍" },
  { key: "freezer", name: "冷凍櫃", w: 130, d: 70, group: "冷藏冷凍" },
  { key: "ice", name: "製冰機", w: 60, d: 70, group: "飲料吧台" },
  { key: "teabar", name: "飲料吧台", w: 180, d: 70, group: "飲料吧台" },
  { key: "sealer", name: "封口機", w: 40, d: 50, group: "飲料吧台" },
  { key: "coffee", name: "咖啡機", w: 80, d: 60, group: "飲料吧台" },
  { key: "bench", name: "不鏽鋼工作台", w: 120, d: 60, group: "工作台" },
  { key: "bench150", name: "長工作台", w: 150, d: 70, group: "工作台" },
  { key: "packing", name: "包裝台", w: 120, d: 70, group: "工作台" },
  { key: "qc", name: "品檢台", w: 100, d: 60, group: "工作台" },
  { key: "shelf", name: "層架", w: 90, d: 45, group: "倉儲物流" },
  { key: "rack", name: "貨架", w: 120, d: 60, group: "倉儲物流" },
  { key: "pallet", name: "棧板區", w: 120, d: 100, group: "倉儲物流" },
  { key: "scale", name: "磅秤台", w: 60, d: 60, group: "倉儲物流" },
  { key: "dock", name: "出貨暫存區", w: 150, d: 100, group: "倉儲物流" },
  { key: "machine", name: "加工機台", w: 150, d: 100, group: "製造" },
  { key: "assembly", name: "組裝線台", w: 200, d: 80, group: "製造" },
  { key: "table2", name: "兩人座位", w: 70, d: 70, group: "座位與其他" },
  { key: "table4", name: "四人座位", w: 120, d: 75, group: "座位與其他" },
  { key: "trash", name: "回收桶", w: 50, d: 40, group: "座位與其他" },
];

export const findSpec = (key: string) => EQUIPMENT_LIBRARY.find((e) => e.key === key);

/** 依工作站圖示決定建議配置時用哪一種機具。 */
const ICON_TO_EQUIPMENT: Record<string, string> = {
  ClipboardList: "counter",
  Package: "bench",
  ChefHat: "griddle",
  ShieldCheck: "packing",
  Receipt: "pos",
  CupSoda: "teabar",
  ShoppingBag: "pos",
  Truck: "dock",
  Wrench: "machine",
  Boxes: "rack",
  Scale: "scale",
  Store: "counter",
};

export function stationEquipment(icon: string): EquipmentSpec {
  return findSpec(ICON_TO_EQUIPMENT[icon] ?? "bench") ?? EQUIPMENT_LIBRARY[0];
}

let seq = 0;
export const itemId = () => `it_${Date.now().toString(36)}${(seq++).toString(36)}`;

/** 旋轉後實際佔用的寬與深。 */
export function footprint(it: LayoutItem) {
  return it.rot === 90 ? { w: it.d, h: it.w } : { w: it.w, h: it.d };
}

export function rectOf(it: LayoutItem) {
  const f = footprint(it);
  return { x1: it.x, y1: it.y, x2: it.x + f.w, y2: it.y + f.h };
}

export function defaultLayout(): FloorLayout {
  return { widthCm: 600, depthCm: 400, aisleCm: 90, items: [] };
}

/**
 * 建議配置：依工作站順序沿著牆面排成 U 字型（上牆左→右、右牆上→下、下牆右→左、左牆下→上），
 * 每站依「設備可同時處理數量」放幾台機具，中間留走道。放不下的會排在中間並標示重疊。
 */
export function suggestLayout(config: ProjectConfig, widthCm: number, depthCm: number, aisleCm = 90): { layout: FloorLayout; overflow: number } {
  const W = Math.max(100, widthCm);
  const H = Math.max(100, depthCm);
  const gap = 10;
  const queue: LayoutItem[] = [];
  for (const s of config.stations) {
    const spec = stationEquipment(s.icon);
    const n = Math.max(1, Math.min(6, s.equipment));
    for (let k = 0; k < n; k++) queue.push({ id: itemId(), type: spec.key, name: n > 1 ? `${s.name}・${spec.name}${k + 1}` : `${s.name}・${spec.name}`, w: spec.w, d: spec.d, x: 0, y: 0, rot: 0, stationId: s.id });
  }
  const placed: LayoutItem[] = [];
  // 四面牆的游標：上牆往右、右牆往下、下牆往左、左牆往上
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
          placed.push({ ...it, x: topX, y: 0, rot: 0 });
          topX += it.w + gap;
          topDepth = Math.max(topDepth, it.d);
          done = true;
        } else wall = 1;
      } else if (wall === 1) {
        const y0 = Math.max(rightY, topDepth + gap);
        // 側牆旋轉 90 度，寬變成沿牆方向
        if (y0 + it.w <= H) {
          placed.push({ ...it, x: W - it.d, y: y0, rot: 90 });
          rightY = y0 + it.w + gap;
          rightDepth = Math.max(rightDepth, it.d);
          done = true;
        } else wall = 2;
      } else if (wall === 2) {
        const xEnd = Math.min(bottomX, W - rightDepth - gap);
        if (xEnd - it.w >= 0) {
          placed.push({ ...it, x: xEnd - it.w, y: H - it.d, rot: 0 });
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
      placed.push({ ...it, x: Math.max(0, (W - it.w) / 2), y: Math.max(0, (H - it.d) / 2), rot: 0 });
    }
  }
  return { layout: { widthCm: W, depthCm: H, aisleCm, items: placed }, overflow };
}

export interface LayoutIssue {
  kind: "overlap" | "outside" | "narrow";
  ids: string[];
  text: string;
}

export interface FlowLeg {
  from: number;
  to: number;
  distanceCm: number;
  a: { x: number; y: number };
  b: { x: number; y: number };
}

export interface LayoutMetrics {
  floorM2: number;
  itemsM2: number;
  coverage: number;
  issues: LayoutIssue[];
  /** 每站機具中心（沒有機具的站為 null） */
  centers: ({ x: number; y: number } | null)[];
  legs: FlowLeg[];
  totalFlowCm: number;
}

/** 走路速度（公分／秒）：端著餐點或物品約每秒 1 公尺。 */
export const WALK_CM_PER_SEC = 100;

export function analyzeLayout(layout: FloorLayout, config: ProjectConfig): LayoutMetrics {
  const { widthCm: W, depthCm: H, items } = layout;
  const issues: LayoutIssue[] = [];
  let itemsArea = 0;
  for (const it of items) {
    const r = rectOf(it);
    itemsArea += (r.x2 - r.x1) * (r.y2 - r.y1);
    if (r.x1 < -0.5 || r.y1 < -0.5 || r.x2 > W + 0.5 || r.y2 > H + 0.5) issues.push({ kind: "outside", ids: [it.id], text: `「${it.name}」超出場地範圍` });
  }
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = rectOf(items[i]);
      const b = rectOf(items[j]);
      const ox = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
      const oy = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
      if (ox > 0.5 && oy > 0.5) {
        issues.push({ kind: "overlap", ids: [items[i].id, items[j].id], text: `「${items[i].name}」和「${items[j].name}」重疊` });
        continue;
      }
      // 兩台機具面對面（在另一個方向上有重疊），中間距離小於走道寬度就提醒；20 公分以內視為併排靠在一起
      const gapX = Math.max(a.x1, b.x1) - Math.min(a.x2, b.x2);
      const gapY = Math.max(a.y1, b.y1) - Math.min(a.y2, b.y2);
      const gap = oy > 0 ? gapX : ox > 0 ? gapY : Infinity;
      if (gap >= 20 && gap < layout.aisleCm) issues.push({ kind: "narrow", ids: [items[i].id, items[j].id], text: `「${items[i].name}」和「${items[j].name}」之間只有 ${Math.round(gap)} 公分，小於走道 ${layout.aisleCm} 公分` });
    }
  }
  const centers = config.stations.map((s) => {
    const mine = items.filter((it) => it.stationId === s.id);
    if (!mine.length) return null;
    let x = 0;
    let y = 0;
    for (const it of mine) {
      const r = rectOf(it);
      x += (r.x1 + r.x2) / 2;
      y += (r.y1 + r.y2) / 2;
    }
    return { x: x / mine.length, y: y / mine.length };
  });
  const legs: FlowLeg[] = [];
  for (let j = 0; j + 1 < config.stations.length; j++) {
    const a = centers[j];
    const b = centers[j + 1];
    if (a && b) legs.push({ from: j, to: j + 1, distanceCm: Math.hypot(b.x - a.x, b.y - a.y), a, b });
  }
  const floor = W * H;
  return {
    floorM2: floor / 10000,
    itemsM2: itemsArea / 10000,
    coverage: floor > 0 ? itemsArea / floor : 0,
    issues,
    centers,
    legs,
    totalFlowCm: legs.reduce((n, l) => n + l.distanceCm, 0),
  };
}

/** 動線距離換算成「移動至下一站」秒數（直線距離 ÷ 每秒 1 公尺，四捨五入）。 */
export function suggestedMoveSec(metrics: LayoutMetrics, stationIndex: number): number | null {
  const leg = metrics.legs.find((l) => l.from === stationIndex);
  return leg ? Math.round(leg.distanceCm / WALK_CM_PER_SEC) : null;
}

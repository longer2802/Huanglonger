/** 專案、方案與物件的建立與操作（純資料，2D 與 3D 共用）。 */
import { CATALOG, spec, isZone } from "./catalog";
import { axes, corners, edges, nearestEdge, normRot, pointInPoly, polysOverlap, spacePoly, snapTo, clamp, round, type P2 } from "./geom";
import { styleByKey } from "./styles";
import type { Brand, FacadeSettings, Mode, Project, SObj, Scheme, Space, Station } from "./types";

let seq = 0;
export const uid = (p = "o") => `${p}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export const MODE_NAMES: Record<Mode, string> = { interior: "店面（門面＋店內）", arcade: "騎樓攤車", cart: "夜市／行動攤車", booth: "市集／展場攤位" };

/** 兩種使用者：店面經營、攤車（展場）經營 */
export type Track = "shop" | "stall";
export const trackOf = (m: Mode): Track => (m === "interior" ? "shop" : "stall");
export const TRACK_NAMES: Record<Track, string> = { shop: "店面經營", stall: "攤車／展場經營" };
export const KINDS: Record<Mode, string[]> = {
  interior: ["早餐店", "咖啡廳", "飲料店", "小吃店", "餐廳", "零售店", "美容工作室", "辦公室", "自訂空白空間"],
  arcade: ["早餐攤車", "雞蛋糕攤車", "咖啡攤車", "飲料攤車", "日式屋台", "夜市小吃", "自訂"],
  cart: ["早餐攤車", "雞蛋糕攤車", "咖啡攤車", "飲料攤車", "夜市攤車", "行動餐車", "自訂攤車"],
  booth: ["2×2公尺", "3×3公尺", "3×6公尺", "自訂尺寸"],
};

export function makeSpace(w: number, d: number, h = 3, walls = true): Space {
  return { poly: [], w, d, h, wall: 0.12, shape: "rect", slab: 0.18, walls, outside: walls ? 1.6 : 0.8 };
}

export const defaultBrand = (): Brand => ({
  nameZh: "我的品牌",
  nameEn: "MY BRAND",
  slogan: "",
  primary: "#315b49",
  secondary: "#f2c14e",
  accent: "#fbf6ea",
  font: "sans",
});

export const BREAKFAST_STATIONS: Station[] = [
  { id: "st1", name: "點餐", sec: null },
  { id: "st2", name: "備料", sec: null },
  { id: "st3", name: "煎台", sec: null },
  { id: "st4", name: "烤台", sec: null },
  { id: "st5", name: "飲料", sec: null },
  { id: "st6", name: "包裝", sec: null },
  { id: "st7", name: "出餐", sec: null },
];

export function defaultFacade(mode: Mode = "interior"): FacadeSettings {
  return {
    wallMat: "tile-white",
    wallColor: "#ece7dd",
    frameColor: "#2f3432",
    storefront: "shutter",
    arcade: mode === "arcade",
    pillars: true,
    pillarSpacing: 4,
    pillarW: 0.5,
    pillarMat: "tile-white",
    pillarColor: "#d9d3c7",
    floorMat: "tile-retro",
    floorColor: "#cbbfa9",
    ceiling: true,
    ceilColor: "#efebe3",
    upper: mode === "arcade" ? 1 : 0,
    upperColor: "#e6e0d4",
    street: true,
    walkway: 1.2,
    stallRef: false,
  };
}

/** 舊資料沒有外觀設定時補上預設值 */
export const facadeOf = (s: Scheme, mode: Mode = "interior"): FacadeSettings => {
  if (!s.facade) s.facade = defaultFacade(mode);
  return s.facade;
};

export function makeScheme(space: Space, name = "方案A"): Scheme {
  return {
    id: uid("s"),
    name,
    space,
    objects: [],
    decals: [],
    style: clone(styleByKey("forest").s),
    stations: clone(BREAKFAST_STATIONS),
    ops: { staff: 2, speed: 1.0, ordersPerDay: null, openHours: 6, sequence: BREAKFAST_STATIONS.map((s) => s.id), includeMove: false, tripsPerLeg: 1 },
    checks: { aisle: 0.9, doorClear: 0.9, fridgeClear: 0.6, seatGap: 0.6, detour: 2.5 },
    renoBudget: null,
    note: "",
  };
}

export function makeProject(mode: Mode, kind: string, name: string, space: Space): Project {
  const s = makeScheme(space);
  s.facade = defaultFacade(mode);
  const now = new Date().toISOString();
  return { app: "store-designer", version: 2, id: uid("p"), name, mode, kind, brand: defaultBrand(), schemes: [s], active: s.id, views: [], createdAt: now, updatedAt: now };
}

export const activeScheme = (p: Project) => p.schemes.find((s) => s.id === p.active) ?? p.schemes[0];
export const polyOf = (s: Scheme): P2[] => spacePoly(s.space);
export const byId = (s: Scheme, id: string | null | undefined) => (id ? s.objects.find((o) => o.id === id) : undefined);
export const childrenOf = (s: Scheme, id: string) => s.objects.filter((o) => o.parentId === id);

/** 依照模型庫建立物件 */
export function makeObj(type: string, x: number, z: number, extra: Partial<SObj> = {}): SObj {
  const c = spec(type);
  return {
    id: uid(),
    name: c.name,
    cat: c.cat,
    type,
    x,
    z,
    y: c.y ?? 0,
    w: c.w,
    d: c.d,
    h: c.h,
    rot: 0,
    color: c.color,
    color2: c.color2,
    parentId: null,
    stationId: null,
    locked: false,
    hidden: false,
    props: {},
    ...extra,
  };
}

export const mountOf = (o: SObj) => (o.props?.mount as SObj["type"]) ?? spec(o.type).mount;
export const isPlatform = (o: SObj) => !!(o.props?.platform ?? spec(o.type).platform);
export const topOf = (o: SObj) => o.y + o.h;

/** 子物件（放在工作檯上的設備）的全部後代 */
export function descendants(s: Scheme, id: string, acc: SObj[] = []): SObj[] {
  for (const c of childrenOf(s, id)) {
    acc.push(c);
    descendants(s, c.id, acc);
  }
  return acc;
}

/** 找出點 (x,z) 底下可以當平台的物件（排除自己與自己的後代） */
export function platformUnder(s: Scheme, o: SObj): SObj | undefined {
  const skip = new Set([o.id, ...descendants(s, o.id).map((d) => d.id)]);
  let best: SObj | undefined;
  for (const p of s.objects) {
    if (skip.has(p.id) || !isPlatform(p) || p.hidden) continue;
    const poly = corners(p);
    if (pointInPoly(o.x, o.z, poly) && (!best || topOf(p) > topOf(best))) best = p;
  }
  return best;
}

/**
 * 放置規則：放下或移動後呼叫。
 * - 桌上型設備落在工作檯上就成為它的子物件，高度貼在檯面。
 * - 掛牆設備吸附最近的牆，招牌、遮雨棚吸附外牆。
 * - 門窗開口嵌在牆裡。
 */
export function settle(s: Scheme, o: SObj, opts: { wallSnap?: boolean } = {}) {
  const m = mountOf(o);
  const poly = polyOf(s);
  if (m === "top" || (m === "floor" && !isPlatform(o) && o.props?.canTop)) {
    const p = platformUnder(s, o);
    if (p) {
      o.parentId = p.id;
      o.y = round(topOf(p), 3);
    } else {
      o.parentId = null;
      o.y = 0;
    }
  } else if (m === "floor") {
    o.parentId = null;
    if (!o.props?.lift) o.y = o.type === "banner" || o.type === "stringlights" ? o.y : 0;
  } else if (m === "ceiling") {
    o.parentId = null;
    o.y = round(Math.max(0, s.space.h - o.h), 3);
  } else if ((m === "wall" || m === "facade" || m === "opening") && s.space.walls && opts.wallSnap !== false) {
    const es = edges(poly);
    const ne = nearestEdge(o.x, o.z, es, m === "facade");
    const best = ne ?? nearestEdge(o.x, o.z, es);
    if (best) {
      const e = best.e;
      const half = o.w / 2;
      const t = e.len > o.w ? clamp(best.t, half, e.len - half) : e.len / 2;
      const px = e.a[0] + e.dir[0] * t;
      const pz = e.a[1] + e.dir[1] * t;
      const wall = s.space.wall;
      let off: number;
      if (m === "wall") {
        o.rot = e.rotIn;
        off = o.d / 2 + 0.005;
      } else if (m === "facade") {
        o.rot = e.rotOut;
        off = -(wall + o.d / 2 + 0.005);
      } else {
        o.rot = e.rotIn;
        off = -wall / 2;
      }
      o.x = round(px + e.inN[0] * off, 3);
      o.z = round(pz + e.inN[1] * off, 3);
      o.props = { ...(o.props ?? {}), wall: e.i };
      if (m === "opening") o.d = Math.max(o.d, wall + 0.02);
    }
    o.parentId = null;
  }
}

/** 移動物件（子物件一起動） */
export function moveObj(s: Scheme, o: SObj, x: number, z: number) {
  const dx = x - o.x;
  const dz = z - o.z;
  o.x = round(x, 3);
  o.z = round(z, 3);
  for (const c of descendants(s, o.id)) {
    c.x = round(c.x + dx, 3);
    c.z = round(c.z + dz, 3);
  }
}

/** 旋轉物件（子物件繞著父物件中心一起轉） */
export function rotateObj(s: Scheme, o: SObj, rot: number) {
  const delta = normRot(rot) - o.rot;
  o.rot = normRot(rot);
  if (!delta) return;
  const r = (delta * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  for (const c of descendants(s, o.id)) {
    const lx = c.x - o.x;
    const lz = c.z - o.z;
    c.x = round(o.x + lx * cos - lz * sin, 3);
    c.z = round(o.z + lx * sin + lz * cos, 3);
    c.rot = normRot(c.rot + delta);
  }
}

/** 調整高度後，上面的設備跟著升降 */
export function restack(s: Scheme, o: SObj) {
  for (const c of childrenOf(s, o.id)) {
    c.y = round(topOf(o), 3);
    restack(s, c);
  }
}

export function removeObj(s: Scheme, id: string) {
  const ids = new Set([id, ...descendants(s, id).map((d) => d.id)]);
  s.objects = s.objects.filter((o) => !ids.has(o.id));
  s.decals = s.decals.filter((d) => !ids.has(d.targetId));
  return ids;
}

export function duplicateObj(s: Scheme, o: SObj): SObj {
  const map = new Map<string, string>();
  const list = [o, ...descendants(s, o.id)];
  const { ax } = axes(o.rot);
  const off = o.w + 0.1;
  const out: SObj[] = [];
  for (const src of list) {
    const c = clone(src);
    c.id = uid();
    map.set(src.id, c.id);
    c.x = round(src.x + ax[0] * off, 3);
    c.z = round(src.z + ax[1] * off, 3);
    if (src !== o && src.parentId) c.parentId = map.get(src.parentId) ?? null;
    c.locked = false;
    out.push(c);
  }
  s.objects.push(...out);
  for (const d of s.decals.filter((d) => map.has(d.targetId))) s.decals.push({ ...clone(d), id: uid("d"), targetId: map.get(d.targetId)! });
  return out[0];
}

/** 吸附：格線、牆邊、其他物件邊緣（自動對齊） */
export function snapPosition(s: Scheme, o: SObj, x: number, z: number, opts: { grid: number; wall: boolean; align: boolean }) {
  let nx = snapTo(x, opts.grid);
  let nz = snapTo(z, opts.grid);
  const guides: { axis: "x" | "z"; v: number }[] = [];
  const probe = { ...o, x: nx, z: nz };
  const th = 0.08;
  if (opts.wall && s.space.walls) {
    const cs = corners(probe);
    const xs = cs.map((c) => c[0]);
    const zs = cs.map((c) => c[1]);
    const poly = polyOf(s);
    const wx = poly.map((p) => p[0]);
    const wz = poly.map((p) => p[1]);
    for (const v of wx) {
      if (Math.abs(Math.min(...xs) - v) < th) { nx += v - Math.min(...xs); guides.push({ axis: "x", v }); break; }
      if (Math.abs(Math.max(...xs) - v) < th) { nx += v - Math.max(...xs); guides.push({ axis: "x", v }); break; }
    }
    for (const v of wz) {
      if (Math.abs(Math.min(...zs) - v) < th) { nz += v - Math.min(...zs); guides.push({ axis: "z", v }); break; }
      if (Math.abs(Math.max(...zs) - v) < th) { nz += v - Math.max(...zs); guides.push({ axis: "z", v }); break; }
    }
  }
  if (opts.align && !guides.length) {
    const skip = new Set([o.id, ...descendants(s, o.id).map((d) => d.id)]);
    const me = corners({ ...o, x: nx, z: nz });
    const mx = [Math.min(...me.map((c) => c[0])), nx, Math.max(...me.map((c) => c[0]))];
    const mz = [Math.min(...me.map((c) => c[1])), nz, Math.max(...me.map((c) => c[1]))];
    let gx: number | null = null;
    let gz: number | null = null;
    for (const p of s.objects) {
      if (skip.has(p.id) || p.parentId || isZone(p.type) || p.hidden) continue;
      const pc = corners(p);
      const px = [Math.min(...pc.map((c) => c[0])), p.x, Math.max(...pc.map((c) => c[0]))];
      const pz = [Math.min(...pc.map((c) => c[1])), p.z, Math.max(...pc.map((c) => c[1]))];
      if (gx === null) for (const a of mx) for (const b of px) if (gx === null && Math.abs(a - b) < 0.04) { nx += b - a; gx = b; }
      if (gz === null) for (const a of mz) for (const b of pz) if (gz === null && Math.abs(a - b) < 0.04) { nz += b - a; gz = b; }
    }
    if (gx !== null) guides.push({ axis: "x", v: gx });
    if (gz !== null) guides.push({ axis: "z", v: gz });
  }
  return { x: round(nx, 3), z: round(nz, 3), guides };
}

/** 兩物件在高度上是否重疊（用來判斷桌下的椅子之類） */
export const heightOverlap = (a: SObj, b: SObj) => a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;

export function overlaps(a: SObj, b: SObj) {
  return heightOverlap(a, b) && polysOverlap(corners(a), corners(b));
}

/** 攤車、市集的工作站預設 */
export const CART_STATIONS: Station[] = [
  { id: "st1", name: "點餐收款", sec: null },
  { id: "st2", name: "製作", sec: null },
  { id: "st3", name: "包裝出餐", sec: null },
];

export function seatCount(s: Scheme) {
  return s.objects.filter((o) => !o.hidden).reduce((n, o) => n + (spec(o.type).seats ?? 0), 0);
}

export const catalogTypes = CATALOG.map((c) => c.type);

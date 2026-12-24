/**
 * 營運動線：在 10 公分格子上用 A* 找可以走的路（繞過牆、隔間與大型設備），
 * 再依使用者設定的工作站順序、作業秒數、人數與速度，算出移動距離、出餐時間與產能。
 * 所有數字都來自設定與計算；資料不足時回傳 null（畫面顯示「待設定」）。
 */
import { spec, isZone } from "./catalog";
import { axes, bbox, corners, pointInPoly, segIntersect, type P2 } from "./geom";
import { mountOf, polyOf } from "./model";
import type { SObj, Scheme } from "./types";

export const CELL = 0.1;
const BODY = 0.2;

export interface Grid {
  nx: number;
  nz: number;
  ox: number;
  oz: number;
  block: Uint8Array;
}

/** 會擋路的物件：放地上、看得到、不是區域標示、椅子之外 */
export function blocks(o: SObj) {
  if (o.hidden || o.parentId || isZone(o.type)) return false;
  const m = mountOf(o);
  if (m !== "floor") return false;
  if (["chair", "stool", "banner", "stringlights", "tent", "plant"].includes(o.type)) return o.type === "plant";
  return o.h > 0.3;
}

export function buildGrid(s: Scheme): Grid {
  const poly = polyOf(s);
  const b = bbox(poly);
  const pad = s.space.walls ? 0 : 1.2;
  const ox = b.minX - pad;
  const oz = b.minZ - pad;
  const nx = Math.ceil((b.maxX - b.minX + pad * 2) / CELL);
  const nz = Math.ceil((b.maxZ - b.minZ + pad * 2) / CELL);
  const block = new Uint8Array(nx * nz);
  const obs = s.objects.filter(blocks).map((o) => corners(o, BODY));
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = ox + (i + 0.5) * CELL;
      const z = oz + (j + 0.5) * CELL;
      let bad = false;
      if (s.space.walls) {
        // 離牆至少半個身體
        bad = !pointInPoly(x, z, poly) || !pointInPoly(x - BODY, z, poly) || !pointInPoly(x + BODY, z, poly) || !pointInPoly(x, z - BODY, poly) || !pointInPoly(x, z + BODY, poly);
      }
      if (!bad) for (const p of obs) if (pointInPoly(x, z, p)) { bad = true; break; }
      block[j * nx + i] = bad ? 1 : 0;
    }
  }
  return { nx, nz, ox, oz, block };
}

const key = (g: Grid, i: number, j: number) => j * g.nx + i;

function nearestFree(g: Grid, x: number, z: number): [number, number] | null {
  const ci = Math.floor((x - g.ox) / CELL);
  const cj = Math.floor((z - g.oz) / CELL);
  for (let r = 0; r < 30; r++) {
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (let dj = -r; dj <= r; dj++)
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = ci + di;
        const j = cj + dj;
        if (i < 0 || j < 0 || i >= g.nx || j >= g.nz || g.block[key(g, i, j)]) continue;
        const d = di * di + dj * dj;
        if (d < bd) { bd = d; best = [i, j]; }
      }
    if (best) return best;
  }
  return null;
}

/** A* 找路，回傳路徑點（公尺）與長度；走不到時回傳 null */
export function findPath(g: Grid, from: P2, to: P2): { pts: P2[]; len: number } | null {
  const a = nearestFree(g, from[0], from[1]);
  const b = nearestFree(g, to[0], to[1]);
  if (!a || !b) return null;
  const N = g.nx * g.nz;
  const gs = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const start = key(g, a[0], a[1]);
  const goal = key(g, b[0], b[1]);
  gs[start] = 0;
  // 二元堆積
  const heap: [number, number][] = [[0, start]];
  const push = (f: number, k: number) => {
    heap.push([f, k]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const h = (k: number) => {
    const i = k % g.nx;
    const j = (k / g.nx) | 0;
    const dx = Math.abs(i - b[0]);
    const dz = Math.abs(j - b[1]);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  push(h(start), start);
  while (heap.length) {
    const [, k] = pop();
    if (k === goal) break;
    if (closed[k]) continue;
    closed[k] = 1;
    const i = k % g.nx;
    const j = (k / g.nx) | 0;
    for (const [di, dj, c] of dirs) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= g.nx || nj >= g.nz) continue;
      const nk = key(g, ni, nj);
      if (g.block[nk]) continue;
      // 斜走不能切牆角
      if (di && dj && (g.block[key(g, i + di, j)] || g.block[key(g, i, j + dj)])) continue;
      const ng = gs[k] + c;
      if (ng < gs[nk]) {
        gs[nk] = ng;
        came[nk] = k;
        push(ng + h(nk), nk);
      }
    }
  }
  if (gs[goal] === Infinity) return null;
  const cells: number[] = [];
  for (let k = goal; k !== -1; k = came[k]) cells.push(k);
  cells.reverse();
  const raw: P2[] = cells.map((k) => [g.ox + ((k % g.nx) + 0.5) * CELL, g.oz + (((k / g.nx) | 0) + 0.5) * CELL]);
  const pts = simplify(g, raw);
  pts[0] = [from[0], from[1]];
  pts[pts.length - 1] = [to[0], to[1]];
  return { pts: [[from[0], from[1]], ...pts.slice(1, -1), [to[0], to[1]]], len: gs[goal] * CELL + dist(raw[0], from) + dist(raw[raw.length - 1], to) };
}

const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function lineFree(g: Grid, a: P2, b: P2) {
  const n = Math.ceil(dist(a, b) / (CELL / 2));
  for (let s = 0; s <= n; s++) {
    const x = a[0] + ((b[0] - a[0]) * s) / n;
    const z = a[1] + ((b[1] - a[1]) * s) / n;
    const i = Math.floor((x - g.ox) / CELL);
    const j = Math.floor((z - g.oz) / CELL);
    if (i < 0 || j < 0 || i >= g.nx || j >= g.nz || g.block[key(g, i, j)]) return false;
  }
  return true;
}

/** 把格子路徑拉直（只在不穿過障礙時） */
function simplify(g: Grid, pts: P2[]) {
  if (pts.length < 3) return pts;
  const out: P2[] = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !lineFree(g, pts[i], pts[j])) j--;
    out.push(pts[j]);
    i = j;
  }
  return out;
}

/** 工作點：站在物件正面前方 */
export function workPoint(o: SObj, s: Scheme, gap = 0.35): P2 {
  const root = o.parentId ? s.objects.find((p) => p.id === o.parentId) ?? o : o;
  const { ax, az } = axes(root.rot);
  const k = opBack(root) ? -1 : 1;
  // 放在工作檯上的設備：站在那台設備前面（沿著工作檯的位置）
  const along = root === o ? 0 : (o.x - root.x) * ax[0] + (o.z - root.z) * ax[1];
  return [root.x + ax[0] * along + k * az[0] * (root.d / 2 + gap), root.z + ax[1] * along + k * az[1] * (root.d / 2 + gap)];
}

export const opBack = (o: SObj) => !!(o.props?.opBack ?? spec(o.type).opBack);

/** 顧客站的位置：收銀台／出餐台背面（顧客那側） */
export function customerPoint(o: SObj, s: Scheme, gap = 0.45): P2 {
  const root = o.parentId ? s.objects.find((p) => p.id === o.parentId) ?? o : o;
  const { ax, az } = axes(root.rot);
  const k = opBack(root) ? 1 : -1;
  // 放在工作檯上的設備：站在那台設備前面（沿著工作檯的位置）
  const along = root === o ? 0 : (o.x - root.x) * ax[0] + (o.z - root.z) * ax[1];
  return [root.x + ax[0] * along + k * az[0] * (root.d / 2 + gap), root.z + ax[1] * along + k * az[1] * (root.d / 2 + gap)];
}

export function entrance(s: Scheme): P2 | null {
  const door = s.objects.find((o) => ["door", "glassdoor"].includes(o.type) && !o.hidden);
  if (door) {
    const { az } = axes(door.rot);
    return [door.x + az[0] * 0.6, door.z + az[1] * 0.6];
  }
  const p = polyOf(s);
  const b = bbox(p);
  return s.space.walls ? null : [(b.minX + b.maxX) / 2, b.maxZ + 0.8];
}

export interface Leg {
  from: string;
  to: string;
  pts: P2[];
  len: number | null;
  straight: number;
}

export interface FlowResult {
  ready: boolean;
  missing: string[];
  staffLegs: Leg[];
  customerOrder: Leg | null;
  customerPickup: Leg | null;
  deliveryPickup: Leg | null;
  supply: Leg | null;
  perOrderM: number | null;
  perDayM: number | null;
  perDayMin: number | null;
  moveSecPerOrder: number | null;
  leadSec: number | null;
  capacityPerHour: number | null;
  bottleneck: string | null;
  utilization: { station: string; pct: number | null }[];
  spaceUse: number;
  crossings: P2[];
  unreachable: string[];
  hot: { x: number; z: number; n: number }[];
}

export function stationObj(s: Scheme, stationId: string) {
  return s.objects.filter((o) => o.stationId === stationId && !o.hidden);
}

/** 主要計算 */
export function analyzeFlow(s: Scheme): FlowResult {
  const g = buildGrid(s);
  const missing: string[] = [];
  const seq = s.ops.sequence.map((id) => s.stations.find((st) => st.id === id)).filter(Boolean) as typeof s.stations;
  const pts: { st: (typeof seq)[number]; p: P2 | null; o?: SObj }[] = seq.map((st) => {
    const o = stationObj(s, st.id)[0];
    return { st, o, p: o ? workPoint(o, s) : null };
  });
  for (const x of pts) if (!x.p) missing.push(`「${x.st.name}」還沒綁定設備`);
  const legs: Leg[] = [];
  const unreachable: string[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (!a.p || !b.p) continue;
    const r = findPath(g, a.p, b.p);
    const straight = dist(a.p, b.p);
    if (!r) unreachable.push(`${a.st.name} → ${b.st.name}`);
    legs.push({ from: a.st.name, to: b.st.name, pts: r?.pts ?? [a.p, b.p], len: r ? r.len : null, straight });
  }
  const ent = entrance(s);
  const first = pts[0]?.o;
  const last = pts[pts.length - 1]?.o;
  const custLeg = (label: string, o?: SObj): Leg | null => {
    if (!ent || !o) return null;
    const cp = customerPoint(o, s);
    const r = findPath(g, ent, cp);
    if (!r && !unreachable.includes(`入口 → ${label}`)) unreachable.push(`入口 → ${label}`);
    return { from: "入口", to: label, pts: r?.pts ?? [ent, cp], len: r ? r.len : null, straight: dist(ent, cp) };
  };
  const customerOrder = custLeg("點餐", first);
  const customerPickup = custLeg("取餐", last);
  const pickupRack = s.objects.find((o) => o.type === "pickup" && !o.hidden);
  const deliveryPickup = custLeg("外送取餐", pickupRack ?? last);
  const fridge = s.objects.find((o) => ["fridge", "chest", "underfridge"].includes(o.type) && !o.hidden);
  let supply: Leg | null = null;
  if (ent && fridge) {
    const fp = workPoint(fridge, s);
    const r = findPath(g, ent, fp);
    supply = { from: "入口", to: "冰箱補貨", pts: r?.pts ?? [ent, fp], len: r ? r.len : null, straight: dist(ent, fp) };
    if (!r) unreachable.push("入口 → 冰箱（補貨）");
  }

  // 交叉：員工動線 vs 顧客動線
  const crossings: P2[] = [];
  const cust = [customerOrder, customerPickup].filter(Boolean) as Leg[];
  for (const l of legs)
    for (const c of cust)
      for (let i = 0; i < l.pts.length - 1; i++)
        for (let j = 0; j < c.pts.length - 1; j++) {
          const p = segIntersect(l.pts[i], l.pts[i + 1], c.pts[j], c.pts[j + 1]);
          if (p) crossings.push(p);
        }

  // 壅塞：多條員工路線經過、而且旁邊很窄的格子
  const counts = new Map<number, number>();
  for (const l of legs) {
    const seen = new Set<number>();
    for (let i = 0; i < l.pts.length - 1; i++) {
      const n = Math.ceil(dist(l.pts[i], l.pts[i + 1]) / CELL);
      for (let k = 0; k <= n; k++) {
        const x = l.pts[i][0] + ((l.pts[i + 1][0] - l.pts[i][0]) * k) / n;
        const z = l.pts[i][1] + ((l.pts[i + 1][1] - l.pts[i][1]) * k) / n;
        const ci = Math.floor((x - g.ox) / (CELL * 3));
        const cj = Math.floor((z - g.oz) / (CELL * 3));
        seen.add(cj * 10000 + ci);
      }
    }
    for (const k of seen) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const hot = [...counts.entries()].filter(([, n]) => n >= 3).map(([k, n]) => ({ x: g.ox + ((k % 10000) + 0.5) * CELL * 3, z: g.oz + (Math.floor(k / 10000) + 0.5) * CELL * 3, n }));

  const allLegsKnown = legs.length > 0 && legs.every((l) => l.len !== null) && missing.length === 0;
  // 每筆訂單移動距離 = 各站之間的可行走路徑長 × 每段要走的次數
  const perOrder = allLegsKnown ? legs.reduce((a, l) => a + (l.len ?? 0), 0) * s.ops.tripsPerLeg : null;
  const speed = s.ops.speed > 0 ? s.ops.speed : null;
  const moveSec = perOrder !== null && speed ? perOrder / speed : null;
  const orders = s.ops.ordersPerDay;
  const perDayM = perOrder !== null && orders ? perOrder * orders : null;
  const perDayMin = moveSec !== null && orders ? (moveSec * orders) / 60 : null;

  // 產能
  const secs = seq.map((st) => st.sec);
  const secsKnown = seq.length > 0 && secs.every((v) => typeof v === "number" && v > 0);
  if (!secsKnown) missing.push("各工作站作業秒數未填完整");
  if (s.ops.includeMove && moveSec === null) missing.push("移動時間無法計算（工作站未綁定或走不到）");
  let capacityPerHour: number | null = null;
  let leadSec: number | null = null;
  let bottleneck: string | null = null;
  const utilization: { station: string; pct: number | null }[] = [];
  if (secsKnown && s.ops.staff > 0 && (!s.ops.includeMove || moveSec !== null)) {
    const work = (secs as number[]).reduce((a, b) => a + b, 0);
    const move = s.ops.includeMove ? moveSec ?? 0 : 0;
    leadSec = work + move;
    let minCap = Infinity;
    seq.forEach((st, i) => {
      const machines = Math.max(1, stationObj(s, st.id).length);
      const cap = (3600 * machines) / (secs[i] as number);
      if (cap < minCap) { minCap = cap; bottleneck = st.name; }
    });
    const staffCap = (3600 * s.ops.staff) / (work + move);
    if (staffCap < minCap) { minCap = staffCap; bottleneck = `人力（${s.ops.staff} 人）`; }
    capacityPerHour = Math.floor(minCap);
    const perHour = orders && s.ops.openHours > 0 ? orders / s.ops.openHours : null;
    seq.forEach((st, i) => {
      const machines = Math.max(1, stationObj(s, st.id).length);
      utilization.push({ station: st.name, pct: perHour ? Math.round(((perHour * (secs[i] as number)) / (3600 * machines)) * 100) : null });
    });
  } else seq.forEach((st) => utilization.push({ station: st.name, pct: null }));

  // 空間使用率：設備佔地 ÷ 室內面積
  const poly = polyOf(s);
  let area = 0;
  for (let i = 0; i < poly.length; i++) area += poly[i][0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * poly[i][1];
  area = Math.abs(area) / 2;
  const used = s.objects.filter((o) => !o.parentId && !o.hidden && !isZone(o.type) && mountOf(o) === "floor").reduce((a, o) => a + o.w * o.d, 0);

  return {
    ready: missing.length === 0,
    missing,
    staffLegs: legs,
    customerOrder,
    customerPickup,
    deliveryPickup,
    supply,
    perOrderM: perOrder,
    perDayM,
    perDayMin,
    moveSecPerOrder: moveSec,
    leadSec,
    capacityPerHour,
    bottleneck,
    utilization,
    spaceUse: area ? Math.round((used / area) * 100) : 0,
    crossings,
    unreachable,
    hot,
  };
}

/**
 * 播放模式用的簡化離散事件模擬：訂單依每小時單量平均到達，
 * 依工作站順序處理；每站一次一張單（設備台數可同時處理），員工走到該站才開工。
 * 回傳每位員工的時間軸，畫面依時間內插位置。
 */
export interface Track { who: string; kind: "staff" | "customer"; keys: { t: number; x: number; z: number; busy?: string }[] }

export function playbackPlan(s: Scheme, flow: FlowResult, minutes = 10): { tracks: Track[]; done: number; avgLead: number | null } | null {
  if (!flow.ready || flow.leadSec === null || !s.ops.ordersPerDay || !s.ops.openHours) return null;
  const seq = s.ops.sequence.map((id) => s.stations.find((st) => st.id === id)!).filter(Boolean);
  const points = seq.map((st) => workPoint(stationObj(s, st.id)[0], s));
  const legLen = flow.staffLegs.map((l) => l.len ?? 0);
  const legPts = flow.staffLegs.map((l) => l.pts);
  const speed = s.ops.speed;
  const interval = (3600 * s.ops.openHours) / s.ops.ordersPerDay;
  const horizon = minutes * 60;
  const staff = Array.from({ length: Math.max(1, s.ops.staff) }, (_, i) => ({ id: i, free: 0, at: points[0], keys: [{ t: 0, x: points[0][0], z: points[0][1] }] as Track["keys"] }));
  const machinesFree = seq.map((st) => Array(Math.max(1, stationObj(s, st.id).length)).fill(0) as number[]);
  const leads: number[] = [];
  const customers: Track[] = [];
  const ent = entrance(s);
  let n = 0;
  for (let t0 = 0; t0 < horizon; t0 += interval, n++) {
    // 每張單由最早有空的員工從頭做到尾（FIFO）
    const p = staff.reduce((a, b) => (b.free < a.free ? b : a));
    let t = Math.max(t0, p.free);
    // 走到第一站
    const d0 = Math.hypot(p.at[0] - points[0][0], p.at[1] - points[0][1]);
    if (s.ops.includeMove && d0 > 0.05) { t += d0 / speed; p.keys.push({ t, x: points[0][0], z: points[0][1] }); }
    for (let i = 0; i < seq.length; i++) {
      const mf = machinesFree[i];
      const mi = mf.indexOf(Math.min(...mf));
      t = Math.max(t, mf[mi]);
      p.keys.push({ t, x: points[i][0], z: points[i][1], busy: seq[i].name });
      t += seq[i].sec as number;
      mf[mi] = t;
      p.keys.push({ t, x: points[i][0], z: points[i][1] });
      if (i < seq.length - 1) {
        if (s.ops.includeMove) {
          // 沿路徑走
          const pts = legPts[i];
          let acc = 0;
          for (let k = 1; k < pts.length; k++) {
            acc += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
            p.keys.push({ t: t + acc / speed, x: pts[k][0], z: pts[k][1] });
          }
          t += legLen[i] / speed;
        } else {
          p.keys.push({ t: t + 0.01, x: points[i + 1][0], z: points[i + 1][1] });
        }
      }
    }
    p.free = t;
    p.at = points[points.length - 1];
    if (t <= horizon) leads.push(t - t0);
    if (ent && flow.customerOrder && flow.customerPickup) {
      const co = flow.customerOrder.pts;
      const keys: Track["keys"] = [{ t: t0 - 4, x: ent[0], z: ent[1] }];
      keys.push({ t: t0, x: co[co.length - 1][0], z: co[co.length - 1][1] });
      const cp = flow.customerPickup.pts;
      keys.push({ t: t0 + 3, x: cp[cp.length - 1][0], z: cp[cp.length - 1][1] });
      keys.push({ t, x: cp[cp.length - 1][0], z: cp[cp.length - 1][1] });
      keys.push({ t: t + 4, x: ent[0], z: ent[1] });
      customers.push({ who: `顧客${n + 1}`, kind: "customer", keys });
    }
  }
  const tracks: Track[] = staff.map((p) => ({ who: `員工${p.id + 1}`, kind: "staff", keys: p.keys.sort((a, b) => a.t - b.t) }));
  return { tracks: [...tracks, ...customers], done: leads.length, avgLead: leads.length ? leads.reduce((a, b) => a + b, 0) / leads.length : null };
}

export function sampleTrack(tr: Track, t: number) {
  const k = tr.keys;
  if (!k.length || t < k[0].t) return null;
  if (t >= k[k.length - 1].t) return tr.kind === "customer" ? null : { x: k[k.length - 1].x, z: k[k.length - 1].z, busy: undefined as string | undefined };
  for (let i = 0; i < k.length - 1; i++) {
    if (t >= k[i].t && t <= k[i + 1].t) {
      const f = k[i + 1].t === k[i].t ? 1 : (t - k[i].t) / (k[i + 1].t - k[i].t);
      return { x: k[i].x + (k[i + 1].x - k[i].x) * f, z: k[i].z + (k[i + 1].z - k[i].z) * f, busy: k[i].busy };
    }
  }
  return null;
}

export const fmtSec = (s: number | null) => (s === null ? "待設定" : s >= 60 ? `${Math.floor(s / 60)} 分 ${Math.round(s % 60)} 秒` : `${Math.round(s)} 秒`);
export const isSolid = (o: SObj) => !!spec(o.type).solid;

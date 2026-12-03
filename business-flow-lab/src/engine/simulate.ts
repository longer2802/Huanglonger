/**
 * 離散事件模擬引擎（第 2 版：人員在工作區裡實際走動）。
 *
 * - 事件佇列＋虛擬時鐘；一次跑完全天，畫面只讀紀錄，播放速度不影響結果。
 * - 相同設定＋相同種子 → 完全相同的結果；進單、通路、作業秒數各用獨立亂數串流。
 *
 * 流程規則：
 * - 訂單依通路（內用／外帶／外送）走它會經過的工作站，依序處理。
 * - 一站同時處理量＝工作區裡屬於這站的機具台數；開工要有一台空機具＋一位可用人員。
 * - 人員要先走到機具旁才能開工（支援別站、上一張送完回來都要走）。
 * - 這站做完，由同一位人員端到下一站的機具旁放下，下一站接手；走路時間算進流程。
 * - 最後一站做完：外帶、外送在櫃檯交付；內用由這位人員送到桌位（桌位隨機）。
 * - 人員沒事時走回自己的崗位。走路路線會繞過機具，畫面與碰撞偵測都用同一條路線。
 */
import { clockToSec } from "../lib/time";
import { detectCollisions } from "./collisions";
import { isTable, rectOf, stationItems, type LayoutItem } from "./layout";
import { PathFinder, buildGrid, isFree, markOccupied, nearestFree, workSpot, type FloorGrid } from "./path";
import { stream, triangular } from "./rng";
import { CHANNELS, type Channel, type MenuCategory, type OrderItem, type OrderRecord, type OrderSource, type ProjectConfig, type Pt, type SimResult, type StaffMove, type StaffWork, type StepRecord } from "./types";

type Ev =
  | { kind: "arrival"; t: number; seq: number }
  | { kind: "done"; t: number; seq: number; order: number; station: number; batch: number[] }
  | { kind: "reach"; t: number; seq: number; order: number; station: number }
  | { kind: "free"; t: number; seq: number; staff: string; returning: boolean }
  | { kind: "close"; t: number; seq: number };

class EventQueue {
  private heap: Ev[] = [];
  private less(a: Ev, b: Ev) {
    if (a.t !== b.t) return a.t < b.t;
    const ac = a.kind === "close" ? 1 : 0;
    const bc = b.kind === "close" ? 1 : 0;
    if (ac !== bc) return ac < bc;
    return a.seq < b.seq;
  }
  push(ev: Ev) {
    const h = this.heap;
    h.push(ev);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(h[i], h[p])) break;
      [h[i], h[p]] = [h[p], h[i]];
      i = p;
    }
  }
  pop(): Ev | undefined {
    const h = this.heap;
    if (!h.length) return undefined;
    const top = h[0];
    const last = h.pop()!;
    if (h.length) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < h.length && this.less(h[l], h[m])) m = l;
        if (r < h.length && this.less(h[r], h[m])) m = r;
        if (m === i) break;
        [h[i], h[m]] = [h[m], h[i]];
        i = m;
      }
    }
    return top;
  }
}

export function businessSeconds(config: ProjectConfig) {
  return clockToSec(config.closeTime) - clockToSec(config.openTime);
}

/** 一張進單：時間、通路、來源 */
export interface Arrival {
  t: number;
  channel: Channel;
  source: OrderSource;
  eventId?: string;
  /** 取餐時間（線上進單、前一天預訂） */
  pickup?: number;
}

/**
 * 依客流設定產生全天的進單（由早到晚）。只由種子與客流設定決定，調整人員或工作站不會改變。
 * - 一般進單：各時段單量，平均或隨機分布，通路依比例抽
 *   - 現場進單（內用、現場外帶）：進來馬上排單做
 *   - 線上進單（外送、部分外帶自取）：時段時間是取餐時間，取餐前「線上提前分鐘」送進廚房
 * - 前一天預訂：在取餐時段開始前「提前製作分鐘」送進廚房，外帶取餐、不經過接單站
 * - 特殊狀況：現場爆單（內用／外帶依比例）、網路訂單湧入（外送或外帶），在指定幾分鐘內進來
 */
export function generateArrivals(config: ProjectConfig): Arrival[] {
  const open = clockToSec(config.openTime);
  const T = businessSeconds(config);
  const rng = stream(config.seed, "arrivals");
  const base: number[] = [];
  const out: Arrival[] = [];
  const lead = Math.max(0, config.preorderLeadMin ?? 20) * 60;
  for (const slot of config.demand) {
    const s = clockToSec(slot.start) - open;
    const e = clockToSec(slot.end) - open;
    if (!(e > s)) continue;
    const n = Math.max(0, Math.floor(slot.orders));
    for (let k = 0; k < n; k++) base.push(config.arrivalMode === "random" ? s + rng() * (e - s) : s + ((k + 0.5) * (e - s)) / n);
    const np = Math.max(0, Math.floor(slot.preorders ?? 0));
    for (let k = 0; k < np; k++) {
      const pickup = s + ((k + 0.5) * (e - s)) / np;
      out.push({ t: Math.max(0, pickup - lead), channel: "takeout", source: "pre", pickup });
    }
  }
  // 舊版瞬間爆單（沒轉換過的資料）
  if (config.arrivalMode === "burst" && config.burst.count > 0) {
    const bt = clockToSec(config.burst.time) - open;
    for (let k = 0; k < Math.floor(config.burst.count); k++) base.push(bt);
  }
  // 一般進單的通路：依時間排序後的順序抽，跟以前一樣
  const onlineLead = Math.max(0, config.onlineLeadMin ?? 0) * 60;
  const onlinePct = Math.min(100, Math.max(0, config.onlineTakeoutPct ?? 0));
  base
    .filter((t) => t >= 0 && t < T)
    .sort((a, b) => a - b)
    .forEach((t, k) => {
      const channel = orderChannel(config, k);
      const net = channel === "delivery" || (channel === "takeout" && onlinePct > 0 && stream(config.seed, "online", k)() * 100 < onlinePct);
      if (net) out.push({ t: Math.max(0, t - onlineLead), channel, source: "net", pickup: t });
      else out.push({ t, channel, source: "base" });
    });
  for (const ev of config.events ?? []) {
    const t0 = clockToSec(ev.time) - open;
    const n = Math.max(0, Math.floor(ev.count));
    const spread = Math.max(0, ev.spreadMin) * 60;
    const r = stream(config.seed, "event", ev.id);
    for (let k = 0; k < n; k++) {
      const t = t0 + (spread ? ((k + 0.5) * spread) / n : 0);
      let channel: Channel;
      if (ev.kind === "online") channel = ev.channel ?? "delivery";
      else {
        // 現場爆單：內用與外帶依比例
        const di = Math.max(0, config.channelMix.dineIn || 0);
        const ta = Math.max(0, config.channelMix.takeout || 0);
        channel = r() * (di + ta || 1) < di ? "dineIn" : "takeout";
      }
      out.push({ t, channel, source: ev.kind, eventId: ev.id });
    }
  }
  return out
    .filter((a) => a.t >= 0 && a.t < T)
    .map((a) => ({ ...a, t: Math.round(a.t * 1000) / 1000, ...(a.pickup !== undefined ? { pickup: Math.round(a.pickup * 1000) / 1000 } : {}) }))
    .sort((a, b) => a.t - b.t);
}

/** 第 k 張訂單的通路（依比例抽，只由種子決定）。 */
export function orderChannel(config: ProjectConfig, index: number): Channel {
  const total = CHANNELS.reduce((n, c) => n + Math.max(0, config.channelMix[c] || 0), 0);
  if (total <= 0) return "takeout";
  let u = stream(config.seed, "channel", index)() * total;
  for (const c of CHANNELS) {
    u -= Math.max(0, config.channelMix[c] || 0);
    if (u < 0) return c;
  }
  return "takeout";
}

/** 有沒有啟用「品項大類」。 */
export function menuOn(config: ProjectConfig) {
  return !!config.menuEnabled && !!config.menu?.length;
}

/** 這一站是不是由品項決定（有任何大類在這站要做）。 */
export function menuStation(config: ProjectConfig, stationId: string) {
  return menuOn(config) && config.menu!.some((m) => (m.stationSec[stationId] || 0) > 0);
}

/** 第 k 張單包含哪些品項大類與份數（只由種子決定，至少一項）。 */
export function orderItems(config: ProjectConfig, index: number): OrderItem[] | undefined {
  if (!menuOn(config)) return undefined;
  const r = stream(config.seed, "menu", index);
  const out: OrderItem[] = [];
  for (const m of config.menu!) {
    const hit = r() * 100 < m.chancePct;
    const qty = 1 + Math.floor(r() * Math.max(1, Math.floor(m.maxQty || 1)));
    if (hit) out.push({ catId: m.id, qty });
  }
  if (!out.length) {
    const top = config.menu!.reduce((a, b) => (b.chancePct > a.chancePct ? b : a));
    out.push({ catId: top.id, qty: 1 });
  }
  return out;
}

/** 同一類多份：每多一份加 50% 時間（同一台可以一起做）。 */
export const EXTRA_QTY_FACTOR = 0.5;

/** 單批份數（至少 1；舊資料沒有這個欄位時當作 1）。 */
export function batchSizeOf(m: MenuCategory) {
  return Math.max(1, Math.floor(Number(m.batchSize) || 1));
}

/**
 * 一批（一張或幾張單）在某一站的基本製作秒數（未含時間變動）：
 * - 單批份數 > 1 的品項：所有單的份數加總，每「單批份數」份算一批的時間。
 * - 單批份數 = 1 的品項：照原本規則，各張單分開算（同一張單多一份加 50%）。
 */
export function batchBaseSec(config: ProjectConfig, stationId: string, list: OrderItem[][]) {
  let base = 0;
  for (const m of config.menu ?? []) {
    const sec = m.stationSec[stationId] || 0;
    if (!(sec > 0)) continue;
    const B = batchSizeOf(m);
    if (B > 1) {
      const portions = list.reduce((n, items) => n + items.filter((it) => it.catId === m.id).reduce((q, it) => q + it.qty, 0), 0);
      base += sec * Math.ceil(portions / B);
    } else {
      for (const items of list) for (const it of items) if (it.catId === m.id) base += sec * (1 + EXTRA_QTY_FACTOR * (it.qty - 1));
    }
  }
  return base;
}

/** 一批單在第 stationIndex 站的作業秒數；時間變動用帶頭那張單的亂數。 */
export function batchWorkSeconds(config: ProjectConfig, leadIndex: number, stationIndex: number, list: OrderItem[][]) {
  const st = config.stations[stationIndex];
  const base = batchBaseSec(config, st.id, list);
  if (base <= 0) return 0;
  if (config.timeVariation === "fixed" || !(st.stdSec > 0)) return Math.round(base * 10) / 10;
  const u = stream(config.seed, "work", leadIndex, st.id)();
  const f = triangular(u, Math.min(1, st.minSec / st.stdSec), 1, Math.max(1, st.maxSec / st.stdSec));
  return Math.round(base * f * 10) / 10;
}

export function workSeconds(config: ProjectConfig, orderIndex: number, stationIndex: number, items?: OrderItem[]) {
  const st = config.stations[stationIndex];
  if (items && menuStation(config, st.id)) return batchWorkSeconds(config, orderIndex, stationIndex, [items]);
  if (config.timeVariation === "fixed") return st.stdSec;
  const u = stream(config.seed, "work", orderIndex, st.id)();
  return Math.round(triangular(u, st.minSec, st.stdSec, st.maxSec) * 10) / 10;
}

/** 排隊中的單能不能併進這一批：要有這站的品項，而且併進來不會多花時間（剛好塞進同品項這批的空位）。 */
export function canJoinBatch(config: ProjectConfig, stationId: string, list: OrderItem[][], items: OrderItem[]) {
  const here = items.filter((it) => (config.menu?.find((m) => m.id === it.catId)?.stationSec[stationId] || 0) > 0);
  if (!here.length) return false;
  return batchBaseSec(config, stationId, [...list, items]) <= batchBaseSec(config, stationId, list) + 1e-9;
}

/** 依品項過濾路線：品項決定的站，只有單裡有那類品項才會經過。 */
export function routeForItems(config: ProjectConfig, route: number[], items?: OrderItem[]) {
  if (!items) return route;
  return route.filter((j) => {
    const id = config.stations[j].id;
    if (!menuStation(config, id)) return true;
    return items.some((it) => (config.menu!.find((m) => m.id === it.catId)?.stationSec[id] || 0) > 0);
  });
}

export function orderId(index: number) {
  return `A${String(index + 1).padStart(3, "0")}`;
}

export function routeFor(config: ProjectConfig, channel: Channel) {
  return config.stations.map((s, j) => (s.channels[channel] ? j : -1)).filter((j) => j >= 0);
}

/** 每一站可以用的人員：自己站的固定人員優先，機動模式再加上可支援的人與機動人員。 */
export function eligibleStaff(config: ProjectConfig, stationIndex: number) {
  const id = config.stations[stationIndex].id;
  const home = config.staff.filter((p) => p.homeStationId === id).map((p) => p.id);
  // 附屬工作站：主要站沒事時來幫忙
  const support = config.staff.filter((p) => p.homeStationId !== id && p.supportStationIds.includes(id)).map((p) => p.id);
  return { home, support };
}

/** 工作區的走路資料：格子、每台機具的站位、每位人員的崗位、桌位。跑多次模擬時可共用。 */
export interface Prepared {
  grid: FloorGrid;
  pf: PathFinder;
  spots: Map<string, Pt>;
  /** 交接點：放在機具旁、離作業人員一個身位，端餐的人不會直接撞上正在作業的人 */
  drops: Map<string, Pt[]>;
  stationItems: LayoutItem[][];
  tables: { id: string; spot: Pt }[];
  homes: Map<string, Pt>;
}

export function prepare(config: ProjectConfig): Prepared {
  const grid = buildGrid(config.layout, config.body);
  const spots = new Map<string, Pt>();
  // 站位朝向：各工作站機具的中心（櫃檯、出餐檯的人員會站在廚房那一側）
  const stationOwned = config.layout.items.filter((it) => it.stationId || it.shareStationIds?.length);
  const target = stationOwned.length
    ? stationOwned.reduce((a, it) => { const c = itemCenter(it); return { x: a.x + c.x / stationOwned.length, y: a.y + c.y / stationOwned.length }; }, { x: 0, y: 0 })
    : { x: config.layout.widthCm / 2, y: config.layout.depthCm / 2 };
  for (const it of config.layout.items) {
    const p = workSpot(it, grid, config.body, target);
    if (p) spots.set(it.id, p);
  }
  // 有人作業的位置（屬於工作站的機具站位）：走路會盡量繞開
  const occupied = config.layout.items.filter((it) => (it.stationId || it.shareStationIds?.length) && spots.has(it.id)).map((it) => ({ id: it.id, p: spots.get(it.id)! }));
  markOccupied(grid, occupied.map((o) => o.p));
  const drops = new Map<string, Pt[]>();
  const keep = config.body.shoulderCm + 15;
  for (const it of config.layout.items) {
    const sp = spots.get(it.id);
    if (!sp) continue;
    const r = rectOf(it);
    // 沿著站位那一側找交接點：離自己站位一個身位以上，也不要站到別人的站位旁
    const alongX = sp.y <= r.y1 || sp.y >= r.y2;
    const cands: Pt[] = [];
    for (const k of [1, -1, 1.5, -1.5, 2, -2]) {
      const d = k * keep;
      const p = alongX ? { x: sp.x + d, y: sp.y } : { x: sp.x, y: sp.y + d };
      if (isFree(grid, p)) cands.push(p);
    }
    const clearance = (p: Pt) => Math.min(Infinity, ...occupied.map((o) => Math.hypot(o.p.x - p.x, o.p.y - p.y)));
    const good = cands.filter((p) => clearance(p) >= keep);
    drops.set(it.id, good.length ? good.slice(0, 2) : cands.length ? [cands.sort((a, b) => clearance(b) - clearance(a))[0]] : [sp]);
  }
  const pf = new PathFinder(grid);
  const items = config.stations.map((s) => stationItems(config.layout, s.id).filter((it) => spots.has(it.id)));
  const tables = config.layout.items.filter((it) => isTable(it) && spots.has(it.id)).map((it) => ({ id: it.id, spot: spots.get(it.id)! }));
  const homes = new Map<string, Pt>();
  const perStation = new Map<string, number>();
  const center = nearestFree(grid, { x: config.layout.widthCm / 2, y: config.layout.depthCm / 2 }) ?? { x: config.layout.widthCm / 2, y: config.layout.depthCm / 2 };
  for (const p of config.staff) {
    // 人員配置頁拖曳過的站位
    if (p.pos) {
      const free = nearestFree(grid, p.pos);
      if (free) {
        homes.set(p.id, free);
        continue;
      }
    }
    const j = config.stations.findIndex((s) => s.id === p.homeStationId);
    const list = j >= 0 ? items[j] : [];
    if (!list.length) {
      homes.set(p.id, center);
      continue;
    }
    const k = perStation.get(p.homeStationId!) ?? 0;
    perStation.set(p.homeStationId!, k + 1);
    const base = spots.get(list[k % list.length].id)!;
    // 同一台機具第二個人：往旁邊站半公尺
    const extra = Math.floor(k / list.length);
    const want = extra ? { x: base.x + extra * config.body.shoulderCm * 1.2, y: base.y } : base;
    homes.set(p.id, extra ? nearestFree(grid, want) ?? base : base);
  }
  return { grid, pf, spots, drops, stationItems: items, tables, homes };
}

export interface SimulateOptions {
  /** 測試或產能測試用：直接指定進單時間 */
  arrivals?: (number | Arrival)[];
  overtimeLimitSec?: number;
  prepared?: Prepared;
  /** 預設 true；產能測試時關掉以加快速度 */
  detectCollisions?: boolean;
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export function simulate(config: ProjectConfig, options: SimulateOptions = {}): SimResult {
  const T = businessSeconds(config);
  const S = config.stations.length;
  // 測試或產能測試只給時間時，通路依比例抽
  const arrivals: Arrival[] = (options.arrivals ?? generateArrivals(config)).map((a, k) => (typeof a === "number" ? { t: a, channel: orderChannel(config, k), source: "base" as OrderSource } : a));
  const overtimeLimit = options.overtimeLimitSec ?? 12 * 3600;
  const P = options.prepared ?? prepare(config);
  const speed = Math.max(10, config.body.walkCmPerSec);
  const routes = Object.fromEntries(CHANNELS.map((c) => [c, routeFor(config, c)])) as Record<Channel, number[]>;
  const eligible = config.stations.map((_, j) => eligibleStaff(config, j));

  const orders: OrderRecord[] = [];
  const works: StaffWork[] = [];
  const moves: StaffMove[] = [];
  const queue: number[][] = config.stations.map(() => []);
  const itemBusy = new Set<string>();
  const staff = new Map(config.staff.map((p) => [p.id, { pos: P.homes.get(p.id)!, busy: false }]));

  const eq = new EventQueue();
  let seq = 0;
  let nextArrival = 0;
  const scheduleArrival = () => {
    if (nextArrival < arrivals.length) eq.push({ kind: "arrival", t: arrivals[nextArrival].t, seq: seq++ });
  };
  scheduleArrival();
  eq.push({ kind: "close", t: T, seq: seq++ });

  const newStep = (): StepRecord => ({ arrive: Infinity, start: Infinity, end: Infinity, workSec: 0, staffId: "", itemId: "", support: false });

  /** 讓人員走到 to；回傳抵達時間。 */
  const walk = (id: string, to: Pt, t: number, purpose: StaffMove["purpose"], order: OrderRecord | null) => {
    const s = staff.get(id)!;
    const path = P.pf.get(s.pos, to);
    const sec = path.lengthCm / speed;
    if (sec > 0.05) moves.push({ staffId: id, start: t, end: t + sec, path: path.points, lengthCm: path.lengthCm, purpose, orderId: order?.id ?? null });
    s.pos = to;
    return t + (sec > 0.05 ? sec : 0);
  };

  const dispatch = (j: number, t: number) => {
    let changed = false;
    const items = P.stationItems[j];
    while (queue[j].length) {
      const freeItems = items.filter((it) => !itemBusy.has(it.id));
      if (!freeItems.length) break;
      // 先找自己站的人，再找支援的人；同一組裡挑離機具最近的
      let pick = null as { id: string; item: LayoutItem; support: boolean } | null;
      for (const [group, support] of [[eligible[j].home, false], [eligible[j].support, true]] as const) {
        let best = Infinity;
        for (const id of group) {
          const s = staff.get(id)!;
          if (s.busy) continue;
          for (const it of freeItems) {
            const d = dist(s.pos, P.spots.get(it.id)!);
            if (d < best) {
              best = d;
              pick = { id, item: it, support };
            }
          }
        }
        if (pick) break;
      }
      if (!pick) break;
      const o = queue[j].shift()!;
      const order = orders[o];
      // 批次出餐：排隊中同品項、塞得進這一批空位的單，一起做
      const batch = [o];
      if (order.items && menuStation(config, config.stations[j].id)) {
        const sid = config.stations[j].id;
        const list = [order.items];
        for (let q = 0; q < queue[j].length; ) {
          const k = queue[j][q];
          const its = orders[k].items;
          if (its && canJoinBatch(config, sid, list, its)) {
            list.push(its);
            batch.push(k);
            queue[j].splice(q, 1);
          } else q++;
        }
      }
      const s = staff.get(pick.id)!;
      s.busy = true;
      itemBusy.add(pick.item.id);
      const start = walk(pick.id, P.spots.get(pick.item.id)!, t, "goto", order);
      const work = batch.length > 1 ? batchWorkSeconds(config, o, j, batch.map((k) => orders[k].items!)) : workSeconds(config, o, j, order.items);
      for (const k of batch) {
        const step = orders[k].steps[j];
        step.start = start;
        step.end = start + work;
        step.workSec = work;
        step.staffId = pick.id;
        step.itemId = pick.item.id;
        step.support = pick.support;
        if (k !== o) step.batchOf = order.id;
      }
      works.push({ staffId: pick.id, stationIndex: j, itemId: pick.item.id, orderId: order.id, start, end: start + work, support: pick.support });
      eq.push({ kind: "done", t: start + work, seq: seq++, order: o, station: j, batch });
      changed = true;
    }
    return changed;
  };

  const relax = (t: number) => {
    for (let guard = 0; guard < 10000; guard++) {
      let changed = false;
      for (let j = S - 1; j >= 0; j--) if (dispatch(j, t)) changed = true;
      if (!changed) return;
    }
  };

  const freeAt = (id: string, t: number, returning = false) => eq.push({ kind: "free", t, seq: seq++, staff: id, returning });

  let endSec = T;
  let anomaly: string | null = null;
  let closed = false;

  for (;;) {
    const ev = eq.pop();
    if (!ev) break;
    const t = ev.t;
    if (closed && config.endMode === "finishRemaining" && t > T + overtimeLimit) {
      anomaly = `打烊後超過 ${Math.round(overtimeLimit / 3600)} 小時仍無法清空訂單，已停止運算。請檢查是否有工作站產能嚴重不足。`;
      endSec = T + overtimeLimit;
      break;
    }
    if (ev.kind === "close") {
      closed = true;
      if (config.endMode === "stopAtClose") {
        endSec = T;
        break;
      }
      continue;
    }
    if (ev.kind === "arrival") {
      const index = orders.length;
      const a = arrivals[nextArrival];
      const channel = a.channel;
      // 前一天預訂：已在網路接單付款，跳過外帶路線的第一站（接單）
      const items = orderItems(config, index);
      const route = routeForItems(config, a.source === "pre" ? routes.takeout.slice(1) : routes[channel], items);
      const order: OrderRecord = { id: orderId(index), index, channel, source: a.source, eventId: a.eventId, arrival: t, pickup: a.pickup, items, route, steps: config.stations.map(newStep), tableId: null, finish: null };
      orders.push(order);
      nextArrival++;
      scheduleArrival();
      if (!route.length) order.finish = t;
      else {
        order.steps[route[0]].arrive = t;
        queue[route[0]].push(index);
        relax(t);
      }
      continue;
    }
    if (ev.kind === "reach") {
      orders[ev.order].steps[ev.station].arrive = t;
      queue[ev.station].push(ev.order);
      relax(t);
      continue;
    }
    if (ev.kind === "done") {
      const j = ev.station;
      const lead = orders[ev.order];
      const step = lead.steps[j];
      itemBusy.delete(step.itemId);
      const id = step.staffId;
      const s = staff.get(id)!;
      let now = t;
      // 同一批的單：先依下一站分組端過去，再把要送桌的內用單送到桌，其他直接出餐
      const groups = new Map<number, number[]>();
      const serve: number[] = [];
      for (const oi of ev.batch) {
        const order = orders[oi];
        const k = order.route[order.route.indexOf(j) + 1];
        if (k !== undefined) groups.set(k, [...(groups.get(k) ?? []), oi]);
        else if (order.channel === "dineIn" && P.tables.length) serve.push(oi);
        else order.finish = t;
      }
      for (const [k, list] of groups) {
        // 端到下一站離自己最近的那台機具的交接點
        const targets = P.stationItems[k].flatMap((it) => P.drops.get(it.id)!);
        const drop = targets.reduce((a, b) => (dist(s.pos, a) <= dist(s.pos, b) ? a : b), targets[0] ?? s.pos);
        now = walk(id, drop, now, "carry", orders[list[0]]);
        for (const oi of list) eq.push({ kind: "reach", t: now, seq: seq++, order: oi, station: k });
      }
      for (const oi of serve) {
        const order = orders[oi];
        const table = P.tables[Math.floor(stream(config.seed, "table", order.index)() * P.tables.length)];
        order.tableId = table.id;
        now = walk(id, table.spot, now, "serve", order);
        order.finish = now;
      }
      freeAt(id, now);
      continue;
    }
    if (ev.kind === "free") {
      const s = staff.get(ev.staff)!;
      s.busy = false;
      relax(t);
      // 還是沒事做就走回崗位
      const home = P.homes.get(ev.staff)!;
      if (!s.busy && !ev.returning && dist(s.pos, home) > 5) {
        s.busy = true;
        freeAt(ev.staff, walk(ev.staff, home, t, "return", null), true);
      }
    }
  }

  if (config.endMode === "finishRemaining" && !anomaly) {
    const unfinished = orders.filter((o) => o.finish === null).length;
    endSec = Math.max(T, orders.reduce((m, o) => (o.finish !== null ? Math.max(m, o.finish) : m), T));
    if (unfinished > 0) anomaly = `還有 ${unfinished} 張訂單無法完成：某些工作站沒有機具或可用人員，請檢查工作區與人員配置。`;
  }

  const homes = Object.fromEntries(P.homes);
  const spots = Object.fromEntries(P.spots);
  const collisions = options.detectCollisions === false ? [] : detectCollisions(config.staff.map((p) => p.id), homes, moves, config.body, endSec);
  return { config, closeSec: T, endSec, orders, works, moves, homes, spots, collisions, anomaly };
}

/** 給畫面用：機具中心點。 */
export function itemCenter(it: LayoutItem): Pt {
  const r = rectOf(it);
  return { x: (r.x1 + r.x2) / 2, y: (r.y1 + r.y2) / 2 };
}

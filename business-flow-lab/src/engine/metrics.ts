/**
 * 從模擬紀錄算出任何時間點的狀態與全天統計。畫面只讀這些結果，不參與模擬運算。
 */
import { positionAt } from "./collisions";
import { rectOf, stationItems } from "./layout";
import { EXTRA_QTY_FACTOR, batchSizeOf, eligibleStaff, menuOn, menuStation } from "./simulate";
import { CHANNELS, type Channel, type Collision, type OrderRecord, type ProjectConfig, type Pt, type SimResult, type StaffMove, type StaffWork } from "./types";

export function percentile(sorted: number[], p: number) {
  if (!sorted.length) return NaN;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[i];
}

/** 每站實際能同時作業的數量＝機具台數與可用人數的較小值。 */
export function effectiveServers(config: ProjectConfig, j: number) {
  const items = stationItems(config.layout, config.stations[j].id).length;
  const e = eligibleStaff(config, j);
  return Math.min(items, e.home.length + e.support.length);
}

/** 經過這一站的訂單比例（依通路比例）。 */
export function stationShare(config: ProjectConfig, j: number) {
  const s = config.stations[j];
  const total = CHANNELS.reduce((n, c) => n + (config.channelMix[c] || 0), 0) || 1;
  return CHANNELS.reduce((n, c) => n + (s.channels[c] ? config.channelMix[c] || 0 : 0), 0) / total;
}

/** 只看作業時間的理論產能（每小時單量，已換算成「總單量」）。 */
export function theoreticalPerHour(config: ProjectConfig, j: number) {
  const share = stationShare(config, j);
  if (!share) return Infinity;
  return (effectiveServers(config, j) * 3600) / expectedStationSec(config, j) / share;
}

/** 平均每張單在這站要做幾秒（有品項設定時依機率與份數估算；沒經過的單算 0）。 */
export function expectedStationSec(config: ProjectConfig, j: number) {
  const st = config.stations[j];
  if (!menuStation(config, st.id)) return st.stdSec;
  let sec = 0;
  for (const m of config.menu!) {
    const one = m.stationSec[st.id] || 0;
    const q = (1 + Math.max(1, Math.floor(m.maxQty || 1))) / 2;
    const B = batchSizeOf(m);
    sec += (Math.min(100, Math.max(0, m.chancePct)) / 100) * one * (B > 1 ? q / B : 1 + EXTRA_QTY_FACTOR * (q - 1));
  }
  return sec || st.stdSec;
}

// ---- 依人員整理的走路與作業紀錄（快取在結果物件上） ----
interface StaffIndex {
  moves: Map<string, StaffMove[]>;
  works: Map<string, StaffWork[]>;
}
const indexCache = new WeakMap<SimResult, StaffIndex>();
export function staffIndex(r: SimResult): StaffIndex {
  let x = indexCache.get(r);
  if (!x) {
    const moves = new Map(r.config.staff.map((p) => [p.id, [] as StaffMove[]]));
    const works = new Map(r.config.staff.map((p) => [p.id, [] as StaffWork[]]));
    for (const m of r.moves) moves.get(m.staffId)?.push(m);
    for (const w of r.works) works.get(w.staffId)?.push(w);
    for (const l of moves.values()) l.sort((a, b) => a.start - b.start);
    for (const l of works.values()) l.sort((a, b) => a.start - b.start);
    x = { moves, works };
    indexCache.set(r, x);
  }
  return x;
}

export type StaffStatus = "idle" | "working" | "walking" | "carrying";

export interface LiveStaff {
  id: string;
  p: Pt;
  status: StaffStatus;
  stationIndex: number | null;
  orderId: string | null;
}

export interface LiveState {
  t: number;
  arrived: number;
  completed: number;
  wip: number;
  waiting: number;
  processing: number;
  carrying: number;
  stations: { waiting: string[]; processing: { id: string; itemId: string; staffId: string; progress: number; remaining: number }[]; doneCount: number }[];
  staff: LiveStaff[];
  /** 正在發生的碰撞／擦身 */
  collisions: Collision[];
  /** 到目前為止的碰撞次數 */
  collisionCount: number;
  nearMissCount: number;
}

export function stateAt(result: SimResult, tRaw: number): LiveState {
  const t = Math.min(Math.max(0, tRaw), result.endSec);
  const c = result.config;
  const S = c.stations.length;
  const stations: LiveState["stations"] = c.stations.map(() => ({ waiting: [], processing: [], doneCount: 0 }));
  let arrived = 0;
  let completed = 0;
  for (const o of result.orders) {
    if (o.arrival > t) break;
    arrived++;
    if (o.finish !== null && o.finish <= t) completed++;
    for (const j of o.route) {
      const s = o.steps[j];
      if (s.end <= t) stations[j].doneCount++;
      else if (s.start <= t) stations[j].processing.push({ id: o.id, itemId: s.itemId, staffId: s.staffId, progress: s.workSec ? (t - s.start) / s.workSec : 1, remaining: s.end - t });
      else if (s.arrive <= t) stations[j].waiting.push(o.id);
    }
  }
  const idx = staffIndex(result);
  let carrying = 0;
  const staff: LiveStaff[] = c.staff.map((p) => {
    const pos = positionAt(idx.moves.get(p.id)!, result.homes[p.id], t);
    if (pos.moving) {
      const carry = pos.moving.purpose === "carry" || pos.moving.purpose === "serve";
      if (carry) carrying++;
      return { id: p.id, p: pos.p, status: carry ? "carrying" : "walking", stationIndex: null, orderId: pos.moving.orderId };
    }
    const ws = idx.works.get(p.id)!;
    let lo = 0;
    let hi = ws.length - 1;
    let k = -1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (ws[m].start <= t) {
        k = m;
        lo = m + 1;
      } else hi = m - 1;
    }
    if (k >= 0 && t < ws[k].end) return { id: p.id, p: pos.p, status: "working", stationIndex: ws[k].stationIndex, orderId: ws[k].orderId };
    return { id: p.id, p: pos.p, status: "idle", stationIndex: null, orderId: null };
  });
  let waiting = 0;
  let processing = 0;
  for (let j = 0; j < S; j++) {
    waiting += stations[j].waiting.length;
    processing += stations[j].processing.length;
  }
  const past = result.collisions.filter((x) => x.t <= t);
  return {
    t,
    arrived,
    completed,
    wip: arrived - completed,
    waiting,
    processing,
    carrying,
    stations,
    staff,
    collisions: past.filter((x) => t < x.t + Math.max(1, x.durationSec)),
    collisionCount: past.filter((x) => x.kind === "collision").length,
    nearMissCount: past.filter((x) => x.kind === "nearMiss").length,
  };
}

export interface SeriesPoint {
  t: number;
  arrived: number;
  completed: number;
  wip: number;
  queues: number[];
}

export function buildSeries(result: SimResult, step = 60): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (let t = 0; t <= result.endSec + 1e-9; t += step) {
    const s = stateAt(result, t);
    out.push({ t, arrived: s.arrived, completed: s.completed, wip: s.wip, queues: s.stations.map((x) => x.waiting.length) });
  }
  if (out[out.length - 1].t < result.endSec) {
    const s = stateAt(result, result.endSec);
    out.push({ t: result.endSec, arrived: s.arrived, completed: s.completed, wip: s.wip, queues: s.stations.map((x) => x.waiting.length) });
  }
  return out;
}

export interface SlotStat {
  label: string;
  start: number;
  end: number;
  arrivals: number;
  completions: number;
  avgCycle: number;
}

export function slotStats(result: SimResult): SlotStat[] {
  const step = result.config.slotMinutes * 60;
  const out: SlotStat[] = [];
  const [h, m] = result.config.openTime.split(":").map(Number);
  const open = h * 3600 + m * 60;
  const fmt = (s: number) => `${String(Math.floor((open + s) / 3600) % 24).padStart(2, "0")}:${String(Math.floor(((open + s) % 3600) / 60)).padStart(2, "0")}`;
  for (let s = 0; s < result.endSec; s += step) {
    const e = s + step;
    const done = result.orders.filter((o) => o.finish !== null && o.finish >= s && o.finish < e);
    out.push({
      label: `${fmt(s)}～${fmt(e)}`,
      start: s,
      end: e,
      arrivals: result.orders.filter((o) => o.arrival >= s && o.arrival < e).length,
      completions: done.length,
      avgCycle: done.length ? done.reduce((n, o) => n + (o.finish! - o.arrival), 0) / done.length : NaN,
    });
  }
  return out;
}

export interface StationStat {
  index: number;
  name: string;
  items: number;
  servers: number;
  processed: number;
  avgWait: number;
  maxQueue: number;
  maxQueueAt: number;
  utilization: number;
  theoreticalPerHour: number;
  share: number;
}

export function stationStats(result: SimResult, series: SeriesPoint[]): StationStat[] {
  const c = result.config;
  const T = Math.max(1, result.endSec);
  return c.stations.map((s, j) => {
    let processed = 0;
    let wait = 0;
    let busy = 0;
    for (const o of result.orders) {
      const st = o.steps[j];
      if (!Number.isFinite(st.start)) continue;
      processed++;
      wait += st.start - st.arrive;
      // 同一批只算一次機具時間
      if (!st.batchOf) busy += Math.min(st.end, T) - st.start;
    }
    let maxQueue = 0;
    let maxQueueAt = 0;
    for (const p of series) if (p.queues[j] > maxQueue) {
      maxQueue = p.queues[j];
      maxQueueAt = p.t;
    }
    const items = stationItems(c.layout, s.id).length;
    return {
      index: j,
      name: s.name,
      items,
      servers: effectiveServers(c, j),
      processed,
      avgWait: processed ? wait / processed : NaN,
      maxQueue,
      maxQueueAt,
      utilization: items ? busy / (items * T) : 0,
      theoreticalPerHour: theoreticalPerHour(c, j),
      share: stationShare(c, j),
    };
  });
}

export interface StaffStat {
  id: string;
  name: string;
  home: string;
  workSec: number;
  walkSec: number;
  walkM: number;
  supportSec: number;
  utilization: number;
  collisions: number;
}

export function staffStats(result: SimResult): StaffStat[] {
  const c = result.config;
  const T = Math.max(1, result.endSec);
  const idx = staffIndex(result);
  return c.staff.map((p) => {
    const ws = idx.works.get(p.id)!;
    const ms = idx.moves.get(p.id)!.filter((m) => m.start < T);
    const workSec = ws.reduce((n, w) => n + Math.min(w.end, T) - w.start, 0);
    const walkSec = ms.reduce((n, m) => n + Math.min(m.end, T) - m.start, 0);
    return {
      id: p.id,
      name: p.name,
      home: c.stations.find((s) => s.id === p.homeStationId)?.name ?? "機動",
      workSec,
      walkSec,
      walkM: ms.reduce((n, m) => n + m.lengthCm, 0) / 100,
      supportSec: ws.filter((w) => w.support).reduce((n, w) => n + w.end - w.start, 0),
      utilization: (workSec + walkSec) / T,
      collisions: result.collisions.filter((x) => x.kind === "collision" && x.staffIds.includes(p.id)).length,
    };
  });
}

export interface ChannelStat {
  /** "pre"＝前一天預訂（外帶取餐） */
  channel: Channel | "pre";
  orders: number;
  completed: number;
  avgCycle: number;
  p90: number;
}

export function channelStats(result: SimResult): ChannelStat[] {
  const keys: (Channel | "pre")[] = [...CHANNELS, ...(result.orders.some((o) => o.source === "pre") ? (["pre"] as const) : [])];
  return keys.map((ch) => {
    const os = result.orders.filter((o) => (ch === "pre" ? o.source === "pre" : o.channel === ch && o.source !== "pre"));
    const cyc = os.filter((o) => o.finish !== null).map((o) => o.finish! - o.arrival).sort((a, b) => a - b);
    return { channel: ch, orders: os.length, completed: cyc.length, avgCycle: cyc.length ? cyc.reduce((a, b) => a + b, 0) / cyc.length : NaN, p90: percentile(cyc, 90) };
  });
}

/** 這張單最晚要做好的時間：現場單＝進單＋目標時間；線上／預訂單＝取餐時間（但不早於送進廚房＋目標時間）。 */
export function dueAt(o: OrderRecord, targetSec: number) {
  return o.pickup !== undefined ? Math.max(o.pickup, o.arrival + targetSec) : o.arrival + targetSec;
}
export const isLate = (o: OrderRecord, targetSec: number) => o.finish === null || o.finish > dueAt(o, targetSec) + 1e-6;

export type SourceKind = "walkin" | "online" | "pre";
export const SOURCE_LABELS: Record<SourceKind, string> = { walkin: "現場進單", online: "線上進單", pre: "前日預訂單" };
export const sourceKind = (o: OrderRecord): SourceKind => (o.source === "pre" ? "pre" : o.source === "net" || o.source === "online" ? "online" : "walkin");

/** 依進單方式（現場／線上／前日預訂）整理：準時率、提早或延遲取餐。 */
export interface SourceStat {
  kind: SourceKind;
  orders: number;
  completed: number;
  /** 取餐前幾分鐘開始做（現場進單為 0＝馬上做） */
  leadMin: number;
  avgCycle: number;
  p90: number;
  /** 在取餐時間（現場單：目標時間）前做好的比例 */
  onTimeRate: number;
  /** 有取餐時間的單：平均提早幾秒做好（負數＝平均晚） */
  avgSlackSec: number;
  /** 有取餐時間的單中，太早做好（提早超過 10 分鐘）的比例 */
  tooEarlyRate: number;
}

export function sourceStats(result: SimResult): SourceStat[] {
  const c = result.config;
  const kinds: SourceKind[] = ["walkin", "online", "pre"];
  return kinds
    .map((kind) => {
      const os = result.orders.filter((o) => sourceKind(o) === kind);
      const done = os.filter((o) => o.finish !== null);
      const cyc = done.map((o) => o.finish! - o.arrival).sort((a, b) => a - b);
      const withPickup = done.filter((o) => o.pickup !== undefined);
      const slacks = withPickup.map((o) => dueAt(o, c.targetSec) - o.finish!);
      return {
        kind,
        orders: os.length,
        completed: done.length,
        leadMin: kind === "walkin" ? 0 : kind === "pre" ? c.preorderLeadMin ?? 20 : c.onlineLeadMin ?? 0,
        avgCycle: cyc.length ? cyc.reduce((a, b) => a + b, 0) / cyc.length : NaN,
        p90: percentile(cyc, 90),
        onTimeRate: os.length ? os.filter((o) => !isLate(o, c.targetSec)).length / os.length : 1,
        avgSlackSec: slacks.length ? slacks.reduce((a, b) => a + b, 0) / slacks.length : NaN,
        tooEarlyRate: slacks.length ? slacks.filter((x) => x > 600).length / slacks.length : 0,
      };
    })
    .filter((x) => x.orders > 0);
}

export interface Smoothness {
  score: number;
  grade: "順暢" | "尚可" | "卡頓" | "嚴重卡頓";
  parts: { label: string; weight: number; value: number; note: string }[];
}

/** 各品項大類的出單表現：含這類品項的單出得多快、卡在哪一站。 */
export interface ItemStat {
  id: string;
  name: string;
  /** 含這類品項的單數與份數 */
  orders: number;
  portions: number;
  /** 佔全部單的比例 */
  share: number;
  avgCycle: number;
  p90: number;
  /** 超過目標時間（或沒做完）的比例 */
  lateRate: number;
  /** 平均在各站排隊等多久（整張單） */
  avgWait: number;
  /** 這類品項在製作站平均做多久 */
  avgMake: number;
  /** 含這類品項的單最卡的一站（平均等最久） */
  slowStation: { index: number; name: string; avgWait: number } | null;
  /** 這類品項要做的工作站 */
  makeStations: number[];
  /** 和別張單湊批一起做的比例（單批份數大於 1 時） */
  batchedRate: number;
  batchSize: number;
}

const pct = (xs: number[], q: number) => (xs.length ? xs[Math.min(xs.length - 1, Math.max(0, Math.ceil(xs.length * q) - 1))] : NaN);

export function itemStats(result: SimResult): ItemStat[] {
  const c = result.config;
  if (!menuOn(c)) return [];
  const total = result.orders.length || 1;
  return c.menu!.map((m) => {
    const os = result.orders.filter((o) => o.items?.some((it) => it.catId === m.id));
    const portions = os.reduce((n, o) => n + o.items!.filter((it) => it.catId === m.id).reduce((q, it) => q + it.qty, 0), 0);
    const done = os.filter((o) => o.finish !== null);
    const cycles = done.map((o) => o.finish! - o.arrival).sort((a, b) => a - b);
    const late = os.filter((o) => isLate(o, c.targetSec)).length;
    const waits = done.map((o) => o.route.reduce((n, j) => n + (o.steps[j].start - o.steps[j].arrive), 0));
    const makeStations = c.stations.map((st, j) => ((m.stationSec[st.id] || 0) > 0 ? j : -1)).filter((j) => j >= 0);
    let avgMake = 0;
    for (const j of makeStations) {
      const ws = done.filter((o) => o.route.includes(j)).map((o) => o.steps[j].end - o.steps[j].start);
      if (ws.length) avgMake += ws.reduce((a, b) => a + b, 0) / ws.length;
    }
    let slow: ItemStat["slowStation"] = null;
    c.stations.forEach((st, j) => {
      const ws = done.filter((o) => o.route.includes(j)).map((o) => o.steps[j].start - o.steps[j].arrive);
      if (!ws.length) return;
      const a = ws.reduce((x, y) => x + y, 0) / ws.length;
      if (!slow || a > slow.avgWait) slow = { index: j, name: st.name, avgWait: a };
    });
    const leads = new Set<string>();
    for (const o of result.orders) for (const j of makeStations) if (o.steps[j].batchOf) leads.add(`${j}:${o.steps[j].batchOf}`);
    const batched = os.filter((o) => makeStations.some((j) => o.route.includes(j) && (o.steps[j].batchOf || leads.has(`${j}:${o.id}`)))).length;
    return {
      id: m.id,
      name: m.name,
      orders: os.length,
      portions,
      share: os.length / total,
      avgCycle: cycles.length ? cycles.reduce((a, b) => a + b, 0) / cycles.length : NaN,
      p90: pct(cycles, 0.9),
      lateRate: os.length ? late / os.length : 0,
      avgWait: waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : NaN,
      avgMake,
      slowStation: slow,
      makeStations,
      batchedRate: os.length ? batched / os.length : 0,
      batchSize: batchSizeOf(m),
    };
  });
}

export interface Report {
  totalOrders: number;
  completed: number;
  unfinishedAtClose: number;
  overtimeSec: number;
  avgCycle: number;
  p50: number;
  p90: number;
  p95: number;
  maxCycle: number;
  onTargetRate: number;
  avgWait: number;
  maxWip: number;
  maxWipAt: number;
  bottleneck: number;
  stations: StationStat[];
  staff: StaffStat[];
  channels: ChannelStat[];
  /** 依進單方式（現場、線上、前日預訂） */
  sources: SourceStat[];
  /** 各品項大類的出單表現（沒啟用品項時是空陣列） */
  items: ItemStat[];
  collisions: number;
  nearMisses: number;
  walkM: number;
  smoothness: Smoothness;
  anomaly: string | null;
}

export function buildReport(result: SimResult, series = buildSeries(result)): Report {
  const c = result.config;
  const cycles = result.orders.filter((o) => o.finish !== null).map((o) => o.finish! - o.arrival).sort((a, b) => a - b);
  const total = result.orders.length;
  const unfinishedAtClose = result.orders.filter((o) => o.finish === null || o.finish > result.closeSec).length;
  let maxWip = 0;
  let maxWipAt = 0;
  for (const p of series) if (p.wip > maxWip) {
    maxWip = p.wip;
    maxWipAt = p.t;
  }
  const stations = stationStats(result, series);
  const staff = staffStats(result);
  // 準時＝現場單在目標時間內、線上與預訂單在取餐時間前做好
  const onTargetRate = total ? result.orders.filter((o) => !isLate(o, c.targetSec)).length / total : 1;
  // 每張單在各站排隊等待的總時間
  const waits = result.orders.filter((o) => o.finish !== null).map((o) => o.route.reduce((n, j) => n + (o.steps[j].start - o.steps[j].arrive), 0));
  const avgWait = waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : 0;
  const collisions = result.collisions.filter((x) => x.kind === "collision").length;
  const nearMisses = result.collisions.length - collisions;
  // 碰撞每百單 20 次扣滿 70%；擦身每百單 300 次扣滿 30%
  const coll100 = total ? (collisions / total) * 100 : 0;
  const near100 = total ? (nearMisses / total) * 100 : 0;
  const flow = Math.max(0, 1 - Math.min(1, coll100 / 20) * 0.7 - Math.min(1, near100 / 300) * 0.3);
  const parts = [
    { label: "準時出單", weight: 50, value: onTargetRate, note: `${Math.round(onTargetRate * 100)}% 的訂單在目標時間內交到客人手上` },
    { label: "排隊等候", weight: 20, value: Math.max(0, 1 - avgWait / c.targetSec), note: `每張單平均在各站排隊 ${Math.round(avgWait)} 秒` },
    { label: "動線順暢", weight: 20, value: flow, note: `碰撞 ${collisions} 次、擦身 ${nearMisses} 次（每百單 ${coll100.toFixed(1)}／${near100.toFixed(0)} 次）` },
    { label: "準時收店", weight: 10, value: Math.max(0, 1 - Math.max(0, result.endSec - result.closeSec) / c.targetSec), note: result.endSec > result.closeSec ? `打烊後還要 ${Math.round((result.endSec - result.closeSec) / 60)} 分鐘才做完` : "打烊時全部做完" },
  ];
  const score = Math.round(parts.reduce((n, p) => n + p.weight * p.value, 0));
  const grade = score >= 85 ? "順暢" : score >= 70 ? "尚可" : score >= 50 ? "卡頓" : "嚴重卡頓";
  let bottleneck = 0;
  stations.forEach((s, j) => {
    if (s.theoreticalPerHour < stations[bottleneck].theoreticalPerHour) bottleneck = j;
  });
  return {
    totalOrders: total,
    completed: cycles.length,
    unfinishedAtClose,
    overtimeSec: Math.max(0, result.endSec - result.closeSec),
    avgCycle: cycles.length ? cycles.reduce((a, b) => a + b, 0) / cycles.length : NaN,
    p50: percentile(cycles, 50),
    p90: percentile(cycles, 90),
    p95: percentile(cycles, 95),
    maxCycle: cycles.length ? cycles[cycles.length - 1] : NaN,
    onTargetRate,
    avgWait,
    maxWip,
    maxWipAt,
    bottleneck,
    stations,
    staff,
    channels: channelStats(result),
    items: itemStats(result),
    sources: sourceStats(result),
    collisions,
    nearMisses,
    walkM: staff.reduce((n, s) => n + s.walkM, 0),
    smoothness: { score, grade, parts },
    anomaly: result.anomaly,
  };
}

/** 方案比較用的摘要。 */
export interface RunSummary {
  completed: number;
  totalOrders: number;
  avgCycle: number;
  p90: number;
  onTargetRate: number;
  maxWip: number;
  collisions: number;
  nearMisses: number;
  walkM: number;
  staffCount: number;
  smoothness: number;
  maxPerHour: number | null;
}

export function summarize(r: Report, config: ProjectConfig, maxPerHour: number | null): RunSummary {
  return {
    completed: r.completed,
    totalOrders: r.totalOrders,
    avgCycle: r.avgCycle,
    p90: r.p90,
    onTargetRate: r.onTargetRate,
    maxWip: r.maxWip,
    collisions: r.collisions,
    nearMisses: r.nearMisses,
    walkM: r.walkM,
    staffCount: config.staff.length,
    smoothness: r.smoothness.score,
    maxPerHour,
  };
}

/** 離某個位置最近的機具名稱（用來描述碰撞熱點）。 */
export function nearestItemName(config: ProjectConfig, p: Pt) {
  let best = "";
  let bd = Infinity;
  for (const it of config.layout.items) {
    const r = rectOf(it);
    const dx = Math.max(r.x1 - p.x, 0, p.x - r.x2);
    const dy = Math.max(r.y1 - p.y, 0, p.y - r.y2);
    const d = Math.hypot(dx, dy);
    if (d < bd) {
      bd = d;
      best = it.name;
    }
  }
  return best;
}

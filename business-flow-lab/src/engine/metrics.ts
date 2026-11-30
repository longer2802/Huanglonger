/**
 * 從模擬紀錄算出「任一時間點」的狀態與數據。
 * 全部由訂單時間紀錄推導，拖時間軸、改播放速度都不會重新產生亂數。
 */
import { clockToSec } from "../lib/time";
import { eligibleStaff } from "./simulate";
import type { ProjectConfig, SimResult } from "./types";

/** 這站同時能做幾筆：同時受設備數與人員數限制。 */
export function effectiveServers(config: ProjectConfig, j: number) {
  const st = config.stations[j];
  const el = eligibleStaff(config, j);
  return Math.max(0, Math.min(st.equipment, Math.floor((el.home.length + el.support.length) / st.staffPerOrder)));
}

/** 理論每小時產能＝同時處理數 × 3600 ÷ 標準作業秒數。 */
export function theoreticalCapacityPerHour(config: ProjectConfig, j: number) {
  const st = config.stations[j];
  return (effectiveServers(config, j) * 3600) / st.stdSec;
}

export interface StationLive {
  processing: { id: string; remaining: number; progress: number; staffIds: string[] }[];
  waiting: string[];
  blocked: string[];
  doneCount: number;
}

export interface LiveState {
  t: number;
  arrived: number;
  completed: number;
  processing: number;
  waiting: number;
  blocked: number;
  moving: number;
  wip: number;
  stations: StationLive[];
  movingOrders: { id: string; from: number; frac: number }[];
  busyStaff: Map<string, number>;
}

const clipOverlap = (a: number, b: number, lo: number, hi: number) => Math.max(0, Math.min(b, hi) - Math.max(a, lo));

/** 時間 t 的完整狀態：每張單在哪一站、在做／在等／阻塞／移動中。 */
export function stateAt(result: SimResult, tRaw: number): LiveState {
  const t = Math.min(tRaw, result.endSec);
  const S = result.config.stations.length;
  const stations: StationLive[] = Array.from({ length: S }, () => ({ processing: [], waiting: [], blocked: [], doneCount: 0 }));
  const movingOrders: LiveState["movingOrders"] = [];
  let arrived = 0;
  let completed = 0;
  for (const o of result.orders) {
    if (o.arrival > t) break;
    arrived++;
    for (let j = 0; j < S; j++) if (o.steps[j].end <= t && o.steps[j].start <= t) stations[j].doneCount++;
    if (o.finish !== null && o.finish <= t) {
      completed++;
      continue;
    }
    let j = 0;
    for (let k = S - 1; k >= 0; k--) {
      if (o.steps[k].arrive <= t) {
        j = k;
        break;
      }
    }
    const s = o.steps[j];
    if (t < s.start) stations[j].waiting.push(o.id);
    else if (t < s.end) stations[j].processing.push({ id: o.id, remaining: s.end - t, progress: (t - s.start) / Math.max(1e-9, s.workSec), staffIds: s.staffIds });
    else if (t < s.depart) stations[j].blocked.push(o.id);
    else {
      const next = o.steps[j + 1];
      const arriveNext = next && Number.isFinite(next.arrive) ? next.arrive : s.depart + result.config.stations[j].moveSec;
      const span = arriveNext - s.depart;
      movingOrders.push({ id: o.id, from: j, frac: span > 0 ? Math.min(1, (t - s.depart) / span) : 1 });
    }
  }
  const busyStaff = new Map<string, number>();
  for (const iv of result.staffIntervals) if (iv.start <= t && t < iv.end) busyStaff.set(iv.staffId, iv.stationIndex);
  const processing = stations.reduce((n, s) => n + s.processing.length, 0);
  const waiting = stations.reduce((n, s) => n + s.waiting.length, 0);
  const blocked = stations.reduce((n, s) => n + s.blocked.length, 0);
  return { t, arrived, completed, processing, waiting, blocked, moving: movingOrders.length, wip: arrived - completed, stations, movingOrders, busyStaff };
}

export interface SeriesPoint {
  t: number;
  arrived: number;
  completed: number;
  wip: number;
  queues: number[];
}

/** 每 step 秒取樣一次：累計接單、累計出單、未完成數、各站等待數。 */
export function buildSeries(result: SimResult, step = 60): SeriesPoint[] {
  const S = result.config.stations.length;
  const points: SeriesPoint[] = [];
  const arrivals = result.orders.map((o) => o.arrival);
  const finishes = result.orders.filter((o) => o.finish !== null).map((o) => o.finish as number).sort((a, b) => a - b);
  let ai = 0;
  let fi = 0;
  for (let t = 0; ; t = Math.min(t + step, result.endSec)) {
    while (ai < arrivals.length && arrivals[ai] <= t) ai++;
    while (fi < finishes.length && finishes[fi] <= t) fi++;
    const queues = new Array(S).fill(0);
    for (const o of result.orders) {
      if (o.arrival > t) break;
      for (let j = 0; j < S; j++) {
        const s = o.steps[j];
        if (s.arrive <= t && t < s.start) queues[j]++;
      }
    }
    points.push({ t, arrived: ai, completed: fi, wip: ai - fi, queues });
    if (t >= result.endSec) break;
  }
  return points;
}

export function percentile(sorted: number[], p: number) {
  if (!sorted.length) return NaN;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

export interface SlotStat {
  label: string;
  start: number;
  end: number;
  arrivals: number;
  completions: number;
  avgCycle: number;
  wipAtEnd: number;
}

/** 分時段統計（每 30 或 60 分鐘），只算到時間 t。 */
export function slotStats(result: SimResult, tRaw: number): SlotStat[] {
  const t = Math.min(tRaw, result.endSec);
  const c = result.config;
  const open = clockToSec(c.openTime);
  const size = c.slotMinutes * 60;
  const out: SlotStat[] = [];
  for (let s = 0; s < Math.max(result.endSec, result.closeSec); s += size) {
    const e = s + size;
    const hh = (x: number) => {
      const v = open + x;
      return `${String(Math.floor(v / 3600) % 24).padStart(2, "0")}:${String(Math.floor((v % 3600) / 60)).padStart(2, "0")}`;
    };
    const arrivals = result.orders.filter((o) => o.arrival >= s && o.arrival < e && o.arrival <= t).length;
    const done = result.orders.filter((o) => o.finish !== null && o.finish >= s && o.finish < e && o.finish <= t);
    const cycles = done.map((o) => (o.finish as number) - o.arrival);
    const at = Math.min(e, t);
    const wipAtEnd = result.orders.filter((o) => o.arrival <= at && (o.finish === null || o.finish > at)).length;
    out.push({ label: `${hh(s)}～${hh(e)}`, start: s, end: e, arrivals, completions: done.length, avgCycle: cycles.length ? cycles.reduce((a, b) => a + b, 0) / cycles.length : NaN, wipAtEnd });
    if (e > t && s > t) break;
  }
  return out.filter((x) => x.start <= t);
}

export interface StationStat {
  index: number;
  name: string;
  processed: number;
  avgWait: number;
  maxQueue: number;
  maxQueueAt: number;
  busySec: number;
  utilization: number;
  blockedSec: number;
  servers: number;
  theoreticalPerHour: number;
  actualPerHour: number;
  staffCount: number;
}

export function stationStats(result: SimResult, tRaw: number, series?: SeriesPoint[]): StationStat[] {
  const t = Math.min(tRaw, result.endSec);
  const c = result.config;
  const pts = (series ?? buildSeries(result)).filter((p) => p.t <= t);
  return c.stations.map((st, j) => {
    let processed = 0;
    let waitSum = 0;
    let waitN = 0;
    let busySec = 0;
    let blockedSec = 0;
    for (const o of result.orders) {
      if (o.arrival > t) break;
      const s = o.steps[j];
      if (s.start <= t) {
        waitSum += s.start - s.arrive;
        waitN++;
        busySec += clipOverlap(s.start, s.end, 0, t);
        if (s.end <= t) processed++;
        if (j < c.stations.length - 1 && s.end <= t) blockedSec += clipOverlap(s.end, s.depart, 0, t);
      }
    }
    let maxQueue = 0;
    let maxQueueAt = 0;
    for (const p of pts) if (p.queues[j] > maxQueue) {
      maxQueue = p.queues[j];
      maxQueueAt = p.t;
    }
    const servers = effectiveServers(c, j);
    const el = eligibleStaff(c, j);
    return {
      index: j,
      name: st.name,
      processed,
      avgWait: waitN ? waitSum / waitN : NaN,
      maxQueue,
      maxQueueAt,
      busySec,
      utilization: servers && t > 0 ? busySec / (servers * t) : NaN,
      blockedSec,
      servers,
      theoreticalPerHour: theoreticalCapacityPerHour(c, j),
      actualPerHour: t > 0 ? processed / (t / 3600) : NaN,
      staffCount: el.home.length,
    };
  });
}

export interface StaffStat {
  id: string;
  name: string;
  home: string;
  busySec: number;
  idleSec: number;
  supportSec: number;
  utilization: number;
}

export function staffStats(result: SimResult, tRaw: number): StaffStat[] {
  const t = Math.min(tRaw, result.endSec);
  const c = result.config;
  return c.staff.map((p) => {
    let busy = 0;
    let support = 0;
    for (const iv of result.staffIntervals) {
      if (iv.staffId !== p.id) continue;
      const d = clipOverlap(iv.start, iv.end, 0, t);
      busy += d;
      if (iv.support) support += d;
    }
    const home = c.stations.find((s) => s.id === p.homeStationId)?.name ?? "機動";
    return { id: p.id, name: p.name, home, busySec: busy, idleSec: Math.max(0, t - busy), supportSec: support, utilization: t > 0 ? busy / t : NaN };
  });
}

export interface Finance {
  orderValue: number;
  revenue: number;
  material: number;
  labor: number;
  fixed: number;
  profit: number;
  profitPerOrder: number;
}

/**
 * 簡化營運估算：
 * 營業額＝已完成訂單金額；原物料成本在訂單進入原料投入站時認列；
 * 人事成本＝總人數 × 排班計薪時間（營業開始到模擬結束，不只算忙碌時間）；
 * 固定成本依營業時間比例累計，打烊時認列全額。
 */
export function financeAt(result: SimResult, tRaw: number): Finance {
  const t = Math.min(tRaw, result.endSec);
  const c = result.config;
  const m = Math.max(0, c.stations.findIndex((s) => s.id === c.materialStationId));
  let orderValue = 0;
  let revenue = 0;
  let material = 0;
  let completed = 0;
  for (const o of result.orders) {
    if (o.arrival > t) break;
    orderValue += o.amount;
    if (o.finish !== null && o.finish <= t) {
      revenue += o.amount;
      completed++;
    }
    if (o.steps[m].arrive <= t) material += (o.amount * c.materialRate) / 100;
  }
  const labor = (c.totalStaff * t * c.hourlyWage) / 3600;
  const fixed = c.fixedDailyCost * Math.min(1, t / result.closeSec);
  const profit = revenue - material - labor - fixed;
  return { orderValue, revenue, material, labor, fixed, profit, profitPerOrder: completed ? profit / completed : NaN };
}

export interface Report {
  businessHours: string;
  totalOrders: number;
  completed: number;
  unfinishedAtClose: number;
  unfinishedFinal: number;
  overtimeSec: number;
  avgCycle: number;
  minCycle: number;
  maxCycle: number;
  p50: number;
  p90: number;
  p95: number;
  onTargetRate: number;
  maxWip: number;
  maxWipAt: number;
  busiestStation: string;
  bottleneckStation: string;
  staffUtilization: number;
  finance: Finance;
  profitRate: number;
  stations: StationStat[];
  staff: StaffStat[];
  anomaly: string | null;
}

export function buildReport(result: SimResult, series?: SeriesPoint[]): Report {
  const c = result.config;
  const pts = series ?? buildSeries(result);
  const end = result.endSec;
  const done = result.orders.filter((o) => o.finish !== null);
  const cycles = done.map((o) => (o.finish as number) - o.arrival).sort((a, b) => a - b);
  const stations = stationStats(result, end, pts);
  const staff = staffStats(result, end);
  let maxWip = 0;
  let maxWipAt = 0;
  for (const p of pts) if (p.wip > maxWip) {
    maxWip = p.wip;
    maxWipAt = p.t;
  }
  const busiest = [...stations].sort((a, b) => (b.utilization || 0) - (a.utilization || 0))[0];
  const bottleneck = [...stations].sort((a, b) => a.theoreticalPerHour - b.theoreticalPerHour || (b.avgWait || 0) - (a.avgWait || 0))[0];
  const finance = financeAt(result, end);
  const totalBusy = staff.reduce((n, s) => n + s.busySec, 0);
  return {
    businessHours: `${c.openTime}～${c.closeTime}`,
    totalOrders: result.orders.length,
    completed: done.length,
    unfinishedAtClose: result.orders.filter((o) => o.finish === null || o.finish > result.closeSec).length,
    unfinishedFinal: result.orders.length - done.length,
    overtimeSec: Math.max(0, end - result.closeSec),
    avgCycle: cycles.length ? cycles.reduce((a, b) => a + b, 0) / cycles.length : NaN,
    minCycle: cycles.length ? cycles[0] : NaN,
    maxCycle: cycles.length ? cycles[cycles.length - 1] : NaN,
    p50: percentile(cycles, 50),
    p90: percentile(cycles, 90),
    p95: percentile(cycles, 95),
    onTargetRate: cycles.length ? cycles.filter((x) => x <= c.targetSec).length / cycles.length : NaN,
    maxWip,
    maxWipAt,
    busiestStation: busiest ? `${busiest.index + 1}. ${busiest.name}` : "—",
    bottleneckStation: bottleneck ? `${bottleneck.index + 1}. ${bottleneck.name}` : "—",
    staffUtilization: c.totalStaff && end > 0 ? totalBusy / (c.totalStaff * end) : NaN,
    finance,
    profitRate: finance.revenue ? finance.profit / finance.revenue : NaN,
    stations,
    staff,
    anomaly: result.anomaly,
  };
}

/** 方案比較用的摘要（可存進 LocalStorage）。 */
export interface RunSummary {
  completed: number;
  totalOrders: number;
  avgCycle: number;
  p90: number;
  maxWip: number;
  unfinishedAtClose: number;
  overtimeSec: number;
  labor: number;
  revenue: number;
  profit: number;
  totalStaff: number;
}

export function summarize(report: Report, config: ProjectConfig): RunSummary {
  return {
    completed: report.completed,
    totalOrders: report.totalOrders,
    avgCycle: report.avgCycle,
    p90: report.p90,
    maxWip: report.maxWip,
    unfinishedAtClose: report.unfinishedAtClose,
    overtimeSec: report.overtimeSec,
    labor: report.finance.labor,
    revenue: report.finance.revenue,
    profit: report.finance.profit,
    totalStaff: config.totalStaff,
  };
}

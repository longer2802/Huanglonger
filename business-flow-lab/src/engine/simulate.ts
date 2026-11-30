/**
 * 離散事件模擬（Discrete Event Simulation）引擎。
 *
 * - 事件優先佇列＋虛擬模擬時鐘：每次取出時間最早的事件處理，時鐘直接跳到那個時間。
 * - 模擬一次跑完全天，結果是每張訂單在每一站的時間紀錄；畫面動畫只是「讀」這份紀錄，
 *   所以播放速度、暫停、拖時間軸都不會改變結果。
 * - 相同設定＋相同亂數種子 → 完全相同的結果。
 *
 * 流程規則：
 * - 訂單依序經過每一站；這站做完才能去下一站；同一張單不會同時在兩站。
 * - 開始作業必須同時拿到「一組設備」和「每筆所需人數」的人員。
 * - 作業完成後，若下一站等候區已滿，訂單留在本站（佔著設備、人員先放開）＝阻塞，直到下一站有空位。
 * - 第一站的等候區不限（客人在門口排隊），訂單不會消失。
 */
import { clockToSec } from "../lib/time";
import { stream, triangular } from "./rng";
import type { OrderRecord, ProjectConfig, SimEvent, SimResult, StaffInterval, StepRecord } from "./types";

type Ev =
  | { kind: "arrival"; t: number; seq: number }
  | { kind: "done"; t: number; seq: number; order: number; station: number }
  | { kind: "moved"; t: number; seq: number; order: number; station: number }
  | { kind: "close"; t: number; seq: number };

/** 最小堆：依時間排序；同時間時「打烊」排在其他事件之後，同類依加入順序。 */
class EventQueue {
  private heap: Ev[] = [];
  private less(a: Ev, b: Ev) {
    if (a.t !== b.t) return a.t < b.t;
    const ac = a.kind === "close" ? 1 : 0;
    const bc = b.kind === "close" ? 1 : 0;
    if (ac !== bc) return ac < bc;
    return a.seq < b.seq;
  }
  get size() {
    return this.heap.length;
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

/** 營業時間長度（秒）。 */
export function businessSeconds(config: ProjectConfig) {
  return clockToSec(config.closeTime) - clockToSec(config.openTime);
}

/**
 * 依分時段客流量產生進單時間（營業開始後的秒數，由小到大）。
 * 只用「種子＋客流設定」決定，調整人員或工作站不會改變訂單序列。
 */
export function generateArrivals(config: ProjectConfig): number[] {
  const open = clockToSec(config.openTime);
  const T = businessSeconds(config);
  const rng = stream(config.seed, "arrivals");
  const times: number[] = [];
  for (const slot of config.demand) {
    const s = clockToSec(slot.start) - open;
    const e = clockToSec(slot.end) - open;
    const n = Math.max(0, Math.floor(slot.orders));
    if (!(e > s) || n === 0) continue;
    for (let k = 0; k < n; k++) {
      const t = config.arrivalMode === "random" ? s + rng() * (e - s) : s + ((k + 0.5) * (e - s)) / n;
      times.push(t);
    }
  }
  if (config.arrivalMode === "burst" && config.burst.count > 0) {
    const bt = clockToSec(config.burst.time) - open;
    for (let k = 0; k < Math.floor(config.burst.count); k++) times.push(bt);
  }
  return times
    .filter((t) => t >= 0 && t < T)
    .map((t) => Math.round(t * 1000) / 1000)
    .sort((a, b) => a - b);
}

/** 第 k 張訂單在第 j 站的作業秒數（固定或三角分配），只由種子決定。 */
export function workSeconds(config: ProjectConfig, orderIndex: number, stationIndex: number) {
  const st = config.stations[stationIndex];
  if (config.timeVariation === "fixed") return st.stdSec;
  const u = stream(config.seed, "work", orderIndex, st.id)();
  return Math.round(triangular(u, st.minSec, st.stdSec, st.maxSec) * 10) / 10;
}

export function orderId(index: number) {
  return `A${String(index + 1).padStart(3, "0")}`;
}

/** 每一站可以用的人員：先自己站的固定人員，機動模式再加上可支援這站的人。 */
export function eligibleStaff(config: ProjectConfig, stationIndex: number) {
  const id = config.stations[stationIndex].id;
  const home = config.staff.filter((p) => p.homeStationId === id).map((p) => p.id);
  const support =
    config.staffMode === "flex"
      ? config.staff.filter((p) => p.homeStationId !== id && p.supportStationIds.includes(id)).map((p) => p.id)
      : [];
  return { home, support };
}

export interface SimulateOptions {
  /** 測試用：直接指定進單時間（秒），不用客流設定。 */
  arrivals?: number[];
  /** 完成剩餘訂單模式的保險上限：打烊後最多再跑幾秒。 */
  overtimeLimitSec?: number;
}

export function simulate(config: ProjectConfig, options: SimulateOptions = {}): SimResult {
  const T = businessSeconds(config);
  const S = config.stations.length;
  const arrivals = options.arrivals ?? generateArrivals(config);
  const overtimeLimit = options.overtimeLimitSec ?? 12 * 3600;

  const events: SimEvent[] = [];
  const log = (e: SimEvent) => events.push(e);
  const orders: OrderRecord[] = [];
  const staffIntervals: StaffInterval[] = [];

  const queue: number[][] = config.stations.map(() => []);
  const blocked: number[][] = config.stations.map(() => []);
  const incoming = new Array(S).fill(0);
  const busyEquip = new Array(S).fill(0);
  const staffBusy = new Map(config.staff.map((p) => [p.id, false]));
  const eligible = config.stations.map((_, j) => eligibleStaff(config, j));

  const eq = new EventQueue();
  let seq = 0;
  let nextArrival = 0;
  const scheduleArrival = () => {
    if (nextArrival < arrivals.length) eq.push({ kind: "arrival", t: arrivals[nextArrival], seq: seq++ });
  };
  scheduleArrival();
  eq.push({ kind: "close", t: T, seq: seq++ });

  const newStep = (): StepRecord => ({ arrive: Infinity, start: Infinity, end: Infinity, depart: Infinity, workSec: 0, staffIds: [], support: false });

  const hasSpace = (j: number) => {
    const cap = config.stations[j].queueCapacity;
    if (j === 0 || !cap) return true;
    return queue[j].length + incoming[j] < cap;
  };

  const depart = (o: number, j: number, t: number) => {
    const order = orders[o];
    order.steps[j].depart = t;
    busyEquip[j]--;
    log({ t, type: "equipment-release", orderId: order.id, station: j });
    if (j === S - 1) {
      order.finish = t;
      log({ t, type: "order-complete", orderId: order.id, station: j });
      return;
    }
    incoming[j + 1]++;
    log({ t, type: "move", orderId: order.id, station: j });
    eq.push({ kind: "moved", t: t + config.stations[j].moveSec, seq: seq++, order: o, station: j + 1 });
  };

  const takeStaff = (j: number, need: number) => {
    const picked: string[] = [];
    let support = false;
    for (const id of eligible[j].home) {
      if (picked.length >= need) break;
      if (!staffBusy.get(id)) picked.push(id);
    }
    for (const id of eligible[j].support) {
      if (picked.length >= need) break;
      if (!staffBusy.get(id)) {
        picked.push(id);
        support = true;
      }
    }
    return picked.length >= need ? { picked, support } : null;
  };

  const dispatch = (j: number, t: number) => {
    let changed = false;
    const st = config.stations[j];
    while (queue[j].length && busyEquip[j] < st.equipment) {
      const staff = takeStaff(j, st.staffPerOrder);
      if (!staff) break;
      const o = queue[j].shift()!;
      const order = orders[o];
      const step = order.steps[j];
      const work = workSeconds(config, o, j);
      step.start = t;
      step.workSec = work;
      step.end = t + work;
      step.staffIds = staff.picked;
      step.support = staff.support;
      busyEquip[j]++;
      for (const id of staff.picked) {
        staffBusy.set(id, true);
        staffIntervals.push({ staffId: id, stationIndex: j, orderId: order.id, start: t, end: t + work, support: !eligible[j].home.includes(id) });
      }
      log({ t, type: "equipment-acquire", orderId: order.id, station: j });
      log({ t, type: "staff-acquire", orderId: order.id, station: j, staffIds: staff.picked });
      log({ t, type: "start", orderId: order.id, station: j });
      eq.push({ kind: "done", t: t + work, seq: seq++, order: o, station: j });
      changed = true;
    }
    return changed;
  };

  /** 放開資源後，下游優先：先讓阻塞的單往下走，再讓各站開工，直到沒有變化。 */
  const relax = (t: number) => {
    for (let guard = 0; guard < 10000; guard++) {
      let changed = false;
      for (let j = S - 2; j >= 0; j--) {
        while (blocked[j].length && hasSpace(j + 1)) {
          const o = blocked[j].shift()!;
          log({ t, type: "unblock", orderId: orders[o].id, station: j });
          depart(o, j, t);
          changed = true;
        }
      }
      for (let j = S - 1; j >= 0; j--) if (dispatch(j, t)) changed = true;
      if (!changed) return;
    }
  };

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
      log({ t, type: "close" });
      if (config.endMode === "stopAtClose") {
        endSec = T;
        break;
      }
      continue;
    }
    if (ev.kind === "arrival") {
      const index = orders.length;
      const order: OrderRecord = { id: orderId(index), index, amount: config.avgTicket, arrival: t, steps: config.stations.map(newStep), finish: null };
      orders.push(order);
      order.steps[0].arrive = t;
      queue[0].push(index);
      log({ t, type: "arrival", orderId: order.id, station: 0 });
      log({ t, type: "queue", orderId: order.id, station: 0 });
      nextArrival++;
      scheduleArrival();
      relax(t);
      continue;
    }
    if (ev.kind === "done") {
      const order = orders[ev.order];
      const j = ev.station;
      const step = order.steps[j];
      for (const id of step.staffIds) staffBusy.set(id, false);
      log({ t, type: "complete-step", orderId: order.id, station: j });
      log({ t, type: "staff-release", orderId: order.id, station: j, staffIds: step.staffIds });
      if (j === S - 1 || (blocked[j].length === 0 && hasSpace(j + 1))) depart(ev.order, j, t);
      else {
        blocked[j].push(ev.order);
        log({ t, type: "block", orderId: order.id, station: j });
      }
      relax(t);
      continue;
    }
    if (ev.kind === "moved") {
      const order = orders[ev.order];
      const j = ev.station;
      incoming[j]--;
      order.steps[j].arrive = t;
      queue[j].push(ev.order);
      log({ t, type: "queue", orderId: order.id, station: j });
      relax(t);
    }
  }

  if (config.endMode === "finishRemaining" && !anomaly) {
    const unfinished = orders.filter((o) => o.finish === null).length;
    const lastFinish = orders.reduce((m, o) => (o.finish !== null ? Math.max(m, o.finish) : m), T);
    endSec = Math.max(T, lastFinish);
    if (unfinished > 0) anomaly = `還有 ${unfinished} 張訂單無法完成：某些工作站沒有可用的人員或設備，請檢查人員配置。`;
  }
  log({ t: endSec, type: "end" });

  return { config, closeSec: T, endSec, orders, staffIntervals, events, anomaly };
}

/**
 * 最大接單量：用同一個工作區、人員與參數，連續 2 小時以固定速度進單，
 * 找出「90% 訂單仍在目標時間內出餐、而且停止進單後積單能在目標時間內清完」的最高每小時單量。
 * 會實際跑多次模擬（二分搜尋），包含人員走路時間，不只是看作業秒數。
 */
import { theoreticalPerHour, percentile } from "./metrics";
import { businessSeconds, prepare, simulate, type Prepared } from "./simulate";
import type { ProjectConfig } from "./types";

export interface CapacityTrial {
  perHour: number;
  p90: number;
  ok: boolean;
}

export interface CapacityResult {
  /** 符合目標的最高每小時單量；0 代表連每小時 1 單都達不到目標 */
  perHour: number;
  /** 只看作業秒數（不含走路）的理論上限 */
  theoretical: number;
  /** 理論上限所在的工作站 */
  limitingStation: number;
  trials: CapacityTrial[];
  windowSec: number;
}

export function testRate(config: ProjectConfig, perHour: number, P: Prepared, windowSec: number): CapacityTrial {
  const n = Math.max(1, Math.round((perHour * windowSec) / 3600));
  const arrivals = Array.from({ length: n }, (_, k) => Math.round(((k + 0.5) * windowSec * 1000) / n) / 1000);
  const r = simulate({ ...config, endMode: "finishRemaining" }, { arrivals, prepared: P, detectCollisions: false, overtimeLimitSec: 4 * 3600 });
  const cycles = r.orders.filter((o) => o.finish !== null).map((o) => o.finish! - o.arrival).sort((a, b) => a - b);
  const p90 = cycles.length === r.orders.length ? percentile(cycles, 90) : Infinity;
  const last = r.orders.reduce((m, o) => Math.max(m, o.finish ?? Infinity), 0);
  const ok = !r.anomaly && p90 <= config.targetSec && last - windowSec <= config.targetSec;
  return { perHour, p90, ok };
}

export function maxOrdersPerHour(config: ProjectConfig, prepared?: Prepared): CapacityResult {
  const P = prepared ?? prepare(config);
  const windowSec = Math.min(2 * 3600, Math.max(1800, businessSeconds(config)));
  let theoretical = Infinity;
  let limitingStation = 0;
  config.stations.forEach((_, j) => {
    const v = theoreticalPerHour(config, j);
    if (v < theoretical) {
      theoretical = v;
      limitingStation = j;
    }
  });
  const trials: CapacityTrial[] = [];
  const run = (rate: number) => {
    const tr = testRate(config, rate, P, windowSec);
    trials.push(tr);
    return tr.ok;
  };
  let hi = Math.max(2, Math.ceil(Number.isFinite(theoretical) ? theoretical * 1.2 : 120));
  let lo = 0;
  if (run(hi)) {
    // 理論上限算得太保守（例如作業時間很短）：往上找
    lo = hi;
    hi = hi * 2;
    while (hi <= 2000 && run(hi)) {
      lo = hi;
      hi *= 2;
    }
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (run(mid)) lo = mid;
    else hi = mid;
  }
  return { perHour: lo, theoretical: Number.isFinite(theoretical) ? theoretical : 0, limitingStation, trials: trials.sort((a, b) => a.perHour - b.perHour), windowSec };
}

/** 客流設定裡，每小時最高的進單量。 */
export function peakHourlyDemand(config: ProjectConfig) {
  let peak = 0;
  for (const d of config.demand) {
    const [sh, sm] = d.start.split(":").map(Number);
    const [eh, em] = d.end.split(":").map(Number);
    const hours = (eh * 60 + em - sh * 60 - sm) / 60;
    if (hours > 0) peak = Math.max(peak, d.orders / hours);
  }
  return peak;
}

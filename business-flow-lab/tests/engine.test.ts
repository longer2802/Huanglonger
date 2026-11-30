import { describe, expect, it } from "vitest";
import { diagnose } from "../src/engine/diagnose";
import { buildReport, buildSeries, financeAt, slotStats, stateAt, theoreticalCapacityPerHour } from "../src/engine/metrics";
import { generateArrivals, simulate } from "../src/engine/simulate";
import { validateConfig } from "../src/engine/validate";
import { duration, int, money, pct } from "../src/lib/time";
import { breakfast, singleStation } from "./helpers";

const H = 3600;

describe("測試1：單張訂單", () => {
  it("五站 15、30、90、25、15 秒，無等待無移動 → 出單 175 秒", () => {
    const r = simulate(breakfast(), { arrivals: [0] });
    expect(r.orders).toHaveLength(1);
    expect(r.orders[0].finish).toBe(175);
    const s = r.orders[0].steps;
    expect(s.map((x) => x.start)).toEqual([0, 15, 45, 135, 160]);
    expect(s.map((x) => x.start - x.arrive)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("測試2：兩張訂單同時抵達", () => {
  const r = simulate(breakfast(), { arrivals: [0, 0] });
  it("不同訂單在不同工作站平行作業", () => {
    const at20 = stateAt(r, 20);
    expect(at20.stations[1].processing.map((p) => p.id)).toEqual(["A001"]);
    expect(at20.stations[0].processing.map((p) => p.id)).toEqual(["A002"]);
  });
  it("同一張訂單依序完成每一站", () => {
    for (const o of r.orders) for (let j = 1; j < o.steps.length; j++) expect(o.steps[j].start).toBeGreaterThanOrEqual(o.steps[j - 1].end);
    expect(r.orders.map((o) => o.finish)).toEqual([175, 265]);
  });
});

describe("測試3：製作站產能瓶頸", () => {
  it("90 秒、單一資源 → 理論產能每小時 40 單；每小時進 60 單，積單持續增加", () => {
    const c = singleStation(90, 1, 1, { openTime: "06:00", closeTime: "09:00", demand: [{ start: "06:00", end: "07:00", orders: 60 }, { start: "07:00", end: "08:00", orders: 60 }, { start: "08:00", end: "09:00", orders: 60 }], endMode: "stopAtClose" });
    expect(theoreticalCapacityPerHour(c, 0)).toBe(40);
    const r = simulate(c);
    const wip = (t: number) => stateAt(r, t).wip;
    expect(wip(1 * H)).toBeLessThan(wip(2 * H));
    expect(wip(2 * H)).toBeLessThan(wip(3 * H));
    const done = stateAt(r, 3 * H).completed;
    expect(done).toBeLessThanOrEqual(120); // 3 小時理論上限 120 單
  });
});

describe("測試4：增加人員", () => {
  it("2 人＋2 組獨立設備 → 理論產能每小時 80 單，每小時 60 單不再積單", () => {
    const c = singleStation(90, 2, 2, { openTime: "06:00", closeTime: "08:00", demand: [{ start: "06:00", end: "07:00", orders: 60 }, { start: "07:00", end: "08:00", orders: 60 }] });
    expect(theoreticalCapacityPerHour(c, 0)).toBe(80);
    const r = simulate(c);
    expect(Math.max(...buildSeries(r).map((p) => p.queues[0]))).toBeLessThanOrEqual(2);
  });
});

describe("測試5：設備限制", () => {
  it("2 人但只有 1 組設備 → 產能仍是每小時 40 單，不是 80", () => {
    const c = singleStation(90, 2, 1);
    expect(theoreticalCapacityPerHour(c, 0)).toBe(40);
    const demand = [{ start: "09:00", end: "10:00", orders: 60 }];
    const two = simulate(singleStation(90, 2, 1, { demand, endMode: "stopAtClose" }));
    const one = simulate(singleStation(90, 1, 1, { demand, endMode: "stopAtClose" }));
    expect(stateAt(two, 3600).completed).toBe(stateAt(one, 3600).completed);
  });
});

describe("測試6：全天營運", () => {
  it("06:00～11:00，進單 20、60、90、40、20 → 總進單 230 單", () => {
    const r = simulate(breakfast());
    expect(r.orders).toHaveLength(230);
    const slots = slotStats(r, r.endSec).filter((s) => s.start < r.closeSec);
    expect(slots.map((s) => s.arrivals)).toEqual([20, 60, 90, 40, 20]);
    const report = buildReport(r);
    console.log("\n【早餐店五站示範・全天模擬】");
    for (const s of slotStats(r, r.endSec)) console.log(`  ${s.label} 進單 ${s.arrivals}、出單 ${s.completions}、時段結束未完成 ${s.wipAtEnd}、平均出單 ${duration(s.avgCycle)}`);
    console.log(`  總接單 ${report.totalOrders}、完成 ${report.completed}、打烊時未完成 ${report.unfinishedAtClose}、額外作業 ${duration(report.overtimeSec)}`);
    console.log(`  平均出單 ${duration(report.avgCycle)}、P90 ${duration(report.p90)}、最大積單 ${report.maxWip}（開店後 ${duration(report.maxWipAt)}）`);
    console.log(`  瓶頸：${report.bottleneckStation}；營業額 ${money(report.finance.revenue)}、營運利益 ${money(report.finance.profit)}（${pct(report.profitRate, 1)}）`);
    for (const s of report.stations) console.log(`  第${s.index + 1}站 ${s.name}：利用率 ${pct(s.utilization)}、平均等待 ${duration(s.avgWait)}、最大積單 ${s.maxQueue}、理論產能 ${int(s.theoreticalPerHour)}/時`);
  });
});

describe("測試7：打烊模式", () => {
  it("完成剩餘訂單：打烊後繼續處理、全部完成、額外作業時間與人事成本正確", () => {
    const r = simulate(breakfast({ endMode: "finishRemaining" }));
    const rep = buildReport(r);
    expect(rep.completed).toBe(230);
    expect(rep.unfinishedFinal).toBe(0);
    expect(rep.unfinishedAtClose).toBeGreaterThan(0);
    expect(rep.overtimeSec).toBeCloseTo(r.endSec - r.closeSec, 6);
    expect(rep.overtimeSec).toBeGreaterThan(0);
    expect(rep.finance.labor).toBeCloseTo((5 * r.endSec * 200) / H, 6);
  });
  it("打烊即停止：停在打烊時間，記錄未完成訂單", () => {
    const r = simulate(breakfast({ endMode: "stopAtClose" }));
    const rep = buildReport(r);
    expect(r.endSec).toBe(r.closeSec);
    expect(rep.unfinishedFinal).toBeGreaterThan(0);
    expect(rep.completed + rep.unfinishedFinal).toBe(230);
    expect(rep.finance.labor).toBeCloseTo(5 * 5 * 200, 6);
  });
});

describe("測試8：人員資源鎖定", () => {
  it("同一位人員不會同時在兩個工作站作業（含機動支援）", () => {
    const c = breakfast({ staffMode: "flex" });
    c.staff = c.staff.map((p) => (p.homeStationId === "s1" || p.homeStationId === "s5" ? { ...p, supportStationIds: ["s2", "s3", "s4"] } : p));
    // 製作站有 2 組設備，機動人員才有設備可以支援（只有 1 組時支援人員派不上用場）
    c.stations[2] = { ...c.stations[2], equipment: 2 };
    const r = simulate(c);
    const byStaff = new Map<string, { start: number; end: number }[]>();
    for (const iv of r.staffIntervals) byStaff.set(iv.staffId, [...(byStaff.get(iv.staffId) ?? []), iv]);
    for (const list of byStaff.values()) {
      list.sort((a, b) => a.start - b.start);
      for (let i = 1; i < list.length; i++) expect(list[i].start).toBeGreaterThanOrEqual(list[i - 1].end);
    }
    expect(r.staffIntervals.some((iv) => iv.support)).toBe(true);
  });
});

describe("測試9：模擬速度", () => {
  it("1 倍速、60 倍速、快速模擬的最終結果完全相同", () => {
    const r = simulate(breakfast());
    const play = (dt: number) => {
      let t = 0;
      while (t < r.endSec) t = Math.min(r.endSec, t + dt);
      return { state: stateAt(r, t), report: buildReport(r) };
    };
    const x1 = play(1);
    const x60 = play(60);
    const fast = { state: stateAt(r, r.endSec), report: buildReport(r) };
    expect(x60).toEqual(x1);
    expect(fast).toEqual(x1);
    expect(simulate(breakfast())).toEqual(r);
  });
});

describe("測試10：資料一致性", () => {
  it("任何時間點：累計接單＝完成＋未完成；未完成＝製作＋等待＋阻塞＋移動", () => {
    const c = breakfast();
    c.stations = c.stations.map((s) => ({ ...s, moveSec: 5 }));
    c.stations[3].queueCapacity = 2;
    const r = simulate(c);
    for (let t = 0; t <= r.endSec; t += 97) {
      const s = stateAt(r, t);
      expect(s.arrived).toBe(s.completed + s.wip);
      expect(s.wip).toBe(s.processing + s.waiting + s.blocked + s.moving);
    }
  });
});

describe("測試11：錯誤參數", () => {
  const errs = (c: ReturnType<typeof breakfast>) => validateConfig(c).errors;
  it("負數秒數", () => {
    const c = breakfast();
    c.stations[0] = { ...c.stations[0], stdSec: -5, minSec: -5 };
    expect(errs(c).some((e) => e.includes("標準作業秒數"))).toBe(true);
  });
  it("零作業容量", () => {
    const c = breakfast();
    c.stations[2] = { ...c.stations[2], equipment: 0 };
    expect(errs(c).some((e) => e.includes("設備"))).toBe(true);
  });
  it("無效營業時間", () => {
    expect(errs(breakfast({ openTime: "11:00", closeTime: "06:00" })).some((e) => e.includes("營業結束時間"))).toBe(true);
  });
  it("人員重複配置、超過總人數", () => {
    const c = breakfast();
    c.staff = [...c.staff, { ...c.staff[0] }];
    const e = errs(c);
    expect(e.some((x) => x.includes("重複"))).toBe(true);
    expect(e.some((x) => x.includes("超過總工作人員數量"))).toBe(true);
  });
  it("正確參數沒有錯誤", () => {
    expect(errs(breakfast())).toEqual([]);
  });
});

describe("測試12：有限等待區", () => {
  it("下游等候區滿時上游阻塞，訂單不遺失、不會同時在兩站", () => {
    const c = breakfast({ endMode: "finishRemaining" });
    c.stations[3] = { ...c.stations[3], stdSec: 100, minSec: 100, maxSec: 100, queueCapacity: 1 };
    const r = simulate(c);
    const rep = buildReport(r);
    expect(rep.stations[2].blockedSec).toBeGreaterThan(0);
    expect(rep.completed).toBe(230);
    expect(Math.max(...buildSeries(r, 10).map((p) => p.queues[3]))).toBeLessThanOrEqual(1);
    for (const o of r.orders) {
      for (let j = 0; j < o.steps.length; j++) {
        const s = o.steps[j];
        expect(s.arrive).toBeLessThanOrEqual(s.start);
        expect(s.start).toBeLessThan(s.end);
        expect(s.end).toBeLessThanOrEqual(s.depart);
        if (j + 1 < o.steps.length) expect(s.depart).toBeLessThanOrEqual(o.steps[j + 1].arrive);
      }
    }
  });
});

describe("測試13：財務數據", () => {
  it("單張訂單：營業額、原料成本、人事成本、固定成本與營運利益", () => {
    const r = simulate(breakfast(), { arrivals: [0] });
    const mid = financeAt(r, H);
    expect(mid).toMatchObject({ revenue: 100, material: 40, labor: 1000, fixed: 100 });
    expect(mid.profit).toBeCloseTo(100 - 40 - 1000 - 100, 6);
    const end = financeAt(r, r.endSec);
    expect(end).toMatchObject({ revenue: 100, material: 40, labor: 5000, fixed: 500 });
    expect(end.profit).toBe(-5440);
  });
  it("原料成本在訂單進入原料站時認列（還沒完成的單也算）", () => {
    const r = simulate(breakfast(), { arrivals: [0] });
    expect(financeAt(r, 14).material).toBe(0);
    expect(financeAt(r, 15)).toMatchObject({ material: 40, revenue: 0 });
  });
});

describe("測試14：可重現性", () => {
  it("相同種子與參數 → 相同訂單序列與結果；不同種子 → 不同", () => {
    const c = breakfast({ arrivalMode: "random", timeVariation: "triangular" });
    c.stations = c.stations.map((s) => ({ ...s, minSec: Math.round(s.stdSec * 0.7), maxSec: Math.round(s.stdSec * 1.5) }));
    const a = simulate(c);
    const b = simulate(structuredClone(c));
    expect(generateArrivals(c)).toEqual(generateArrivals(structuredClone(c)));
    expect(a.orders).toEqual(b.orders);
    expect(buildReport(a)).toEqual(buildReport(b));
    const d = simulate({ ...c, seed: c.seed + 1 });
    expect(d.orders.map((o) => o.arrival)).not.toEqual(a.orders.map((o) => o.arrival));
  });
  it("調整人員不會改變訂單序列（方案比較的基礎）", () => {
    const c = breakfast({ arrivalMode: "random" });
    const more = structuredClone(c);
    more.stations[2].equipment = 2;
    more.staff.push({ id: "P06", name: "加派製作", homeStationId: "s3", supportStationIds: [] });
    more.totalStaff = 6;
    expect(simulate(more).orders.map((o) => o.arrival)).toEqual(simulate(c).orders.map((o) => o.arrival));
  });
});

describe("自動營運診斷", () => {
  it("早餐店示範：找出餐點製作站是產能瓶頸，並附數據", () => {
    const r = simulate(breakfast());
    const f = diagnose(r, buildReport(r));
    const b = f.find((x) => x.title.includes("產能瓶頸"));
    expect(b?.station).toBe(2);
    expect(b?.evidence.length).toBeGreaterThan(0);
  });
});

/** 產出早餐店範例全天數據與改善方案比較：npx vite-node scripts/breakfast-report.ts */
import { diagnose } from "../src/engine/diagnose";
import { buildReport, slotStats } from "../src/engine/metrics";
import { preset } from "../src/engine/presets";
import { simulate } from "../src/engine/simulate";
import type { ProjectConfig } from "../src/engine/types";
import { duration, money, pct } from "../src/lib/time";

function run(label: string, c: ProjectConfig) {
  const r = simulate(c);
  const rep = buildReport(r);
  console.log(`\n=== ${label} ===`);
  console.log(`總訂單 ${rep.totalOrders}｜完成 ${rep.completed}｜打烊時未完成 ${rep.unfinishedAtClose}｜打烊後延長 ${duration(rep.overtimeSec)}`);
  console.log(`平均出單 ${duration(rep.avgCycle)}｜P50 ${duration(rep.p50)}｜P90 ${duration(rep.p90)}｜P95 ${duration(rep.p95)}｜最短 ${duration(rep.minCycle)}｜最長 ${duration(rep.maxCycle)}｜目標內 ${pct(rep.onTargetRate)}`);
  console.log(`最大積單 ${rep.maxWip}｜最忙 ${rep.busiestStation}｜瓶頸 ${rep.bottleneckStation}｜人員利用率 ${pct(rep.staffUtilization)}`);
  const f = rep.finance;
  console.log(`營業額 ${money(f.revenue)}｜原物料 ${money(f.material)}｜人事 ${money(f.labor)}｜固定 ${money(f.fixed)}｜利益 ${money(f.profit)}（${pct(rep.profitRate, 1)}）`);
  for (const s of rep.stations) console.log(`  ${s.index + 1}.${s.name}：完成 ${s.processed}｜平均等待 ${duration(s.avgWait)}｜最大排隊 ${s.maxQueue}｜利用率 ${pct(s.utilization)}｜理論 ${Math.floor(s.theoreticalPerHour)}/時`);
  for (const s of slotStats(r, r.endSec)) console.log(`  ${s.label}：進 ${s.arrivals} 出 ${s.completions}`);
  for (const x of diagnose(r, rep)) console.log(`  [${x.level}] ${x.title}｜${x.evidence.join("；")}`);
}

const a = preset("breakfast");
run("方案A（原始）", a);
const b: ProjectConfig = structuredClone(a);
b.totalStaff = 6;
b.stations[2].equipment = 2;
b.staff.push({ id: "P06", name: "員工6", homeStationId: b.stations[2].id, supportStationIds: [] });
run("方案B（餐點製作 +1 人 +1 設備）", b);

/** 印出示範店全天結果與最大接單量：npx vite-node scripts/demo-report.ts */
import { maxOrdersPerHour, peakHourlyDemand } from "../src/engine/capacity";
import { diagnose } from "../src/engine/diagnose";
import { buildReport } from "../src/engine/metrics";
import { preset } from "../src/engine/presets";
import { prepare, simulate } from "../src/engine/simulate";
import type { ProjectConfig } from "../src/engine/types";
import { validateConfig } from "../src/engine/validate";
import { duration } from "../src/lib/time";

export function run(label: string, c: ProjectConfig) {
  const v = validateConfig(c);
  if (v.errors.length) throw new Error(v.errors.join("\n"));
  const t0 = performance.now();
  const P = prepare(c);
  const r = simulate(c, { prepared: P });
  const t1 = performance.now();
  const rep = buildReport(r);
  const cap = maxOrdersPerHour(c, P);
  const t2 = performance.now();
  console.log(`\n=== ${label} ===（模擬 ${(t1 - t0).toFixed(0)}ms、產能測試 ${(t2 - t1).toFixed(0)}ms，${cap.trials.length} 次）`);
  console.log(`順暢度 ${rep.smoothness.score}（${rep.smoothness.grade}）｜${rep.smoothness.parts.map((p) => `${p.label} ${Math.round(p.value * 100)}%`).join("、")}`);
  console.log(`最大接單量 每小時 ${cap.perHour} 單（理論 ${cap.theoretical.toFixed(1)}，限制站 ${c.stations[cap.limitingStation].name}）｜尖峰需求 ${peakHourlyDemand(c)}`);
  console.log(`總單 ${rep.totalOrders} 完成 ${rep.completed}｜打烊未完成 ${rep.unfinishedAtClose}｜延長 ${duration(rep.overtimeSec)}｜平均 ${duration(rep.avgCycle)} P90 ${duration(rep.p90)}｜準時 ${Math.round(rep.onTargetRate * 100)}%｜最大積單 ${rep.maxWip}`);
  console.log(`碰撞 ${rep.collisions}｜擦身 ${rep.nearMisses}｜總步行 ${rep.walkM.toFixed(0)} m`);
  for (const ch of rep.channels) console.log(`  ${ch.channel}: ${ch.orders} 單，平均 ${duration(ch.avgCycle)}，P90 ${duration(ch.p90)}`);
  for (const s of rep.stations) console.log(`  ${s.index + 1}.${s.name}：機具 ${s.items}｜處理 ${s.processed}｜平均等 ${duration(s.avgWait)}｜最大排隊 ${s.maxQueue}｜使用率 ${Math.round(s.utilization * 100)}%｜理論 ${Math.floor(s.theoreticalPerHour)}/時`);
  for (const s of rep.staff) console.log(`  ${s.id} ${s.name}：作業 ${duration(s.workSec)}｜走 ${duration(s.walkSec)} ${s.walkM.toFixed(0)}m｜碰撞 ${s.collisions}`);
  for (const f of diagnose(r, rep, cap)) console.log(`  [${f.level}] ${f.title}｜${f.evidence.join("；")}`);
  return { r, rep, cap };
}

const a = preset();
run("方案A（示範店）", a);

// 方案B：餐點製作多一台煎台＋一位廚師
const b: ProjectConfig = structuredClone(a);
b.layout.items.push({ id: "i-griddle2", type: "griddle", name: "煎台2", w: 90, d: 70, x: 540, y: 0, rot: 0, stationId: "s3" });
b.staff.push({ id: "P07", name: "廚師C", homeStationId: "s3", supportStationIds: [] });
run("方案B（餐點製作 +1 煎台 +1 廚師）", b);

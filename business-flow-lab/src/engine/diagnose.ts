/**
 * 規則式診斷（不使用 AI）：每一條都附上模擬數據當證據。
 */
import { duration } from "../lib/time";
import type { CapacityResult } from "./capacity";
import { peakHourlyDemand } from "./capacity";
import { SOURCE_LABELS, nearestItemName, type Report } from "./metrics";
import type { SimResult } from "./types";

export type FindingLevel = "critical" | "warning" | "info" | "good";

export interface Finding {
  level: FindingLevel;
  title: string;
  evidence: string[];
  suggestions: string[];
}

export function diagnose(result: SimResult, report: Report, capacity: CapacityResult | null): Finding[] {
  const c = result.config;
  const out: Finding[] = [];
  const peak = peakHourlyDemand(c);

  if (capacity && capacity.perHour < peak) {
    out.push({
      level: "critical",
      title: "尖峰單量超過最大接單量",
      evidence: [`最大接單量每小時 ${capacity.perHour} 單（90% 在 ${duration(c.targetSec)} 內出餐）`, `客流設定的尖峰是每小時 ${Math.round(peak)} 單`],
      suggestions: [`先處理瓶頸站「${c.stations[capacity.limitingStation].name}」：在工作區多放一台機具並配人，或縮短作業時間`],
    });
  }

  for (const s of report.stations) {
    if (s.utilization >= 0.85 && s.maxQueue >= c.stations[s.index].alertQueue) {
      const st = c.stations[s.index];
      out.push({
        level: "critical",
        title: `第 ${s.index + 1} 站「${st.name}」是瓶頸`,
        evidence: [`機具使用率 ${Math.round(s.utilization * 100)}%`, `最多 ${s.maxQueue} 張單在排隊（警戒 ${st.alertQueue}），平均等 ${duration(s.avgWait)}`, `這站 ${s.items} 台機具、${s.servers} 人可同時作業，每小時最多約 ${Math.floor(s.theoreticalPerHour)} 單`],
        suggestions: s.servers < s.items ? ["機具比可作業的人多：先增加這站人員或讓其他人支援"] : ["在工作區增加一台這站的機具並配一位人員", "或縮短這站的作業時間（預先備料、簡化流程）"],
      });
    }
  }

  if (report.collisions + report.nearMisses > 0) {
    const spots = new Map<string, number>();
    for (const x of result.collisions) {
      const name = nearestItemName(c, x.at);
      spots.set(name, (spots.get(name) ?? 0) + 1);
    }
    const top = [...spots.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    const per100 = (report.collisions / Math.max(1, report.totalOrders)) * 100;
    out.push({
      level: report.collisions === 0 ? "info" : per100 >= 3 ? "critical" : "warning",
      title: "人員動線有碰撞風險",
      evidence: [`碰撞 ${report.collisions} 次、擦身 ${report.nearMisses} 次（碰撞＝側身也會撞到；擦身＝需要側身讓路）`, `最常發生在：${top.map(([n, k]) => `「${n}」附近 ${k} 次`).join("、")}`],
      suggestions: ["把熱點附近的走道拉寬到 120 公分以上（兩人可錯身）", "調整機具位置，讓端餐路線不要穿過別人的工作站位", "相鄰兩站盡量並排，縮短端餐距離"],
    });
  }

  const walkers = report.staff.filter((s) => s.walkSec > 0 && s.walkSec / Math.max(1, s.workSec + s.walkSec) >= 0.25);
  if (walkers.length) {
    out.push({
      level: "warning",
      title: "部分人員走路時間偏多",
      evidence: walkers.map((s) => `${s.id} ${s.name}：走了 ${s.walkM.toFixed(0)} 公尺、${duration(s.walkSec)}，佔忙碌時間 ${Math.round((s.walkSec / (s.workSec + s.walkSec)) * 100)}%`),
      suggestions: ["把前後兩站的機具放近一點", "內用送餐距離長時，考慮出餐檯靠近用餐區"],
    });
  }

  // 打烊前最後幾分鐘進來的單本來就需要一點時間，延長超過目標出餐時間才提出
  if (report.unfinishedAtClose > 0 && report.overtimeSec > c.targetSec) {
    const minor = report.overtimeSec <= 2 * c.targetSec;
    out.push({
      level: minor ? "warning" : "critical",
      title: "打烊時還有訂單沒做完",
      evidence: [`打烊時未完成 ${report.unfinishedAtClose} 單（共 ${report.totalOrders} 單）`, report.overtimeSec > 0 ? `需要延長 ${duration(report.overtimeSec)} 才做完` : "選擇「打烊即停止」，這些單無法出餐"],
      suggestions: ["先處理上面的瓶頸站，再重新模擬"],
    });
  }

  // 特殊狀況：爆單、網路湧入的那一批單出得怎樣
  for (const ev of c.events ?? []) {
    const os = result.orders.filter((o) => o.eventId === ev.id);
    if (!os.length) continue;
    const cyc = os.filter((o) => o.finish !== null).map((o) => o.finish! - o.arrival).sort((a, b) => a - b);
    const p90 = cyc.length ? cyc[Math.min(cyc.length - 1, Math.ceil(cyc.length * 0.9) - 1)] : Infinity;
    const last = Math.max(...os.map((o) => o.finish ?? Infinity));
    const label = `${ev.time} ${ev.kind === "rush" ? "現場爆單" : "網路訂單湧入"} ${os.length} 單${ev.spreadMin ? `（${ev.spreadMin} 分鐘內）` : "（同時）"}`;
    const ok = p90 <= c.targetSec;
    out.push({
      level: ok ? "good" : p90 <= c.targetSec * 2 ? "warning" : "critical",
      title: ok ? `${label}：撐得住` : `${label}：出餐跟不上`,
      evidence: [`這批單 90% 在 ${duration(p90)} 內出餐（目標 ${duration(c.targetSec)}）`, `最後一張在湧入後 ${duration(last - os[0].arrival)} 才出完`],
      suggestions: ok ? [] : ["在這個時段前先備料、或安排附屬工作站的人員來支援瓶頸站", "網路訂單可以在平台上設定每 15 分鐘的接單上限，避免一次湧入"],
    });
  }

  // 進單方式：線上與前日預訂單是不是在取餐前做好、會不會太早做好
  for (const s of report.sources) {
    if (s.kind === "walkin" || !s.completed) continue;
    const label = SOURCE_LABELS[s.kind];
    const field = `${label}的「取餐前幾分鐘開始做」`;
    if (s.onTimeRate < 0.9) {
      out.push({
        level: s.onTimeRate < 0.7 ? "critical" : "warning",
        title: `${label}常常來不及在取餐前做好`,
        evidence: [`${s.orders} 張${label}，只有 ${Math.round(s.onTimeRate * 100)}% 在取餐時間前做好`, `目前取餐前 ${s.leadMin} 分鐘開始做；平均${s.avgSlackSec >= 0 ? `提早 ${duration(s.avgSlackSec)}` : `晚 ${duration(-s.avgSlackSec)}`}做好`],
        suggestions: [`把${field}提早到 ${s.leadMin + Math.max(5, Math.ceil(-Math.min(0, s.avgSlackSec) / 60 / 5) * 5)} 分鐘左右，再跑一次`, "或在線上平台拉長預估取餐時間、設定每 15 分鐘接單上限"],
      });
    } else if (s.tooEarlyRate >= 0.3 && s.avgSlackSec > 600) {
      const better = Math.max(0, s.leadMin - Math.floor(s.avgSlackSec / 60 / 5) * 5);
      out.push({
        level: "info",
        title: `${label}做好得太早，餐點會放涼`,
        evidence: [`平均在取餐前 ${duration(s.avgSlackSec)} 就做好，${Math.round(s.tooEarlyRate * 100)}% 提早超過 10 分鐘`, `目前取餐前 ${s.leadMin} 分鐘開始做`],
        suggestions: [`可以把${field}縮短到約 ${better} 分鐘，讓出廚房給現場單`],
      });
    }
  }

  // 品項大類：哪一類品項的單最容易卡
  const overallLate = 1 - report.onTargetRate;
  const slowItems = report.items
    .filter((it) => it.orders > 0 && (it.lateRate >= 0.2 || it.p90 > c.targetSec) && it.lateRate >= overallLate + 0.05)
    .sort((a, b) => b.lateRate - a.lateRate || b.avgCycle - a.avgCycle)
    .slice(0, 2);
  for (const it of slowItems) {
    const st = it.slowStation;
    const making = st ? it.makeStations.includes(st.index) : false;
    const suggestions: string[] = [];
    if (st && making) {
      suggestions.push(`在「${st.name}」多放一台機具並配人，或把其他人的附屬工作站設成「${st.name}」來支援`);
      if (it.batchSize <= 1) suggestions.push(`如果${it.name}可以一次做好幾份（例如煎台一次煎 2～4 份），把「單批份數」調高`);
      else suggestions.push(`目前每批 ${it.batchSize} 份、有 ${Math.round(it.batchedRate * 100)}% 的單有湊批；機具夠大的話可以再調高單批份數`);
      suggestions.push(`縮短${it.name}的製作秒數：尖峰前先備好半成品或醬料`);
    } else if (st) {
      suggestions.push(`卡在「${st.name}」（不是${it.name}的製作站）：先增加那一站的人力或機具`);
      suggestions.push("或讓前一站／後一站的人員把它設為附屬工作站來分擔");
    }
    out.push({
      level: it.lateRate >= 0.5 ? "critical" : "warning",
      title: `「${it.name}」的單最容易卡${st ? `，主要卡在「${st.name}」` : ""}`,
      evidence: [
        `含${it.name}的單 ${it.orders} 張（佔 ${Math.round(it.share * 100)}%，共 ${it.portions} 份），平均 ${duration(it.avgCycle)} 出餐、90% 在 ${duration(it.p90)} 內`,
        `超過目標時間的比例 ${Math.round(it.lateRate * 100)}%（全部單是 ${Math.round(overallLate * 100)}%）`,
        ...(st ? [`在「${st.name}」平均排隊 ${duration(st.avgWait)}；${it.name}在製作站平均做 ${duration(it.avgMake)}`] : []),
      ],
      suggestions,
    });
  }

  if (report.p90 > c.targetSec) {
    out.push({
      level: "warning",
      title: "出餐時間超過目標",
      evidence: [`90% 的訂單在 ${duration(report.p90)} 內出餐，目標 ${duration(c.targetSec)}`, `目標內出餐比例 ${Math.round(report.onTargetRate * 100)}%`],
      suggestions: ["先看哪一站排隊最多，從那站下手"],
    });
  }

  if (!out.length) out.push({ level: "good", title: "流程順暢", evidence: [`順暢度 ${report.smoothness.score} 分`, `90% 的訂單在 ${duration(report.p90)} 內出餐，沒有碰撞`], suggestions: [] });
  return out;
}

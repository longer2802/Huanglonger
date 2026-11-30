/**
 * 自動營運診斷：不使用 AI，依模擬數據套規則判斷。
 * 每一條建議都附上判斷用的數據；改善效果必須重新模擬才能確認。
 */
import { clockToSec, duration, int, pct } from "../lib/time";
import { effectiveServers } from "./metrics";
import type { Report } from "./metrics";
import { eligibleStaff } from "./simulate";
import type { SimResult } from "./types";

export type FindingLevel = "critical" | "warning" | "info" | "good";

export interface Finding {
  level: FindingLevel;
  station: number | null;
  title: string;
  evidence: string[];
  suggestions: string[];
}

/** 客流設定裡，每小時最高的進單量。 */
export function peakHourlyDemand(result: SimResult) {
  let peak = 0;
  for (const d of result.config.demand) {
    const hours = (clockToSec(d.end) - clockToSec(d.start)) / 3600;
    if (hours > 0) peak = Math.max(peak, d.orders / hours);
  }
  return peak;
}

export function diagnose(result: SimResult, report: Report): Finding[] {
  const c = result.config;
  const out: Finding[] = [];
  const peak = peakHourlyDemand(result);
  const S = c.stations.length;
  const flagged = new Set<number>();

  if (report.anomaly) out.push({ level: "critical", station: null, title: "流程無法清空", evidence: [report.anomaly], suggestions: ["增加工作站人員", "增加獨立作業設備"] });

  report.stations.forEach((s, j) => {
    const st = c.stations[j];
    const el = eligibleStaff(c, j);
    const staffCap = Math.floor((el.home.length + el.support.length) / st.staffPerOrder);
    const queueBuilds = s.maxQueue >= st.alertQueue || s.avgWait > 2 * st.stdSec;
    if (s.utilization >= 0.85 && queueBuilds) {
      flagged.add(j);
      const suggestions: string[] = [];
      if (st.equipment < staffCap) suggestions.push(`增加獨立作業設備（目前 ${st.equipment} 組，人員足夠同時做 ${staffCap} 筆）`);
      else if (staffCap < st.equipment) suggestions.push(`增加工作站人員或機動支援（目前人員只夠同時做 ${staffCap} 筆，設備有 ${st.equipment} 組）`);
      else suggestions.push(`同時增加人員與設備（目前 ${st.equipment} 組設備、${el.home.length + el.support.length} 位可用人員）`);
      suggestions.push(`縮短標準作業秒數（目前 ${st.stdSec} 秒）`, "拆分工作站，把這站的工作分給兩站做");
      out.push({
        level: s.maxQueue >= st.alertQueue * 2 || peak > s.theoreticalPerHour ? "critical" : "warning",
        station: j,
        title: `第 ${j + 1} 站「${st.name}」是產能瓶頸`,
        evidence: [
          `工作利用率 ${pct(s.utilization)}（85% 以上）`,
          `最大積單 ${int(s.maxQueue)} 單（警戒值 ${st.alertQueue}），發生在營業開始後 ${duration(s.maxQueueAt)}`,
          `平均等待 ${duration(s.avgWait)}`,
          `理論產能每小時 ${int(s.theoreticalPerHour)} 單；尖峰進單每小時 ${int(peak)} 單`,
        ],
        suggestions,
      });
    }
    if (s.utilization >= 0.7 && Math.floor(el.home.length / st.staffPerOrder) > st.equipment) {
      out.push({
        level: "warning",
        station: j,
        title: `第 ${j + 1} 站「${st.name}」受設備限制`,
        evidence: [`固定人員 ${el.home.length} 人，但設備只有 ${st.equipment} 組，同時最多做 ${effectiveServers(c, j)} 筆`, `工作利用率 ${pct(s.utilization)}`],
        suggestions: ["優先檢查設備限制：增加獨立作業設備，人員才能發揮產能", "或把多出來的人員重新分配到其他工作站"],
      });
    }
    if (j < S - 1 && s.blockedSec >= Math.max(300, 0.05 * result.endSec)) {
      out.push({
        level: "warning",
        station: j,
        title: `第 ${j + 1} 站被下游第 ${j + 2} 站阻塞`,
        evidence: [`累計阻塞 ${duration(s.blockedSec)}：做完的訂單送不出去，佔住這站的設備`, `第 ${j + 2} 站等候區容量 ${c.stations[j + 1].queueCapacity || "不限"}`],
        suggestions: [`增加第 ${j + 2} 站的等待緩衝區`, `提升第 ${j + 2} 站的產能（人員或設備）`],
      });
    }
  });

  report.stations.forEach((s, j) => {
    if (j === 0 || flagged.has(j)) return;
    const up = report.stations[j - 1];
    const upSt = c.stations[j - 1];
    if (s.utilization < 0.5 && (flagged.has(j - 1) || up.maxQueue >= upSt.alertQueue)) {
      out.push({
        level: "info",
        station: j,
        title: `第 ${j + 1} 站「${c.stations[j].name}」上游供應不足`,
        evidence: [`這站利用率只有 ${pct(s.utilization)}`, `上游第 ${j} 站最大積單 ${int(up.maxQueue)} 單、利用率 ${pct(up.utilization)}`],
        suggestions: [`重新分配人員：讓這站人員以機動支援第 ${j} 站`, "增加機動支援", "考慮合併工作站"],
      });
    }
  });

  if (report.unfinishedAtClose > 0) {
    // 只差幾單、幾分鐘就能收完，算「注意」；大量積單才算「嚴重」
    const minor = report.unfinishedAtClose <= Math.max(1, report.totalOrders * 0.02) && report.overtimeSec > 0 && report.overtimeSec <= 15 * 60;
    out.push({
      level: minor ? "warning" : "critical",
      station: null,
      title: "打烊時還有訂單沒做完",
      evidence: [`打烊時未完成 ${report.unfinishedAtClose} 單（總接單 ${report.totalOrders} 單）`, report.overtimeSec > 0 ? `完成剩餘訂單需要額外 ${duration(report.overtimeSec)}` : "選擇「打烊即停止」，這些訂單無法出單"],
      suggestions: ["先處理上面標示的瓶頸站，再重新模擬"],
    });
  }
  if (Number.isFinite(report.p90) && report.p90 > c.targetSec) {
    out.push({
      level: "warning",
      station: null,
      title: "出單時間超過目標",
      evidence: [`P90 出單時間 ${duration(report.p90)}，目標 ${duration(c.targetSec)}`, `目標時間內完成率 ${pct(report.onTargetRate)}`],
      suggestions: ["處理瓶頸站後重新模擬，確認出單時間是否回到目標內"],
    });
  }
  if (report.staffUtilization < 0.4 && report.totalOrders > 0) {
    out.push({
      level: "info",
      station: null,
      title: "整體人力偏多",
      evidence: [`整體人員利用率 ${pct(report.staffUtilization)}`],
      suggestions: ["考慮合併工作站或減少人力，再重新模擬確認出單時間不會變差"],
    });
  }
  if (!out.length) out.push({ level: "good", station: null, title: "流程順暢", evidence: [`平均出單時間 ${duration(report.avgCycle)}，最大積單 ${int(report.maxWip)} 單`], suggestions: [] });
  const order: Record<FindingLevel, number> = { critical: 0, warning: 1, info: 2, good: 3 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

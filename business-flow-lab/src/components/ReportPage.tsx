/**
 * 03 全天營運分析報表：結果、診斷（含數據證據）、方案比較、CSV 匯出、列印。
 */
import { AlertTriangle, CheckCircle2, Copy, Download, Info, Lightbulb, Printer, XCircle } from "lucide-react";
import type { Finding } from "../engine/diagnose";
import type { Finance, Report, RunSummary, SeriesPoint } from "../engine/metrics";
import type { SimResult } from "../engine/types";
import { csvEscape, downloadText, type Project } from "../lib/store";
import { duration, int, money, pct, simClock } from "../lib/time";
import Charts from "./Charts";
import { Section, Stat } from "./ui";

interface Props {
  result: SimResult;
  report: Report;
  findings: Finding[];
  series: SeriesPoint[];
  financeSeries: (Finance & { t: number })[];
  project: Project;
  activeScenarioId: string;
  onDuplicate: () => void;
  onSelectScenario: (id: string) => void;
}

const LEVEL = {
  critical: { icon: XCircle, cls: "border-red-200 bg-red-50 text-red-800", label: "嚴重" },
  warning: { icon: AlertTriangle, cls: "border-amber-200 bg-amber-50 text-amber-800", label: "注意" },
  info: { icon: Info, cls: "border-sky-200 bg-sky-50 text-sky-800", label: "提醒" },
  good: { icon: CheckCircle2, cls: "border-forest-200 bg-forest-50 text-forest-800", label: "良好" },
} as const;

export default function ReportPage({ result, report: r, findings, series, financeSeries, project, activeScenarioId, onDuplicate, onSelectScenario }: Props) {
  const c = result.config;
  const f = r.finance;
  const fileBase = `business-flow-${new Date().toISOString().slice(0, 10)}`;

  const exportOrders = () => {
    const head = ["訂單編號", "金額", "進單時間", "完成時間", "出單時間(秒)", ...c.stations.flatMap((s, j) => [`${j + 1}.${s.name} 開始`, `${j + 1}.${s.name} 等待(秒)`, `${j + 1}.${s.name} 作業(秒)`, `${j + 1}.${s.name} 人員`])];
    const rows = result.orders.map((o) => [
      o.id,
      o.amount,
      simClock(c.openTime, o.arrival, true),
      o.finish !== null ? simClock(c.openTime, o.finish, true) : "未完成",
      o.finish !== null ? Math.round(o.finish - o.arrival) : "",
      ...o.steps.flatMap((s) => (Number.isFinite(s.start) ? [simClock(c.openTime, s.start, true), Math.round(s.start - s.arrive), Math.round(s.workSec), s.staffIds.join(" ")] : ["", "", "", ""])),
    ]);
    downloadText(`${fileBase}-orders.csv`, "﻿" + [head, ...rows].map((row) => row.map(csvEscape).join(",")).join("\n"), "text/csv");
  };

  const exportReport = () => {
    const lines: unknown[][] = [
      ["項目", "數值"],
      ["專案", c.name],
      ["營業時間", r.businessHours],
      ["總訂單", r.totalOrders],
      ["完成訂單", r.completed],
      ["打烊時未完成", r.unfinishedAtClose],
      ["打烊後延長(秒)", Math.round(r.overtimeSec)],
      ["平均出單(秒)", Math.round(r.avgCycle)],
      ["P50(秒)", Math.round(r.p50)],
      ["P90(秒)", Math.round(r.p90)],
      ["P95(秒)", Math.round(r.p95)],
      ["目標內達成率", pct(r.onTargetRate, 1)],
      ["最大積單", r.maxWip],
      ["最忙工作站", r.busiestStation],
      ["瓶頸工作站", r.bottleneckStation],
      ["營業額", Math.round(f.revenue)],
      ["原物料成本", Math.round(f.material)],
      ["人事成本", Math.round(f.labor)],
      ["固定成本", Math.round(f.fixed)],
      ["營運利益", Math.round(f.profit)],
      [],
      ["工作站", "完成", "平均等待(秒)", "最大排隊", "利用率", "理論產能/時", "實際產能/時", "阻塞(秒)"],
      ...r.stations.map((s) => [`${s.index + 1}.${s.name}`, s.processed, Math.round(s.avgWait || 0), s.maxQueue, pct(s.utilization, 1), Math.floor(s.theoreticalPerHour), s.actualPerHour.toFixed(1), Math.round(s.blockedSec)]),
      [],
      ["人員", "崗位", "忙碌(秒)", "閒置(秒)", "支援(秒)", "利用率"],
      ...r.staff.map((s) => [`${s.id} ${s.name}`, s.home, Math.round(s.busySec), Math.round(s.idleSec), Math.round(s.supportSec), pct(s.utilization, 1)]),
      [],
      ["診斷", "證據", "建議"],
      ...findings.map((x) => [x.title, x.evidence.join("；"), x.suggestions.join("；")]),
    ];
    downloadText(`${fileBase}-report.csv`, "﻿" + lines.map((row) => row.map(csvEscape).join(",")).join("\n"), "text/csv");
  };

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={onDuplicate}>
          <Copy size={16} /> 複製目前方案並調整參數
        </button>
        <button className="btn btn-ghost" onClick={exportReport}>
          <Download size={16} /> 匯出報表 CSV
        </button>
        <button className="btn btn-ghost" onClick={exportOrders}>
          <Download size={16} /> 匯出訂單明細 CSV
        </button>
        <button className="btn btn-ghost" onClick={() => window.print()}>
          <Printer size={16} /> 列印／存成 PDF
        </button>
      </div>

      {r.anomaly ? <div className="card border-red-300 bg-red-50 text-sm text-red-700">⚠ {r.anomaly}</div> : null}

      <Section title={`全天營運結果｜${c.name}`}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          <Stat label="營業時間" value={<span className="text-base">{r.businessHours}</span>} />
          <Stat label="總訂單" value={`${int(r.totalOrders)} 單`} />
          <Stat label="完成訂單" value={`${int(r.completed)} 單`} tone="good" />
          <Stat label="打烊時未完成" value={`${int(r.unfinishedAtClose)} 單`} tone={r.unfinishedAtClose ? "bad" : "good"} />
          <Stat label="打烊後延長" value={r.overtimeSec > 0 ? duration(r.overtimeSec) : "無"} tone={r.overtimeSec > 0 ? "warn" : "good"} />
          <Stat label="最大積單" value={`${r.maxWip} 單`} sub={r.maxWip ? `於 ${simClock(c.openTime, r.maxWipAt)}` : undefined} />
          <Stat label="平均出單時間" value={duration(r.avgCycle)} tone={r.avgCycle > c.targetSec ? "bad" : "good"} sub={`目標 ${duration(c.targetSec)}`} />
          <Stat label="P50／P90" value={<span className="text-base">{duration(r.p50)}／{duration(r.p90)}</span>} />
          <Stat label="P95" value={duration(r.p95)} />
          <Stat label="最短／最長" value={<span className="text-base">{duration(r.minCycle)}／{duration(r.maxCycle)}</span>} />
          <Stat label="目標內出單" value={pct(r.onTargetRate)} tone={r.onTargetRate >= 0.9 ? "good" : "warn"} />
          <Stat label="人員平均利用率" value={pct(r.staffUtilization)} />
          <Stat label="最忙工作站" value={<span className="text-base">{r.busiestStation}</span>} />
          <Stat label="瓶頸工作站" value={<span className="text-base">{r.bottleneckStation}</span>} tone="bad" sub="理論產能最低" />
          <Stat label="營業額" value={money(f.revenue)} tone="good" />
          <Stat label="原物料成本" value={money(f.material)} />
          <Stat label="人事成本" value={money(f.labor)} />
          <Stat label="固定成本" value={money(f.fixed)} />
          <Stat label="營運利益" value={money(f.profit)} tone={f.profit >= 0 ? "good" : "bad"} sub={`利益率 ${pct(r.profitRate, 1)}`} />
          <Stat label="每單利益" value={Number.isFinite(f.profitPerOrder) ? money(f.profitPerOrder) : "—"} />
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          財務口徑：營業額只計已出單；原物料在訂單到達「{c.stations.find((s) => s.id === c.materialStationId)?.name ?? "—"}」時計入；人事成本＝{c.totalStaff} 人 × 全部營業時數（含打烊後延長）× 時薪 {money(c.hourlyWage)}；固定成本每天 {money(c.fixedDailyCost)}。
        </p>
      </Section>

      <Section title="營運診斷與改善建議" icon={<Lightbulb size={18} />}>
        <p className="mb-3 text-xs text-slate-500">以下為依模擬數據套用固定規則產生的判斷（不使用 AI），每一條都附上數據證據。</p>
        <div className="space-y-3">
          {findings.map((x, i) => {
            const L = LEVEL[x.level];
            const Icon = L.icon;
            return (
              <div key={i} className={`rounded-xl border p-3 ${L.cls}`}>
                <div className="flex items-center gap-2 font-bold">
                  <Icon size={18} /> <span className="chip bg-white/70">{L.label}</span> {x.title}
                </div>
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
                  {x.evidence.map((e, k) => (
                    <li key={k}>{e}</li>
                  ))}
                </ul>
                {x.suggestions.length ? (
                  <div className="mt-2 text-sm text-slate-700">
                    <b>建議：</b>
                    {x.suggestions.join("；")}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="工作站與人員明細">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-xs">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="py-1">工作站</th>
                <th className="text-right">完成</th>
                <th className="text-right">平均等待</th>
                <th className="text-right">最大排隊</th>
                <th className="text-right">同時處理</th>
                <th className="text-right">理論產能/時</th>
                <th className="text-right">實際/時</th>
                <th className="text-right">阻塞</th>
                <th className="text-right">利用率</th>
              </tr>
            </thead>
            <tbody>
              {r.stations.map((s) => (
                <tr key={s.index} className="border-t border-cream-200">
                  <td className="py-1 font-semibold">{s.index + 1}. {s.name}</td>
                  <td className="num text-right">{s.processed}</td>
                  <td className="num text-right">{Number.isFinite(s.avgWait) ? duration(s.avgWait) : "—"}</td>
                  <td className="num text-right">{s.maxQueue}</td>
                  <td className="num text-right">{s.servers}</td>
                  <td className="num text-right">{Math.floor(s.theoreticalPerHour)}</td>
                  <td className="num text-right">{s.actualPerHour.toFixed(1)}</td>
                  <td className="num text-right">{s.blockedSec ? duration(s.blockedSec) : "—"}</td>
                  <td className={`num text-right ${s.utilization >= 0.85 ? "font-bold text-red-600" : ""}`}>{pct(s.utilization)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[480px] text-xs">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="py-1">人員</th>
                <th>崗位</th>
                <th className="text-right">忙碌</th>
                <th className="text-right">閒置</th>
                <th className="text-right">支援他站</th>
                <th className="text-right">利用率</th>
              </tr>
            </thead>
            <tbody>
              {r.staff.map((s) => (
                <tr key={s.id} className="border-t border-cream-200">
                  <td className="num py-1 font-semibold">{s.id} {s.name}</td>
                  <td>{s.home}</td>
                  <td className="num text-right">{duration(s.busySec)}</td>
                  <td className="num text-right">{duration(s.idleSec)}</td>
                  <td className="num text-right">{s.supportSec ? duration(s.supportSec) : "—"}</td>
                  <td className="num text-right">{pct(s.utilization)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Compare project={project} activeScenarioId={activeScenarioId} onSelect={onSelectScenario} />

      <Charts result={result} series={series} financeSeries={financeSeries} t={result.endSec} />
    </div>
  );
}

const METRICS: { key: keyof RunSummary; label: string; fmt: (v: number) => string; better: "low" | "high" }[] = [
  { key: "completed", label: "完成訂單", fmt: (v) => `${int(v)} 單`, better: "high" },
  { key: "avgCycle", label: "平均出單時間", fmt: duration, better: "low" },
  { key: "p90", label: "P90 出單時間", fmt: duration, better: "low" },
  { key: "maxWip", label: "最大積單", fmt: (v) => `${v} 單`, better: "low" },
  { key: "unfinishedAtClose", label: "打烊時未完成", fmt: (v) => `${v} 單`, better: "low" },
  { key: "overtimeSec", label: "打烊後延長", fmt: (v) => (v > 0 ? duration(v) : "無"), better: "low" },
  { key: "totalStaff", label: "總人數", fmt: (v) => `${v} 人`, better: "low" },
  { key: "labor", label: "人事成本", fmt: money, better: "low" },
  { key: "revenue", label: "營業額", fmt: money, better: "high" },
  { key: "profit", label: "營運利益", fmt: money, better: "high" },
];

function Compare({ project, activeScenarioId, onSelect }: { project: Project; activeScenarioId: string; onSelect: (id: string) => void }) {
  const ran = project.scenarios.filter((s) => s.summary);
  if (ran.length < 2) {
    return (
      <Section title="方案比較">
        <p className="text-sm text-slate-500">
          目前只有 {ran.length} 個方案跑過模擬。按上方「複製目前方案並調整參數」，改人力、設備或流程後再跑一次，就能在這裡比較。同一專案的方案使用相同的隨機種子與進單序列，差異只來自你改的參數。
        </p>
      </Section>
    );
  }
  const base = ran[0];
  return (
    <Section title={`方案比較（以 ${base.label} 為基準）`}>
      <div className="overflow-x-auto">
        <table className="w-full text-xs" style={{ minWidth: 110 + ran.length * 92 }}>
          <thead>
            <tr className="text-left text-slate-500">
              <th className="py-1">指標</th>
              {ran.map((s) => (
                <th key={s.id} className="text-right">
                  <button className={`chip ${s.id === activeScenarioId ? "bg-forest-600 text-white" : "bg-cream-200"}`} onClick={() => onSelect(s.id)}>
                    {s.label}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {METRICS.map((m) => (
              <tr key={m.key} className="border-t border-cream-200">
                <td className="py-1 font-semibold">{m.label}</td>
                {ran.map((s, i) => {
                  const v = s.summary![m.key];
                  const b = base.summary![m.key];
                  let delta: string | null = null;
                  let good = false;
                  if (i > 0 && v !== b) {
                    const change = b !== 0 ? ((v - b) / Math.abs(b)) * 100 : null;
                    good = m.better === "low" ? v < b : v > b;
                    delta = change === null ? (good ? "改善" : "變差") : `${change > 0 ? "+" : ""}${change.toFixed(1)}%`;
                  }
                  return (
                    <td key={s.id} className="num text-right">
                      {m.fmt(v)}
                      {delta ? <div className={good ? "text-forest-700" : "text-red-600"}>{delta}</div> : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-slate-400">綠色＝比基準好，紅色＝比基準差。點方案名稱可切換目前檢視的方案。</p>
    </Section>
  );
}

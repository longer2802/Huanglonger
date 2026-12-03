/**
 * 步驟 5｜營運分析：流程順暢度、最大接單量、瓶頸、碰撞熱點，以及方案比較。
 */
import { AlertTriangle, CheckCircle2, Copy, Gauge, Info, Lightbulb, UtensilsCrossed, XCircle } from "lucide-react";
import type { CapacityResult } from "../engine/capacity";
import { peakHourlyDemand } from "../engine/capacity";
import type { Finding } from "../engine/diagnose";
import { SOURCE_LABELS, slotStats, type Report, type RunSummary, type SeriesPoint } from "../engine/metrics";
import { CHANNEL_LABELS, type SimResult } from "../engine/types";
import type { Project } from "../lib/store";
import { duration, simClock } from "../lib/time";
import { CumulativeChart, QueueChart, SlotChart, StaffTimeline, UtilChart } from "./Charts";
import FloorPlan from "./FloorPlan";
import { Section, Stat, stationColor } from "./ui";

interface Props {
  result: SimResult;
  report: Report;
  capacity: CapacityResult | null;
  findings: Finding[];
  series: SeriesPoint[];
  project: Project;
  activeScenarioId: string;
  onDuplicate: () => void;
  onSelectScenario: (id: string) => void;
  /** 匯出 PDF 用：拿掉按鈕 */
  pdf?: boolean;
}

const LEVEL = {
  critical: { icon: XCircle, cls: "border-red-200 bg-red-50 text-red-800", label: "嚴重" },
  warning: { icon: AlertTriangle, cls: "border-amber-200 bg-amber-50 text-amber-800", label: "注意" },
  info: { icon: Info, cls: "border-sky-200 bg-sky-50 text-sky-800", label: "提醒" },
  good: { icon: CheckCircle2, cls: "border-forest-200 bg-forest-50 text-forest-800", label: "良好" },
} as const;

const GRADE_COLOR: Record<string, string> = { 順暢: "#2F6B4F", 尚可: "#CA8A04", 卡頓: "#EA580C", 嚴重卡頓: "#DC2626" };

export default function ReportPage({ result, report: r, capacity, findings, series, project, activeScenarioId, onDuplicate, onSelectScenario, pdf }: Props) {
  const c = result.config;
  const sm = r.smoothness;
  const peak = peakHourlyDemand(c);
  const enough = capacity ? capacity.perHour >= peak : null;

  return (
    <div className="space-y-4">
      {r.anomaly ? <div className="card border-red-300 bg-red-50 text-sm text-red-700" data-pdf="">⚠ {r.anomaly}</div> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="流程順暢度" icon={<Gauge className="h-5 w-5" />}>
          <div className="flex items-center gap-4">
            <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-[6px]" style={{ borderColor: GRADE_COLOR[sm.grade] }}>
              <span className="num text-3xl font-extrabold" aria-label="順暢度分數" style={{ color: GRADE_COLOR[sm.grade] }}>
                {sm.score}
              </span>
              <span className="text-xs font-bold" style={{ color: GRADE_COLOR[sm.grade] }}>
                {sm.grade}
              </span>
            </div>
            <ul className="min-w-0 flex-1 space-y-1.5">
              {sm.parts.map((p) => (
                <li key={p.label}>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold">
                      {p.label}
                      <span className="ml-1 font-normal text-slate-400">({p.weight}%)</span>
                    </span>
                    <span className="num">{Math.round(p.value * 100)}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-cream-200">
                    <div className="h-1.5 rounded-full bg-forest-600" style={{ width: `${Math.round(p.value * 100)}%` }} />
                  </div>
                  <div className="truncate text-[11px] text-slate-500">{p.note}</div>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">85 分以上順暢、70 分以上尚可、50 分以上卡頓，50 分以下嚴重卡頓。</p>
        </Section>

        <Section title="最大接單量">
          {capacity ? (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <div className="num text-4xl font-extrabold text-forest-800">{capacity.perHour}</div>
                  <div className="text-xs text-slate-500">單／小時（90% 在 {duration(c.targetSec)} 內出餐）</div>
                </div>
                <div className={`chip ${enough ? "bg-forest-50 text-forest-700" : "bg-red-50 text-red-700"}`}>
                  {enough ? "可以應付" : "應付不了"}尖峰每小時 {Math.round(peak)} 單
                </div>
              </div>
              <ul className="mt-3 space-y-1 text-xs text-slate-600">
                <li>只看作業時間的理論上限：每小時 {capacity.theoretical.toFixed(0)} 單，卡在「{c.stations[capacity.limitingStation].name}」。實際比理論少，差的是走路、交接與等待。</li>
                <li>
                  測試方式：同一個工作區與人員，連續 {Math.round(capacity.windowSec / 60)} 分鐘固定速度進單，實際跑了 {capacity.trials.length} 次模擬（
                  {capacity.trials.map((tr) => `${tr.perHour}單${tr.ok ? "✓" : "✕"}`).join("、")}）。
                </li>
              </ul>
            </>
          ) : (
            <p className="text-sm text-slate-500">計算中…</p>
          )}
        </Section>
      </div>

      <Section title={`全天結果｜${c.name}`}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          <Stat label="總訂單" value={`${r.totalOrders} 單`} />
          <Stat label="準時出餐" value={`${Math.round(r.onTargetRate * 100)}%`} tone={r.onTargetRate >= 0.9 ? "good" : "warn"} sub={`目標 ${duration(c.targetSec)}`} />
          <Stat label="平均出餐" value={duration(r.avgCycle)} tone={r.avgCycle > c.targetSec ? "bad" : "good"} />
          <Stat label="90% 在…內" value={duration(r.p90)} />
          <Stat label="最多同時未出" value={`${r.maxWip} 單`} sub={r.maxWip ? `於 ${simClock(c.openTime, r.maxWipAt)}` : undefined} />
          <Stat label="打烊後延長" value={r.overtimeSec > 0 ? duration(r.overtimeSec) : "無"} tone={r.overtimeSec > c.targetSec ? "bad" : "default"} />
          <Stat label="碰撞／擦身" value={`${r.collisions}／${r.nearMisses}`} tone={r.collisions ? "bad" : "good"} />
          <Stat label="全員走路" value={`${(r.walkM / 1000).toFixed(1)} 公里`} />
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[360px] text-xs">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="py-1">通路</th>
                <th className="text-right">單量</th>
                <th className="text-right">平均出餐</th>
                <th className="text-right">90% 在…內</th>
              </tr>
            </thead>
            <tbody>
              {r.channels.map((ch) => (
                <tr key={ch.channel} className="border-t border-cream-200">
                  <td className="py-1 font-semibold">{ch.channel === "pre" ? "前一天預訂" : CHANNEL_LABELS[ch.channel]}</td>
                  <td className="num text-right">{ch.orders}</td>
                  <td className="num text-right">{Number.isFinite(ch.avgCycle) ? duration(ch.avgCycle) : "—"}</td>
                  <td className="num text-right">{Number.isFinite(ch.p90) ? duration(ch.p90) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {r.sources.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] whitespace-nowrap text-xs" aria-label="進單類型">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="py-1">進單類型</th>
                  <th>開始製作</th>
                  <th className="text-right">單量</th>
                  <th className="text-right">平均出餐</th>
                  <th className="text-right">準時做好</th>
                  <th className="text-right">平均比取餐時間</th>
                </tr>
              </thead>
              <tbody>
                {r.sources.map((x) => (
                  <tr key={x.kind} className="border-t border-cream-200">
                    <td className="py-1 font-semibold">{SOURCE_LABELS[x.kind]}</td>
                    <td>{x.kind === "walkin" ? "排單馬上做" : x.leadMin ? `取餐前 ${x.leadMin} 分` : "進來就做"}</td>
                    <td className="num text-right">{x.orders}</td>
                    <td className="num text-right">{Number.isFinite(x.avgCycle) ? duration(x.avgCycle) : "—"}</td>
                    <td className={`num text-right ${x.onTimeRate < 0.9 ? "font-bold text-red-600" : ""}`}>{Math.round(x.onTimeRate * 100)}%</td>
                    <td className={`num text-right ${Number.isFinite(x.avgSlackSec) && x.avgSlackSec < 0 ? "text-red-600" : x.tooEarlyRate >= 0.3 ? "text-amber-700" : ""}`}>
                      {x.kind === "walkin" || !Number.isFinite(x.avgSlackSec) ? "—" : x.avgSlackSec >= 0 ? `提早 ${duration(x.avgSlackSec)}` : `晚 ${duration(-x.avgSlackSec)}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[11px] text-slate-500">準時做好：現場進單＝目標 {duration(c.targetSec)} 內；線上與前日預訂單＝在客人取餐時間前做好。</p>
          </div>
        ) : null}
      </Section>

      {r.items.length ? (
        <Section title="品項出單分析" icon={<UtensilsCrossed className="h-5 w-5" />}>
          {(() => {
            const worst = r.items.filter((it) => it.orders > 0).reduce<(typeof r.items)[number] | null>((a, b) => (!a || b.lateRate > a.lateRate || (b.lateRate === a.lateRate && b.avgCycle > a.avgCycle) ? b : a), null);
            return (
              <>
                <p className="mb-2 text-xs text-slate-500">
                  每張單隨機包含的品項大類：含這類品項的單出得多快、超時比例，以及最常卡在哪一站。
                  {worst && worst.lateRate > 0 ? (
                    <>
                      目前最容易卡的是<b className="text-red-700">「{worst.name}」</b>
                      {worst.slowStation ? (
                        <>
                          ，主要卡在<b className="text-red-700">「{worst.slowStation.name}」</b>
                        </>
                      ) : null}
                      。
                    </>
                  ) : null}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] whitespace-nowrap text-xs" aria-label="品項出單分析">
                    <thead className="text-left text-slate-500">
                      <tr>
                        <th className="py-1">品項</th>
                        <th className="pl-2 text-right">單數（佔比）</th>
                        <th className="text-right">份數</th>
                        <th className="text-right">平均出餐</th>
                        <th className="text-right">90% 在…內</th>
                        <th className="pl-3">超時比例</th>
                        <th>最卡的站（平均等）</th>
                        <th className="text-right">湊批</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.items.map((it) => {
                        const bad = it === worst && it.lateRate > 0;
                        const late = Math.round(it.lateRate * 100);
                        const tone = it.lateRate >= 0.5 ? "bg-red-500" : it.lateRate >= 0.2 ? "bg-amber-500" : "bg-forest-500";
                        return (
                          <tr key={it.id} className={`border-t border-cream-200 ${bad ? "bg-red-50" : ""}`}>
                            <td className="py-1.5 font-semibold">{it.name}</td>
                            <td className="num text-right">
                              {it.orders}（{Math.round(it.share * 100)}%）
                            </td>
                            <td className="num text-right">{it.portions}</td>
                            <td className={`num text-right ${it.avgCycle > c.targetSec ? "font-bold text-red-600" : ""}`}>{Number.isFinite(it.avgCycle) ? duration(it.avgCycle) : "—"}</td>
                            <td className="num text-right">{Number.isFinite(it.p90) ? duration(it.p90) : "—"}</td>
                            <td className="pl-3">
                              <span className="flex items-center gap-1.5">
                                <span className="h-2 w-16 overflow-hidden rounded-full bg-cream-200">
                                  <span className={`block h-full ${tone}`} style={{ width: `${late}%` }} />
                                </span>
                                <span className="num">{late}%</span>
                              </span>
                            </td>
                            <td>
                              {it.slowStation ? (
                                <span className="flex items-center gap-1">
                                  <span className="inline-block h-2 w-2 rounded-full" style={{ background: stationColor(it.slowStation.index) }} />
                                  {it.slowStation.name}
                                  <span className="num text-slate-500">（{duration(it.slowStation.avgWait)}）</span>
                                </span>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="num text-right">{it.batchSize > 1 ? `每批 ${it.batchSize}・${Math.round(it.batchedRate * 100)}%` : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-xs text-slate-500">一張單可能同時有好幾類品項，所以各類單數加起來會超過總單數。超時＝超過目標出餐時間 {duration(c.targetSec)}。</p>
              </>
            );
          })()}
        </Section>
      ) : null}

      <Section title="診斷與改善建議" icon={<Lightbulb className="h-5 w-5" />}>
        <p className="mb-3 text-xs text-slate-500">依模擬數據套用固定規則（不使用 AI），每一條都附數據。改好後按「複製目前方案並調整」再跑一次比較。</p>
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
        {pdf ? null : (
        <button className="btn-primary mt-3" onClick={onDuplicate}>
          <Copy size={16} /> 複製目前方案並調整
        </button>
        )}
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={`碰撞與擦身地點（${r.collisions + r.nearMisses} 次）`}>
          <div className="overflow-hidden rounded-xl border border-cream-200 bg-cream-50">
            <FloorPlan layout={c.layout} stations={c.stations} dim label="碰撞熱點圖" maxHeight="50vh">
              {({ fs }) =>
                result.collisions.map((x, k) => (
                  <circle key={k} cx={x.at.x} cy={x.at.y} r={x.kind === "collision" ? fs * 0.7 : fs * 0.45} fill={x.kind === "collision" ? "#DC2626" : "#F59E0B"} opacity={x.kind === "collision" ? 0.7 : 0.35} />
                ))
              }
            </FloorPlan>
          </div>
          <p className="mt-2 text-xs text-slate-500">紅點＝碰撞（側身也會撞到），橘點＝擦身（要側身讓路）。點越密的地方，走道越需要加寬或調整機具位置。</p>
        </Section>

        <Section title="人員">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-xs">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="py-1">人員</th>
                  <th>崗位</th>
                  <th className="text-right">作業</th>
                  <th className="text-right">走路</th>
                  <th className="text-right">距離</th>
                  <th className="text-right">忙碌</th>
                  <th className="text-right">碰撞</th>
                </tr>
              </thead>
              <tbody>
                {r.staff.map((s) => (
                  <tr key={s.id} className="border-t border-cream-200">
                    <td className="num py-1 font-semibold">
                      {s.id} {s.name}
                    </td>
                    <td>{s.home}</td>
                    <td className="num text-right">{duration(s.workSec)}</td>
                    <td className="num text-right">{duration(s.walkSec)}</td>
                    <td className="num text-right">{s.walkM.toFixed(0)} m</td>
                    <td className={`num text-right ${s.utilization >= 0.85 ? "font-bold text-red-600" : ""}`}>{Math.round(s.utilization * 100)}%</td>
                    <td className={`num text-right ${s.collisions ? "text-red-600" : ""}`}>{s.collisions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="mb-1 mt-4 text-sm font-bold text-forest-800">工作站</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-xs">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="py-1">工作站</th>
                  <th className="text-right">機具</th>
                  <th className="text-right">處理</th>
                  <th className="text-right">平均等</th>
                  <th className="text-right">最多排隊</th>
                  <th className="text-right">使用率</th>
                  <th className="text-right">上限/時</th>
                </tr>
              </thead>
              <tbody>
                {r.stations.map((s) => (
                  <tr key={s.index} className="border-t border-cream-200">
                    <td className="py-1 font-semibold">
                      <i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: stationColor(s.index) }} />
                      {s.index + 1}. {s.name}
                      {s.index === r.bottleneck ? <span className="chip ml-1 bg-red-50 text-red-700">瓶頸</span> : null}
                    </td>
                    <td className="num text-right">{s.items}</td>
                    <td className="num text-right">{s.processed}</td>
                    <td className="num text-right">{Number.isFinite(s.avgWait) ? duration(s.avgWait) : "—"}</td>
                    <td className="num text-right">{s.maxQueue}</td>
                    <td className={`num text-right ${s.utilization >= 0.85 ? "font-bold text-red-600" : ""}`}>{Math.round(s.utilization * 100)}%</td>
                    <td className="num text-right">{Number.isFinite(s.theoreticalPerHour) ? Math.floor(s.theoreticalPerHour) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      </div>

      <Compare project={project} activeScenarioId={activeScenarioId} onSelect={onSelectScenario} />

      <div className="grid gap-4 lg:grid-cols-2">
        <SlotChart slots={slotStats(result)} targetSec={c.targetSec} />
        <UtilChart stations={r.stations} />
        <QueueChart result={result} series={series} t={result.endSec} />
        <CumulativeChart result={result} series={series} t={result.endSec} />
        <StaffTimeline result={result} t={result.endSec} />
      </div>
    </div>
  );
}

const METRICS: { key: keyof RunSummary; label: string; fmt: (v: number) => string; better: "low" | "high" }[] = [
  { key: "smoothness", label: "流程順暢度", fmt: (v) => `${v} 分`, better: "high" },
  { key: "maxPerHour", label: "最大接單量", fmt: (v) => `${v} 單/時`, better: "high" },
  { key: "onTargetRate", label: "準時出餐", fmt: (v) => `${Math.round(v * 100)}%`, better: "high" },
  { key: "avgCycle", label: "平均出餐", fmt: duration, better: "low" },
  { key: "p90", label: "90% 在…內", fmt: duration, better: "low" },
  { key: "maxWip", label: "最多同時未出", fmt: (v) => `${v} 單`, better: "low" },
  { key: "collisions", label: "碰撞", fmt: (v) => `${v} 次`, better: "low" },
  { key: "nearMisses", label: "擦身", fmt: (v) => `${v} 次`, better: "low" },
  { key: "walkM", label: "全員走路", fmt: (v) => `${(v / 1000).toFixed(1)} 公里`, better: "low" },
  { key: "staffCount", label: "人數", fmt: (v) => `${v} 人`, better: "low" },
];

function Compare({ project, activeScenarioId, onSelect }: { project: Project; activeScenarioId: string; onSelect: (id: string) => void }) {
  const ran = project.scenarios.filter((s) => s.summary);
  if (ran.length < 2) {
    return (
      <Section title="方案比較">
        <p className="text-sm text-slate-500">按「複製目前方案並調整」，改工作區、人員或參數後再模擬一次，就能在這裡比較。同一個專案的方案用相同的訂單序列，差異只來自你改的地方。</p>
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
                  const v = s.summary![m.key] as number | null;
                  const b = base.summary![m.key] as number | null;
                  if (v === null || v === undefined) return <td key={s.id} className="num text-right">—</td>;
                  let delta: string | null = null;
                  let good = false;
                  if (i > 0 && b !== null && b !== undefined && v !== b) {
                    good = m.better === "low" ? v < b : v > b;
                    delta = b !== 0 ? `${v > b ? "+" : ""}${(((v - b) / Math.abs(b)) * 100).toFixed(0)}%` : good ? "改善" : "變差";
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
      <p className="mt-2 text-[11px] text-slate-400">綠色＝比基準好，紅色＝比基準差。點方案名稱切換檢視。</p>
    </Section>
  );
}

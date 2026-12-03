/**
 * 匯出 PDF 用的報告版面：封面資訊＋設定摘要＋營運分析（沿用步驟 5 的內容，拿掉按鈕）。
 * 只在匯出時放在畫面外渲染，轉成 PDF 後就移除。
 */
import type { CapacityResult } from "../engine/capacity";
import type { Finding } from "../engine/diagnose";
import { stationItems } from "../engine/layout";
import type { Report, SeriesPoint } from "../engine/metrics";
import { CHANNELS, CHANNEL_LABELS, type SimResult } from "../engine/types";
import type { Project } from "../lib/store";
import ReportPage from "./ReportPage";
import { stationColor } from "./ui";

interface Props {
  result: SimResult;
  report: Report;
  capacity: CapacityResult | null;
  findings: Finding[];
  series: SeriesPoint[];
  project: Project;
  scenarioLabel: string;
}

export default function ReportDocument({ result, report, capacity, findings, series, project, scenarioLabel }: Props) {
  const c = result.config;
  const L = c.layout;
  const now = new Date().toLocaleString("zh-TW", { hour12: false });
  const preTotal = c.demand.reduce((n, d) => n + (d.preorders || 0), 0);
  const events = c.events ?? [];
  const total = c.demand.reduce((n, d) => n + (d.orders || 0), 0) + preTotal + events.reduce((n, ev) => n + (ev.count || 0), 0);
  const stName = (id: string) => c.stations.find((s) => s.id === id)?.name ?? id;
  const th = "border-b border-cream-200 py-1 pr-2 text-left font-semibold text-slate-500";
  const td = "border-b border-cream-100 py-1 pr-2";
  return (
    <div className="space-y-4 bg-cream-100 p-4 text-slate-800">
      <section className="card" data-pdf="">
        <div className="text-[11px] font-semibold tracking-wider text-forest-600">AI 數位森林｜Business Flow Lab・餐飲營運流程模擬報告</div>
        <h1 className="mt-1 text-2xl font-extrabold text-forest-900">
          {c.name}
          <span className="ml-2 align-middle text-base font-bold text-forest-600">{scenarioLabel}</span>
        </h1>
        <div className="mt-2 grid grid-cols-4 gap-2 text-sm">
          <div>
            <div className="text-xs text-slate-500">營業時間</div>
            <b>
              {c.openTime}～{c.closeTime}
            </b>
          </div>
          <div>
            <div className="text-xs text-slate-500">場地</div>
            <b>
              {L.widthCm}×{L.depthCm} 公分（約 {((L.widthCm * L.depthCm) / 33058).toFixed(1)} 坪）
            </b>
          </div>
          <div>
            <div className="text-xs text-slate-500">人員／工作站</div>
            <b>
              {c.staff.length} 人・{c.stations.length} 站
            </b>
          </div>
          <div>
            <div className="text-xs text-slate-500">報告產生時間</div>
            <b>{now}</b>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">本報告由瀏覽器內的離散事件模擬產生（不使用 AI），相同設定與亂數種子會得到相同結果。</p>
      </section>

      <section className="card" data-pdf="">
        <h2 className="mb-2 text-base font-bold text-forest-800">設定摘要</h2>
        <table className="w-full text-xs">
          <thead>
            <tr>
              <th className={th}>工作站</th>
              <th className={th}>機具</th>
              <th className={th}>固定人員</th>
              <th className={th}>作業秒數（最短／標準／最長）</th>
              <th className={th}>經過的通路</th>
            </tr>
          </thead>
          <tbody>
            {c.stations.map((s, j) => (
              <tr key={s.id}>
                <td className={td}>
                  <i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: stationColor(j) }} />
                  {j + 1}. {s.name}
                </td>
                <td className={td}>{stationItems(L, s.id).length} 台</td>
                <td className={td}>{c.staff.filter((p) => p.homeStationId === s.id).map((p) => p.id).join("、") || "—"}</td>
                <td className={td}>{c.timeVariation === "triangular" ? `${s.minSec}／${s.stdSec}／${s.maxSec}` : `${s.stdSec}（固定）`}</td>
                <td className={td}>{CHANNELS.filter((ch) => s.channels[ch]).map((ch) => CHANNEL_LABELS[ch]).join("、")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 grid grid-cols-2 gap-4 text-xs">
          <div>
            <div className="mb-1 font-bold text-forest-800">客流（共 {total} 單）</div>
            <div className="flex flex-wrap gap-1">
              {c.demand.map((d, i) => (
                <span key={i} className="chip bg-cream-100 text-slate-700">
                  {d.start}～{d.end}：{d.orders}
                  {d.preorders ? `＋預訂 ${d.preorders}` : ""}
                </span>
              ))}
            </div>
            <div className="mt-1 text-slate-600">
              {CHANNELS.map((ch) => `${CHANNEL_LABELS[ch]} ${c.channelMix[ch]}%`).join("・")}・{c.arrivalMode === "random" ? "隨機進單" : "平均進單"}
              ・現場進單排單馬上做・線上進單取餐前 {c.onlineLeadMin ?? 0} 分鐘做（外帶中線上點餐 {c.onlineTakeoutPct ?? 0}%）
              {preTotal ? `・前一天預訂 ${preTotal} 單（取餐前 ${c.preorderLeadMin ?? 20} 分鐘做）` : ""}
            </div>
            {c.menuEnabled && c.menu?.length ? (
              <div className="mt-1 text-slate-600">
                品項大類：
                {c.menu.map((m) => `${m.name} ${m.chancePct}%（最多 ${m.maxQty} 份${(m.batchSize ?? 1) > 1 ? `、每批 ${m.batchSize} 份` : ""}；${c.stations.filter((s) => (m.stationSec[s.id] || 0) > 0).map((s) => `${s.name} ${m.stationSec[s.id]} 秒`).join("、") || "不經過製作站"}）`).join("、")}
              </div>
            ) : null}
            {events.length ? (
              <div className="mt-1 text-slate-600">
                特殊狀況：
                {events.map((ev) => `${ev.time} ${ev.kind === "rush" ? "現場爆單" : ev.channel === "takeout" ? "網路自取湧入" : "外送平台湧入"} ${ev.count} 單（${ev.spreadMin} 分鐘內）`).join("、")}
              </div>
            ) : null}
          </div>
          <div>
            <div className="mb-1 font-bold text-forest-800">人員與其他</div>
            <div className="text-slate-600">
              {c.staff.map((p) => `${p.id} ${p.name}（${p.homeStationId ? stName(p.homeStationId) : "機動"}${p.supportStationIds.length ? `＋支援 ${p.supportStationIds.map(stName).join("、")}` : ""}${p.pos ? "・自訂站位" : ""}）`).join("、")}
              <br />
              肩寬 {c.body.shoulderCm} 公分・行走每秒 {c.body.walkCmPerSec / 100} 公尺
              <br />
              目標出餐 {Math.round(c.targetSec / 60)} 分鐘・{c.endMode === "finishRemaining" ? "打烊後做完剩下的單" : "打烊即停止"}・亂數種子 {c.seed}
              <br />
              機具 {L.items.length} 件、走道 {L.aisles?.length ?? 0} 條、裝修 {L.fixtures?.length ?? 0} 件
            </div>
          </div>
        </div>
      </section>

      <ReportPage result={result} report={report} capacity={capacity} findings={findings} series={series} project={project} activeScenarioId={project.activeScenarioId} onDuplicate={() => {}} onSelectScenario={() => {}} pdf />
    </div>
  );
}

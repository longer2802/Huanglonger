import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { ErrorBox, Field, Loading, PageHeader, money, pct, toast } from "../components/ui";
import { useLive, useRoute } from "../lib/hooks";
import { list, audit } from "../lib/db";
import { getSettings } from "../lib/store";
import { FORMULAS, customerReport, periodRange, referralReport, salesReport, serviceReport, type Period } from "../lib/reports";
import { fmtDate, today } from "../lib/dates";
import { download, toCsv } from "../lib/csv";

const PERIODS: { id: Period; label: string }[] = [
  { id: "day", label: "今日" },
  { id: "week", label: "本週" },
  { id: "month", label: "本月" },
  { id: "quarter", label: "本季" },
  { id: "year", label: "今年" },
  { id: "custom", label: "自訂" },
];

export default function Reports() {
  const { query } = useRoute();
  const [period, setPeriod] = useState<Period>((query.get("period") as Period) || "month");
  const t = today();
  const [custom, setCustom] = useState({ from: t.slice(0, 8) + "01", to: t });
  const { data, error } = useLive(async () => {
    const [customers, contactLogs, opportunities, stageHistory, transactions, cases, referrals, settings] = await Promise.all([
      list("customers"),
      list("contactLogs"),
      list("salesOpportunities"),
      list("salesStageHistory"),
      list("transactions"),
      list("serviceCases"),
      list("referrals"),
      getSettings(),
    ]);
    return { d: { customers, contactLogs, opportunities, stageHistory, transactions, cases, referrals }, settings };
  });
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const r = periodRange(period, t, custom);
  const cu = customerReport(data.d, r, t);
  const sa = salesReport(data.d, r, data.settings.salesStages);
  const se = serviceReport(data.d, r, t);
  const re = referralReport(data.d, r);
  const revenue = sa.revenue.length ? sa.revenue.map((x) => money(x.amount, x.currency)).join("／") : money(0);
  const maxFunnel = Math.max(1, ...sa.funnel.map((f) => f.count));

  const exportCsv = async () => {
    const rows: unknown[][] = [
      ["期間", `${r.from} ~ ${r.to}`, ""],
      ["指標", "數值", "公式"],
      ["客戶總數", cu.total, ""],
      ["新增客戶", cu.newCount, FORMULAS["新增客戶"]],
      ["聯繫次數", cu.contactCount, ""],
      ["有效聯繫", cu.effectiveCount, FORMULAS["有效聯繫"]],
      ["定聯完成率", pct(cu.completionRate), FORMULAS["定聯完成率"]],
      ["新增銷售機會", sa.newCount, ""],
      ["成交件數", sa.dealCount, FORMULAS["成交件數"]],
      ...sa.revenue.map((x) => [`成交金額（${x.currency}）`, x.amount, FORMULAS["成交金額"]]),
      ["成交率", pct(sa.winRate), FORMULAS["成交率"]],
      ...sa.funnel.map((f) => [`漏斗 ${f.stage}. ${f.name}`, f.count, FORMULAS["銷售漏斗"]]),
      ["新增服務案件", se.newCount, ""],
      ["完成服務案件", se.doneCount, ""],
      ["平均處理天數", se.avgDays?.toFixed(1) ?? "—", FORMULAS["平均處理天數"]],
      ["平均滿意度", se.avgSatisfaction?.toFixed(1) ?? "—", ""],
      ["新增轉介", re.newCount, ""],
      ...re.revenue.map((x) => [`轉介成交金額（${x.currency}）`, x.amount, FORMULAS["轉介成交金額"]]),
    ];
    download(`報表_${r.from}_${r.to}.csv`, toCsv(rows));
    await audit("export", "report", undefined, `匯出報表 ${r.from}~${r.to}`);
    toast("已匯出報表 CSV");
  };

  return (
    <>
      <PageHeader
        title="報表"
        sub={`${fmtDate(r.from)} ~ ${fmtDate(r.to)}`}
        actions={
          <>
            <button className="btn btn-sm" onClick={exportCsv}>
              <Download size={16} /> CSV
            </button>
            <button className="btn btn-sm" onClick={() => print()} title="在列印視窗選「另存為 PDF」即可輸出 PDF">
              <Printer size={16} /> 列印／PDF
            </button>
          </>
        }
      />
      <div className="toolbar no-print">
        {PERIODS.map((p) => (
          <button key={p.id} className={`btn btn-sm ${period === p.id ? "btn-primary" : ""}`} onClick={() => setPeriod(p.id)} aria-pressed={period === p.id}>
            {p.label}
          </button>
        ))}
      </div>
      {period === "custom" && (
        <div className="inline no-print" style={{ marginBottom: 10 }}>
          <Field label="開始">
            <input type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
          </Field>
          <Field label="結束">
            <input type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
          </Field>
          {custom.from > custom.to && <span className="badge badge-danger">開始日不能晚於結束日</span>}
        </div>
      )}

      <h2 className="section-title">客戶經營</h2>
      <div className="grid">
        <Stat label="客戶總數" value={cu.total} sub={`A ${cu.byGrade.A}・B ${cu.byGrade.B}・C ${cu.byGrade.C}・D ${cu.byGrade.D}`} />
        <Stat label="新增客戶" value={cu.newCount} f="新增客戶" />
        <Stat label="有效聯繫／總聯繫" value={`${cu.effectiveCount} / ${cu.contactCount}`} f="有效聯繫" />
        <Stat label="定聯完成率" value={pct(cu.completionRate)} sub={`完成 ${cu.completionDone}、未完成 ${cu.completionPending}`} f="定聯完成率" />
      </div>

      <h2 className="section-title">銷售</h2>
      <div className="grid">
        <Stat label="新增機會" value={sa.newCount} />
        <Stat label="成交件數" value={sa.dealCount} f="成交件數" />
        <Stat label="成交金額" value={revenue} f="成交金額" />
        <Stat label="成交率" value={pct(sa.winRate)} sub={`成交 ${sa.won}・未成交 ${sa.lost}`} f="成交率" />
      </div>
      <div className="grid grid-1 grid-2" style={{ marginTop: 10 }}>
        <div className="card">
          <h3>銷售漏斗（期間內建立的機會）</h3>
          <p className="formula">{FORMULAS["銷售漏斗"]}</p>
          {sa.funnel.map((f, i) => (
            <div key={f.stage} className="hbar">
              <span className="ellipsis">
                {f.stage}. {f.name}
              </span>
              <i>
                <b style={{ width: `${(f.count / maxFunnel) * 100}%` }} />
              </i>
              <span>
                {f.count}
                {i > 0 && sa.funnel[i - 1].count > 0 && <small className="muted"> {Math.round((f.count / sa.funnel[i - 1].count) * 100)}%</small>}
              </span>
            </div>
          ))}
        </div>
        <div className="card">
          <h3>目前進行中的機會（依階段）</h3>
          {sa.pipeline.map((f) => (
            <div key={f.stage} className="hbar">
              <span className="ellipsis">
                {f.stage}. {f.name}
              </span>
              <i>
                <b style={{ width: `${sa.activeCount ? (f.count / sa.activeCount) * 100 : 0}%` }} />
              </i>
              <span>{f.count}</span>
            </div>
          ))}
          {sa.avgDeal.map((a) => (
            <p key={a.currency} className="small">
              平均成交金額（{a.currency}）：{money(a.avg, a.currency)}
            </p>
          ))}
          <p className="formula">不同幣別分開計算，不做匯率換算。</p>
        </div>
      </div>

      <h2 className="section-title">客戶服務</h2>
      <div className="grid">
        <Stat label="新增案件" value={se.newCount} />
        <Stat label="完成案件" value={se.doneCount} />
        <Stat label="平均處理天數" value={se.avgDays == null ? "—" : se.avgDays.toFixed(1)} f="平均處理天數" />
        <Stat label="平均滿意度" value={se.avgSatisfaction == null ? "—" : `${se.avgSatisfaction.toFixed(1)} / 5`} />
        <Stat label="處理中案件" value={se.openCount} sub={se.byPriority.map((p) => `${p.priority} ${p.count}`).join("・")} />
        <Stat label="逾期未結" value={se.overdueOpen} tone={se.overdueOpen ? "danger" : undefined} />
      </div>

      <h2 className="section-title">轉介</h2>
      <div className="grid">
        <Stat label="新增轉介" value={re.newCount} />
        <Stat label="取得同意比例" value={pct(re.consentRate)} />
        <Stat label="轉介成交（累計）" value={re.wonCount} />
        <Stat label="轉介成交金額" value={re.revenue.length ? re.revenue.map((x) => money(x.amount, x.currency)).join("／") : money(0)} f="轉介成交金額" />
      </div>
      {re.topReferrers.length > 0 && (
        <div className="card" style={{ marginTop: 10 }}>
          <h3>期間內介紹人排行</h3>
          {re.topReferrers.map((x) => (
            <div key={x.id} className="row" style={{ justifyContent: "space-between", padding: "4px 0" }}>
              <a href={`#/customers/${x.id}`}>{x.name}</a>
              <b>{x.count}</b>
            </div>
          ))}
        </div>
      )}
      <p className="small muted" style={{ marginTop: 16 }}>
        「列印／PDF」使用瀏覽器內建列印，選擇「另存為 PDF」即可產生 PDF 檔。
      </p>
    </>
  );
}

function Stat({ label, value, sub, f, tone }: { label: string; value: React.ReactNode; sub?: string; f?: keyof typeof FORMULAS; tone?: string }) {
  return (
    <div className={`stat ${tone ? "tone-" + tone : ""}`} style={{ cursor: "default" }}>
      <span className="label">{label}</span>
      <span className="value" style={{ fontSize: 20 }}>
        {value}
      </span>
      {sub && <span className="sub">{sub}</span>}
      {f && <span className="formula">{FORMULAS[f]}</span>}
    </div>
  );
}

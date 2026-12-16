import { useMemo, useState } from "react";
import { mortgageSchedule, yearlyLoan } from "./finance.js";
import { Card, Metric, Note, Seg, NumField, Table, Chart } from "./ui.jsx";
import { money, wan } from "./fmt.js";

const KEY = "hr-loan-calc";
const DEF = { mode: "price", price: 15000000, ltv: 80, loan: 12000000, rate: 2.2, years: 30, grace: 0, type: "annuity", lifeAmt: 0, lifeYears: 20, lifeRate: 2.2 };
const load = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return DEF; } };

// 單純房貸試算：輸入房價＋成數（或直接輸入貸款金額）、利率、年限、寬限期、還款方式
export function calcLoan(f) {
  const principal = f.mode === "price" ? Math.round((+f.price || 0) * (+f.ltv || 0) / 100) : +f.loan || 0;
  const years = +f.years || 0, grace = Math.min(+f.grace || 0, Math.max(0, years - 1));
  const s = mortgageSchedule({ principal, annualRate: +f.rate || 0, years, graceYears: grace, type: f.type });
  if (!s.rows.length) return { principal, ok: false };
  const g = Math.round(grace * 12);
  const first = s.rows[0].payment;
  const after = s.rows[g]?.payment ?? first;
  const totalPaid = s.rows.reduce((t, r) => t + r.payment, 0);
  const totalInterest = s.rows.reduce((t, r) => t + r.interest, 0);
  const maxPay = Math.max(...s.rows.map((r) => r.payment));
  // 房貸壽險：保費貸款，本息平均攤還
  const lifeAmt = +f.lifeAmt || 0, lifeYears = +f.lifeYears || 0;
  const ls = lifeAmt > 0 && lifeYears > 0 ? mortgageSchedule({ principal: lifeAmt, annualRate: +f.lifeRate || 0, years: lifeYears, graceYears: 0, type: "annuity" }) : null;
  const life = ls && ls.rows.length ? { amount: lifeAmt, years: lifeYears, pay: ls.rows[0].payment, interest: ls.rows.reduce((t, r) => t + r.interest, 0), total: ls.rows.reduce((t, r) => t + r.payment, 0) } : null;
  return { ok: true, principal, years, grace, first, after, maxPay, totalPaid, totalInterest, life, down: f.mode === "price" ? (+f.price || 0) - principal : null, yearly: yearlyLoan(s, years) };
}

export function LoanCalc() {
  const [f, setF] = useState(load);
  const up = (k) => (v) => { const n = { ...f, [k]: v }; setF(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* 無痕模式 */ } };
  const r = useMemo(() => calcLoan(f), [f]);
  return (
    <div>
      <Card title="貸款條件">
        <Seg small options={[{ value: "price", label: "用房價＋成數" }, { value: "loan", label: "直接輸入貸款金額" }]} value={f.mode} onChange={up("mode")} />
        <div className="hr-grid">
          {f.mode === "price" ? <>
            <NumField label="房屋總價" unit="元" wan value={f.price} onChange={up("price")} />
            <NumField label="貸款成數" unit="%" value={f.ltv} onChange={up("ltv")} min={0} max={100} />
          </> : <NumField label="貸款金額" unit="元" wan value={f.loan} onChange={up("loan")} />}
          <NumField label="年利率" unit="%" value={f.rate} onChange={up("rate")} min={0} max={20} />
          <NumField label="貸款年限" unit="年" value={f.years} onChange={up("years")} min={1} max={40} />
          <NumField label="寬限期（只繳利息）" unit="年" value={f.grace} onChange={up("grace")} min={0} max={5} />
        </div>
        <Seg small options={[{ value: "annuity", label: "本息平均攤還" }, { value: "principal", label: "本金平均攤還" }]} value={f.type} onChange={up("type")} />
      </Card>
      <Card title="房貸壽險（選填）">
        <p className="hr-small">保費由銀行貸款支付時填寫，以本息平均攤還；沒有投保請留 0。</p>
        <div className="hr-grid">
          <NumField label="房貸壽險貸款金額" unit="萬" wan value={f.lifeAmt} onChange={up("lifeAmt")} min={0} hint={f.lifeAmt > 0 ? money(f.lifeAmt) : "單位：萬元"} />
          <NumField label="房貸壽險年期" unit="年" value={f.lifeYears} onChange={up("lifeYears")} min={1} max={40} />
          <NumField label="房貸壽險年利率" unit="%" value={f.lifeRate} onChange={up("lifeRate")} min={0} max={20} />
        </div>
      </Card>
      {!r.ok ? <Note kind="warn">請輸入貸款金額（或房價與成數）與貸款年限。</Note> : <>
        <Card title="試算結果">
          <div className="hr-metrics">
            <Metric label="貸款金額" value={money(r.principal)} sub={wan(r.principal)} />
            {r.down !== null && <Metric label="自備款（不含稅費）" value={money(r.down)} />}
            {r.grace > 0 && <Metric label={`寬限期 ${r.grace} 年內每月`} value={money(r.first)} />}
            <Metric label={r.grace > 0 ? "寬限期後每月" : f.type === "principal" ? "第一期月付" : "每月還款"} value={money(r.after)} big />
            {f.type === "principal" && <Metric label="月付最高（之後逐月遞減）" value={money(r.maxPay)} />}
            <Metric label="總利息" value={money(r.totalInterest)} />
            <Metric label="本息合計" value={money(r.totalPaid)} />
          </div>
          {r.life && <div className="hr-metrics">
            <Metric label="房貸壽險每月還款" value={money(r.life.pay)} />
            <Metric label="房貸壽險總利息" value={money(r.life.interest)} />
            <Metric label={r.grace > 0 ? "寬限期後每月合計（房貸＋壽險）" : "每月合計（房貸＋壽險，第 1 期）"} value={money(r.after + r.life.pay)} big />
          </div>}
          {r.life && r.life.years !== r.years && <p className="hr-small">房貸壽險年期 {r.life.years} 年與房貸 {r.years} 年不同，壽險還完後每月合計會改變。</p>}
          {r.grace > 0 && <Note kind="warn">寬限期結束後月付會增加 {money(r.after - r.first)}，且總利息比沒有寬限期更多。</Note>}
        </Card>
        <Card title="每年還款與剩餘本金">
          <Chart type="stack" labels={r.yearly.map((y) => y.year)} series={[{ name: "本金", data: r.yearly.map((y) => y.principal), color: "var(--c1)" }, { name: "利息", data: r.yearly.map((y) => y.interest), color: "var(--c2)" }]} />
          <Chart type="line" labels={r.yearly.map((y) => y.year)} series={[{ name: "年底剩餘本金", data: r.yearly.map((y) => y.balance), color: "var(--c3)" }]} />
          <Table cols={[{ k: "year", t: "年度" }, { k: "payment", t: "全年還款", f: money }, { k: "principal", t: "本金", f: money }, { k: "interest", t: "利息", f: money }, { k: "balance", t: "年底剩餘本金", f: money }]} rows={r.yearly} />
        </Card>
      </>}
      <p className="hr-small center">試算僅供參考，實際月付以銀行核貸條件為準。要評估出租投報、現金流與風險，請在首頁新增物件。</p>
    </div>
  );
}

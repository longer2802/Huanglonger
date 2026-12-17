import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { analyze, maxPrice, breakEven, stressTest, singleTests, healthScore, modeVerdict, SCENARIOS, DEFAULT_WEIGHTS } from "./finance.js";
import { Card, Metric, Chart, Table, Seg, Note, NumField, Help, download, toCSV } from "./ui.jsx";
import { money, pct, wan, signClass, NA } from "./fmt.js";
import { setSettings } from "./store.js";

export const SECTIONS = [
  { value: "overview", label: "總覽" },
  { value: "loan", label: "貸款" },
  { value: "maxprice", label: "反推買價" },
  { value: "breakeven", label: "損益兩平" },
  { value: "sim", label: "長期模擬" },
  { value: "stress", label: "壓力測試" },
  { value: "health", label: "健康度" },
];

const C = { green: "var(--c1)", gold: "var(--c2)", blue: "var(--c3)", red: "var(--neg)", grey: "var(--c4)" };
// 年度表共用欄位：營運現金流、提前還款（獨立欄）、實際現金流、剩餘貸款、當年利息
export const YEAR_CF_COLS = [
  { k: "opCF", t: "營運現金流", f: money, cls: (r) => signClass(r.opCF) },
  { k: "prepay", t: "提前還款", f: (v) => (v > 0 ? "−" + money(v) : "—") },
  { k: "cf", t: "實際現金流", f: money, cls: (r) => signClass(r.cf) },
  { k: "balance", t: "剩餘貸款", f: money },
  { k: "interest", t: "當年利息", f: money },
];
const irrText = (v, reason) => (v === null || v === undefined ? reason || "無法可靠計算" : pct(v));

function payoffDate(months) {
  if (!months) return NA;
  const d = new Date();
  d.setMonth(d.getMonth() + months - 1);
  return `約 ${d.getFullYear()} 年 ${d.getMonth() + 1} 月（第 ${months} 期）`;
}

const fmtCheck = (v, f) => (v === null || v === undefined ? NA : f === "money" ? money(v) : f === "pct" ? pct(v) : v.toFixed(2));

// 投資評估方框：依投資模式給出結語、逐項目標比對與提醒
export function ModeVerdict({ a, onEditMode }) {
  const v = modeVerdict(a);
  if (!v) return null;
  const b = a.m.breakdown;
  const parts = [["收租現金流", b.cashflow], ["本金償還", b.principal], ["房價增值", b.appreciation], ["買賣成本與稅費", b.costs]];
  const max = Math.max(1, ...parts.map(([, x]) => Math.abs(x)));
  return (
    <section className={"hr-verdict " + v.level} aria-label="投資評估">
      <div className="hr-verdict-h"><span>投資評估｜{v.mode} {v.name}</span>{onEditMode && <button className="hr-link" onClick={onEditMode}>變更投資模式</button>}</div>
      <b className="hr-verdict-t">{v.title}</b>
      <p className="hr-small">{v.short}。{v.summary}</p>
      <div className="hr-checks">
        {v.checks.map((c) => (
          <div key={c.label} className={"hr-check-row " + (c.pass ? "ok" : "no")}>
            <span>{c.pass ? "✓" : "✗"}</span><span>{c.label}</span><b>{fmtCheck(c.value, c.fmt)}</b><small>目標 ≥ {fmtCheck(c.target, c.fmt)}</small>
          </div>
        ))}
      </div>
      {v.mode === "C" && (
        <div className="hr-breakdown">
          <div className="hr-small">累計淨利 {money(a.m.profitH)} 的來源（持有 {a.m.H} 年）</div>
          {parts.map(([t, x]) => (
            <div key={t} className="hr-bd-row"><span>{t}</span><i className={x >= 0 ? "pos" : "neg"} style={{ width: (Math.abs(x) / max) * 100 + "%" }} /><b className={signClass(x)}>{money(x)}</b></div>
          ))}
        </div>
      )}
      {v.notes.length > 0 && <ul className="hr-verdict-n">{v.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      <p className="hr-small">依你設定的目標與假設判斷，不是投資建議。目標可在「5 出售」的投資目標修改。</p>
    </section>
  );
}

export function Overview({ a, p, pro, onEditMode }) {
  const { m, years } = a;
  const [beginnerTip, setTip] = useState(false);
  const imp = m.prepayImpact, hasPre = !!imp;
  const cash = (
    <Card key="cash" title="① 現金流收益" help="cashflow" className="dash">
      <div className="hr-metrics">
        <Metric big label={hasPre ? "一般營運月現金流（不含提前還款）" : "每月平均淨現金流（稅前）"} value={money(m.monthlyCF)} cls={signClass(m.monthlyCF)} sub={m.rentalTax > 0 ? "稅後 " + money(m.monthlyCFPost) : null} />
        {hasPre && <Metric label="第 1 年實際現金流（含提前還款）" value={money(m.cfPre1)} cls={signClass(m.cfPre1)} sub={`含主動提前還款 ${money(m.prepay1)}，非營運虧損`} />}
        {hasPre && m.afterPrepayYear && <Metric label={`提前還款後第 ${m.afterPrepayYear} 年起月現金流`} value={money(m.monthlyCFAfterPrepay)} cls={signClass(m.monthlyCFAfterPrepay)} />}
        {hasPre && imp.firstYear > 1 && <Metric label={`第 ${imp.firstYear} 年提前還款`} value={money(imp.total)} sub="該年實際現金流會另外減少此金額" />}
        <Metric label={hasPre ? "第 1 年營運現金流（稅前）" : "年度淨現金流（稅前）"} value={money(m.cfOp1)} cls={signClass(m.cfOp1)} sub={m.rentalTax > 0 ? "稅後 " + money(m.cfOpPost1) : null} />
        <Metric label="每月租金" value={money(m.monthlyRent)} />
        <Metric label="每月平均空租損失" value={money(m.vacancyLoss / 12)} />
        <Metric label="每月平均持有成本" value={money((m.opex + m.capex) / 12)} />
        <Metric label={m.extraTotal > 0 ? "每月房貸本息（含額外貸款）" : "每月房貸本息"} value={money(m.annualDebt / 12)} />
        <Metric label="自有資金現金報酬率" help="coc" value={pct(m.coc)} cls={signClass(m.coc)} sub={hasPre ? (m.cocAfterPrepay !== null ? `一般營運年；提前還款後 ${pct(m.cocAfterPrepay)}` : "一般營運年") : m.rentalTax > 0 ? "稅後 " + pct(m.cocPost) : null} />
      </div>
      {hasPre && <p className="hr-small">第 1 年包含主動提前還款 {money(imp.total)}；現金報酬率、權益報酬率、DSCR 與壓力測試都以一般營運年（不含提前還款）計算。</p>}
    </Card>
  );
  const prin = (
    <Card key="prin" title="② 本金累積" help="principal" className="dash">
      <div className="hr-metrics">
        <Metric big label="本年度償還本金" value={money(m.principal1)} sub={hasPre && m.prepay1 > 0 ? `另提前還款 ${money(m.prepay1)}` : null} />
        <Metric label="本年度支付利息" value={money(m.interest1)} />
        <Metric label={`累計償還本金（${m.H} 年）`} value={money(m.cumPrincipalH)} />
        <Metric label={m.extraTotal > 0 ? "第 1 年底剩餘貸款（含額外貸款）" : "第 1 年底剩餘貸款"} value={money(years[0].balance)} />
        <Metric label="第 1 年底房屋淨值" value={money(years[0].equity)} />
        <Metric label="自有資金權益報酬率" help="equityRoi" value={pct(m.equityRoi)} cls={signClass(m.equityRoi)} sub={hasPre ? "一般營運年" : null} />
      </div>
      <p className="hr-small">本金累積屬於房屋權益增加，不是額外收到的現金。</p>
    </Card>
  );
  const appr = (
    <Card key="appr" title="③ 房屋增值" help="appreciation" className="dash">
      <div className="hr-metrics">
        <Metric label="原始購入價格" value={money(m.price)} />
        <Metric big label={`第 ${m.H} 年假設房屋價值`} value={money(m.valueH)} />
        <Metric label="預估房價增值（未實現）" value={money(m.appreciationAmt)} cls={signClass(m.appreciationAmt)} sub={pct(m.appreciationRate)} />
        <Metric label="預估出售成本" value={money(m.sellCostH)} />
        <Metric label="出售稅負估計（未完整計稅）" value={money(m.sellTax)} />
        <Metric label="出售後淨回收資金" help="saleNet" value={money(m.saleNetH)} cls={signClass(m.saleNetH)} />
      </div>
    </Card>
  );
  const order = p.mode === "A" ? [appr, cash, prin] : p.mode === "B" ? [cash, prin, appr] : [cash, prin, appr];
  return (
    <div>
      {p.demo && <Note>這是「示範資料｜標準測試案例」，數字僅供驗收與教學。</Note>}
      {!p.hideVerdict && <ModeVerdict a={a} onEditMode={onEditMode} />}
      <Card title="六大投資報酬率">
        <div className="hr-metrics six">
          <Metric label="① 毛租金投報率" help="grossYield" value={pct(m.grossYield)} />
          <Metric label="② 淨租金投報率" help="netYield" value={pct(m.netYield)} sub={"全成本 " + pct(m.fullCostNetYield)} />
          <Metric label="③ 現金報酬率" help="coc" value={pct(m.coc)} cls={signClass(m.coc)} sub={hasPre ? "一般營運年" : null} />
          <Metric label="④ 權益報酬率" help="equityRoi" value={pct(m.equityRoi)} cls={signClass(m.equityRoi)} sub={hasPre ? "一般營運年" : null} />
          <Metric label={`⑤ 資本增值率（${m.H}年）`} help="appreciation" value={pct(m.appreciationRate)} cls={signClass(m.appreciationRate)} />
          <Metric label="⑥ IRR 年化" help="irr" value={irrText(m.irr, m.irrReason)} cls={signClass(m.irr)} />
        </div>
        <button className="hr-link" onClick={() => setTip(!beginnerTip)}>{beginnerTip ? "收起" : "初學者：這些投報率差在哪？"}</button>
        {beginnerTip && (
          <div className="hr-teach">
            <p>以這間物件為例：毛租金投報率 {pct(m.grossYield)} 只是「滿租年租金 ÷ 房價」。扣掉空租與持有成本後是淨租金投報率 {pct(m.netYield)}；再扣掉房貸本息，一般營運年你每年實際拿到的現金是 {money(m.cfOp1)}{hasPre ? `（第 1 年另外主動提前還款 ${money(imp.total)}，不算營運虧損）` : ""}，相對於拿出來的 {money(m.equity0)}，現金報酬率是 {pct(m.coc)}。</p>
            <p>所以 4% 的毛投報，<b>不代表每年能領到 4% 的現金</b>。</p>
          </div>
        )}
      </Card>
      {order}
      {hasPre && <PrepayImpact m={m} imp={imp} />}
      <Card title={`整體投資分析（持有 ${m.H} 年後出售）`} className="dash total">
        <div className="hr-metrics">
          <Metric label="初期實際投入資金" value={money(m.equity0)} sub={m.extraTotal > 0 ? "已扣除額外貸款 " + money(m.extraTotal) : null} />
          <Metric label="累計淨現金流" value={money(m.cumCF)} cls={signClass(m.cumCF)} />
          <Metric big label="累計投資淨利" value={money(m.profitH)} cls={signClass(m.profitH)} />
          <Metric label="累計 ROI" help="roi" value={pct(m.roiH)} cls={signClass(m.roiH)} />
          <Metric label="IRR 年化報酬率" help="irr" value={irrText(m.irr, m.irrReason)} cls={signClass(m.irr)} />
          <Metric label={`NPV（折現率 ${pct(m.discountRate)}）`} help="npv" value={money(m.npv)} cls={signClass(m.npv)} />
          <Metric label="DSCR" help="dscr" value={m.dscr === null ? "不適用（無房貸）" : m.dscr.toFixed(2)} cls={m.dscr !== null && m.dscr < 1 ? "neg" : ""} />
          {pro && <Metric label="押金（需返還負債）" help="deposit" value={money(m.deposit)} />}
        </div>
        {m.dscr !== null && m.dscr < 1 && <Note kind="warn">DSCR 低於 1：第 1 年房屋營運收益不足以支付房貸本息，需自行補足約 {money(m.opGap1)}{hasPre ? "（不含主動提前還款）" : ""}。{hasPre && m.dscrAfterPrepay !== null ? (m.dscrAfterPrepay >= 1 ? `提前還款後第 ${m.afterPrepayYear} 年起 DSCR 約 ${m.dscrAfterPrepay.toFixed(2)}，營運收益已足以支付房貸。` : `提前還款後第 ${m.afterPrepayYear} 年起 DSCR 約 ${m.dscrAfterPrepay.toFixed(2)}，仍需自行補足約 ${money(Math.max(0, -m.cfAfterPrepay))}／年。`) : ""}</Note>}
        <p className="hr-small">出售淨回收資金已扣除剩餘貸款{m.extraTotal > 0 ? `（含額外貸款餘額 ${money(m.extraBalanceH)}）` : ""}，已償還本金不會再重複計入。稅負為手動估計，未完整計稅。</p>
      </Card>
    </div>
  );
}

export function PrepayImpact({ m, imp }) {
  const [open, setOpen] = useState(false);
  const shown = open ? imp.rows : imp.rows.slice(0, Math.min(imp.rows.length, m.H));
  return (
    <Card title="提前還款影響說明" className="dash">
      <p>你在第 {imp.firstYear} 年主動提前還款 <b>{money(imp.total)}</b>（{imp.loans.map((l) => `${l.name} ${money(l.prepay)}`).join("、")}）。這筆錢會讓第 {imp.firstYear} 年的現金減少，但同時降低貸款餘額與之後的利息，<b>不代表房子每年都在虧損</b>。</p>
      <div className="hr-metrics">
        <Metric label={`第 ${imp.firstYear} 年多拿出的現金`} value={money(imp.total)} cls="neg" />
        <Metric label={`第 ${imp.firstYear} 年底貸款餘額`} value={money(imp.balWith)} sub={`未提前還款為 ${money(imp.balWithout)}`} />
        <Metric label="每月還款" value={money(imp.payAfter)} sub={`原本 ${money(imp.payBefore)}，每月少 ${money(imp.monthlyDrop)}`} cls="pos" />
        {m.afterPrepayYear && <Metric label={`第 ${m.afterPrepayYear} 年起月現金流`} value={money(m.monthlyCFAfterPrepay)} cls={signClass(m.monthlyCFAfterPrepay)} sub={`第 1 年一般營運為 ${money(m.monthlyCF)}`} />}
        <Metric label={`持有 ${m.H} 年內少付利息`} value={money(imp.savedH)} cls="pos" />
        <Metric big label="全期共少付利息" value={money(imp.totalSaved)} cls="pos" />
      </div>
      <p className="hr-small">提前還款於該年最後一期扣除，之後依剩餘期數重新攤還：年期不變、月付降低（{imp.loans.map((l) => `${l.name}仍於第 ${l.payoffWith} 期還清`).join("、")}）。</p>
      <Table cols={[{ k: "year", t: "年" }, { k: "withoutInterest", t: "未提前還款利息", f: money }, { k: "withInterest", t: "提前還款後利息", f: money }, { k: "saved", t: "少付利息", f: money, cls: (r) => (r.saved > 0 ? "pos" : "") }]} rows={shown} />
      {imp.rows.length > m.H && <button className="hr-link" onClick={() => setOpen(!open)}>{open ? "只看持有期間" : `顯示全部 ${imp.rows.length} 年`}</button>}
    </Card>
  );
}

function ExtraLoanCard({ x }) {
  const [open, setOpen] = useState(false);
  const rows = x.sched.rows;
  const totI = rows.reduce((s, r) => s + r.interest, 0);
  const totPre = rows.reduce((s, r) => s + r.prepay, 0);
  const last = rows[rows.length - 1];
  const typeLabel = { annuity: "本息平均攤還", principal: "本金平均攤還", interest: "只繳息、到期還本" }[x.type] || x.type;
  return (
    <Card title={"額外貸款：" + (x.name || "未命名")}>
      <div className="hr-metrics">
        <Metric big label="每月還款（第 1 期）" value={money(rows[0]?.payment || 0)} />
        <Metric label="貸款金額" value={money(x.amount)} />
        <Metric label="利率／年限" value={`${x.rate}%／${x.years} 年`} />
        <Metric label="還款方式" value={typeLabel} />
        <Metric label="總利息" value={money(totI)} />
        {totPre > 0 && <Metric label="提前還款合計" value={money(totPre)} />}
        {totPre > 0 && <Metric label="清償時間" value={`第 ${last.year} 年（第 ${last.m} 期）`} />}
        {x.type === "interest" && last && last.principal > 0 && <Metric label={`第 ${last.year} 年底一次還本`} value={money(last.principal)} cls="warn" />}
      </div>
      <button className="hr-link" onClick={() => setOpen(!open)}>{open ? "收起明細" : "逐月明細"}</button>
      {open && <Table cols={[{ k: "m", t: "期" }, { k: "payment", t: "月付", f: money }, { k: "interest", t: "利息", f: money }, { k: "principal", t: "本金", f: money }, { k: "prepay", t: "提前還款", f: (v) => (v ? money(v) : "") }, { k: "balance", t: "餘額", f: money }]} rows={rows} max={600} />}
    </Card>
  );
}

export function LoanView({ a }) {
  const { m, sched, years } = a;
  const extraCards = (a.extraScheds || []).map((x, i) => <ExtraLoanCard key={i} x={x} />);
  const [monthly, setMonthly] = useState(false);
  const tot = sched.rows.reduce((s, r) => ({ i: s.i + r.interest, p: s.p + r.principal + r.prepay }), { i: 0, p: 0 });
  let ci = 0, cp = 0;
  const ly = [];
  const maxY = sched.rows.length ? sched.rows[sched.rows.length - 1].year : 0;
  for (let y = 1; y <= maxY; y++) {
    const rs = sched.rows.filter((r) => r.year === y);
    const r = rs.reduce((s, x) => ({ pay: s.pay + x.payment, i: s.i + x.interest, p: s.p + x.principal, pre: s.pre + x.prepay }), { pay: 0, i: 0, p: 0, pre: 0 });
    ci += r.i; cp += r.p + r.pre;
    ly.push({ year: y, ...r, ci, cp, bal: rs[rs.length - 1].balance });
  }
  if (!m.loan) return <div><Card title="主房貸"><Note>全額現金購屋，沒有房貸。</Note></Card>{extraCards}</div>;
  const csv = () => download("house-roi-loan-schedule.csv", toCSV([["期數", "年度", "年利率%", "月付", "利息", "本金", "提前還款", "剩餘本金"], ...sched.rows.map((r) => [r.m, r.year, r.rate, Math.round(r.payment), Math.round(r.interest), Math.round(r.principal), Math.round(r.prepay), Math.round(r.balance)])]), "text/csv");
  return (
    <div>
      {m.extraTotal > 0 && (
        <Card title="還款合計">
          <div className="hr-metrics">
            <Metric big label="每月還款合計（第 1 期）" value={money(m.totalMonthlyPayment)} />
            <Metric label="主房貸月付" value={money(m.monthlyPayment)} />
            <Metric label="額外貸款月付" value={money(m.extraMonthlyPayment)} />
            <Metric label="第 1 年還款合計" value={money(m.annualDebt)} />
          </div>
        </Card>
      )}
      <Card title={m.extraTotal > 0 ? "主房貸摘要" : "貸款摘要"}>
        <div className="hr-metrics">
          <Metric big label="每月房貸（第 1 期）" value={money(m.monthlyPayment)} />
          {m.afterGracePayment !== null && <Metric label="寬限期後月付" value={money(m.afterGracePayment)} cls="warn" />}
          <Metric label="貸款金額" value={money(m.loan)} sub={"貸款成數 " + pct(m.ltv)} />
          <Metric label="第 1 年房貸" value={money(a.years[0].debt - (a.years[0].extraDebt || 0))} />
          <Metric label="總利息" value={money(tot.i)} />
          <Metric label="貸款清償" value={payoffDate(m.payoffMonth)} />
        </div>
      </Card>
      <Card title="每年本金與利息">
        <Chart type="stack" labels={ly.map((r) => r.year + "")} series={[{ name: "本金", color: C.green, data: ly.map((r) => r.p + r.pre) }, { name: "利息", color: C.gold, data: ly.map((r) => r.i) }]} />
      </Card>
      <Card title={m.extraTotal > 0 ? "主房貸還款明細" : "還款明細"} right={<button className="hr-btn ghost sm" onClick={csv}><Download size={15} />CSV</button>}>
        <Seg small options={[{ value: false, label: "逐年" }, { value: true, label: "逐月（完整）" }]} value={monthly} onChange={setMonthly} />
        {monthly ? (
          <Table cols={[{ k: "m", t: "期" }, { k: "payment", t: "月付", f: money }, { k: "interest", t: "利息", f: money }, { k: "principal", t: "本金", f: money }, { k: "prepay", t: "提前還款", f: (v) => (v ? money(v) : "") }, { k: "balance", t: "餘額", f: money }]} rows={sched.rows} max={600} />
        ) : (
          <Table cols={[{ k: "year", t: "年" }, { k: "pay", t: "房貸", f: money }, { k: "p", t: "本金", f: money }, { k: "i", t: "利息", f: money }, { k: "pre", t: "提前還款", f: (v) => (v ? money(v) : "") }, { k: "cp", t: "累計本金", f: money }, { k: "ci", t: "累計利息", f: money }, { k: "bal", t: "剩餘貸款", f: money }]} rows={ly} />
        )}
        {years && null}
      </Card>
      {extraCards}
    </div>
  );
}

export function MaxPriceView({ p, set }) {
  const [mode, setMode] = useState(p.mode === "A" ? "flipProfit" : "netYield");
  const [fullCost, setFull] = useState(false);
  const [scaleCosts, setScale] = useState(true);
  const t = p.targets || {};
  const target = { netYield: t.netYield, monthlyCF: t.monthlyCF, coc: t.coc, flipProfit: t.flipProfit ?? 500000, flipYield: t.flipYield ?? 10 }[mode];
  const r = useMemo(() => maxPrice(p, mode, target, { fullCost, scaleCosts }), [p, mode, target, fullCost, scaleCosts]);
  const mk = p.market || {};
  const range = mk.unitP25 > 0 && mk.unitP75 > 0 && p.area > 0 ? `${wan(mk.unitP25 * p.area)} ～ ${wan(mk.unitP75 * p.area)}` : mk.unitP50 > 0 && p.area > 0 ? `中位數約 ${wan(mk.unitP50 * p.area)}` : "尚未提供市場行情";
  return (
    <div>
      <Card title="反推條件" help="maxPrice">
        <Seg small options={[{ value: "netYield", label: "目標淨投報" }, { value: "monthlyCF", label: "目標月現金流" }, { value: "coc", label: "目標現金報酬" }, { value: "flipProfit", label: "價差：出售淨利" }, { value: "flipYield", label: "價差：年化報酬" }]} value={mode} onChange={setMode} />
        <div className="hr-grid">
          {mode === "netYield" && <NumField label="目標淨租金投報率" unit="%" value={t.netYield} onChange={(v) => set({ targets: { ...t, netYield: v } })} />}
          {mode === "monthlyCF" && <NumField label="每月希望剩餘現金" unit="元" value={t.monthlyCF} onChange={(v) => set({ targets: { ...t, monthlyCF: v } })} />}
          {mode === "coc" && <NumField label="目標現金報酬率" unit="%" value={t.coc} onChange={(v) => set({ targets: { ...t, coc: v } })} />}
          {mode === "flipProfit" && <NumField label="目標出售淨利" wan unit="萬" value={target} onChange={(v) => set({ targets: { ...t, flipProfit: v } })} />}
          {mode === "flipYield" && <NumField label="目標年化報酬率" unit="%" value={target} onChange={(v) => set({ targets: { ...t, flipYield: v } })} />}
        </div>
        {mode === "coc" && <div className="hr-chips">{[2, 3, 4, 5, 6].map((v) => <button key={v} className={"hr-chip" + (+t.coc === v ? " on" : "")} onClick={() => set({ targets: { ...t, coc: v } })}>{v}%</button>)}</div>}
        {mode === "netYield" && <label className="hr-check"><input type="checkbox" checked={fullCost} onChange={(e) => setFull(e.target.checked)} />採全成本投報率（含購入成本，數值求解）</label>}
        <label className="hr-check"><input type="checkbox" checked={scaleCosts} onChange={(e) => setScale(e.target.checked)} />購入交易成本隨價格等比例調整</label>
        {(mode === "flipProfit" || mode === "flipYield") && <p className="hr-small">價差型：以預估出售總價 {p.salePrice > 0 ? money(p.salePrice) : "（尚未輸入）"} 在第 {p.holdYears} 年出售，扣除持有期間現金流、買賣成本與稅負後反推。年化報酬率＝(1＋累計 ROI)^(1／持有年數)－1。</p>}
        <p className="hr-small">使用目前輸入的貸款成數 {pct(p.price > 0 ? (p.price - p.downPayment) / p.price : 0)}、利率 {p.loanRate}%、{p.loanYears} 年、租金、空租及持有成本。</p>
      </Card>
      {r.ok ? (
        <Card title="反推結果">
          <div className="hr-metrics">
            <Metric label="房屋目前開價" value={money(r.asking)} />
            <Metric label="市場相似成交價格區間" value={range} />
            <Metric big label="符合目標的最高買入價格" value={money(r.price)} sub={wan(r.price)} cls="gold" />
            <Metric label="開價與目標價差距" value={money(r.gap)} cls={r.gap > 0 ? "neg" : "pos"} />
            <Metric label="所需降價金額" value={money(r.cut)} />
            <Metric label="所需降價比例" value={pct(r.cutPct)} />
            <Metric label="預估頭期款" value={money(r.down)} />
            <Metric label="預估每月房貸" value={money(r.monthlyPayment)} />
            <Metric label="預估每月現金流" value={money(r.monthlyCF)} cls={signClass(r.monthlyCF)} />
            {(mode === "flipProfit" || mode === "flipYield") && <Metric label={`第 ${r.H} 年出售淨利`} value={money(r.profitH)} cls={signClass(r.profitH)} />}
            {(mode === "flipProfit" || mode === "flipYield") && <Metric label="年化報酬率" value={pct(r.annualizedH)} />}
          </div>
          {r.gap <= 0 ? <Note kind="good">目前開價已低於目標價格，符合你設定的投資目標。</Note> : <Note kind="warn">需議價 {pct(r.cutPct)}（{money(r.cut)}）才符合目標。</Note>}
          <p className="hr-small">收益模型反推價格不是正式不動產鑑價；市場成交行情與投資目標價格分開呈現。</p>
        </Card>
      ) : <Note kind="warn">{r.reason}</Note>}
    </div>
  );
}

export function BreakEvenView({ p }) {
  const b = useMemo(() => breakEven(p), [p]);
  if (!b.ok) return <Note kind="warn">{b.reason}</Note>;
  return (
    <div>
      <Card title="現金流損益兩平">
        <div className="hr-metrics">
          <Metric big label="損益兩平月租金" value={b.rent === null ? b.rentNote : money(b.rent)} />
          <Metric label="最高可承受空租" value={b.maxVacancy === null ? b.vacNote : b.maxVacancy.toFixed(2) + " 個月/年"} cls={b.maxVacancy === null ? "neg" : ""} />
          <Metric label="最高可承受房貸利率" value={b.maxRate === null ? b.rateNote : b.maxRate.toFixed(2) + "%"} sub={b.maxRate !== null ? b.rateNote : null} cls={b.maxRate === null && b.rateNote.includes("無法") ? "neg" : ""} />
          <Metric label={`第 ${b.H} 年損益兩平出售價`} value={money(b.salePrice)} sub={wan(b.salePrice)} />
        </div>
        <p className="hr-small">損益兩平月租金＝（年度房貸本息＋年度持有成本＋資本支出＋所得稅估計）÷ 年度實際出租月數。出售價已含出售成本比例與你輸入的稅負估計。</p>
      </Card>
      <Card title="資金安全準備">
        <p className="hr-small">以「完全收不到租金」時每月需支付的房貸＋持有成本＋資本支出 {money(b.monthlyNeed)} 計算。</p>
        <div className="hr-metrics">
          {b.reserves.map((r) => <Metric key={r.months} label={`${r.months} 個月預備金`} value={money(r.amount)} big={r.months === 6} />)}
        </div>
        {p.reserve > 0 && <p className="hr-small">你目前設定的預備金 {money(p.reserve)}，約可支應 {b.monthlyNeed > 0 ? (p.reserve / b.monthlyNeed).toFixed(1) : "—"} 個月。</p>}
      </Card>
    </div>
  );
}

export function SimView({ p }) {
  const [Y, setY] = useState(Math.max(10, +p.holdYears || 10));
  const a = useMemo(() => analyze({ ...p, holdYears: Y }), [p, Y]);
  if (a.errors.length) return <Note kind="warn">{a.errors.join("；")}</Note>;
  const ys = a.years, lb = ys.map((r) => r.year + "");
  const csv = () => download("house-roi-simulation.csv", toCSV([["年度", "年初房屋價值", "年底房屋價值", "年度租金", "空租損失", "持有成本", "資本支出", "房貸本金", "房貸利息", "營運現金流", "提前還款", "實際現金流", "累計現金流", "剩餘貸款", "房屋淨值", "當年出售淨回收", "累計投資損益", "IRR%"], ...ys.map((r) => [r.year, r.valueStart, r.value, r.gross, r.vacancyLoss, r.opex, r.capex, r.principal, r.interest, r.opCF, r.prepay, r.cf, r.cum, r.balance, r.equity, r.saleNet, r.profit, r.irr === null ? r.irrReason : (r.irr * 100).toFixed(2)].map((v) => (typeof v === "number" ? Math.round(v) : v)))]), "text/csv");
  return (
    <div>
      <Card title="模擬年數" right={<button className="hr-btn ghost sm" onClick={csv}><Download size={15} />CSV</button>}>
        <Seg small options={[1, 3, 5, 10, 15, 20, 30].map((y) => ({ value: y, label: y + "年" }))} value={Y} onChange={setY} />
        <input className="hr-range" type="range" min="1" max="40" value={Y} onChange={(e) => setY(+e.target.value)} aria-label="模擬年數" />
        <p className="hr-small">模擬 {Y} 年。貸款清償後房貸支出自動歸零。</p>
      </Card>
      <Card title="1. 房屋價值與剩餘貸款"><Chart labels={lb} series={[{ name: "房屋價值", color: C.green, data: ys.map((r) => r.value) }, { name: "剩餘貸款", color: C.gold, data: ys.map((r) => r.balance), dash: true }]} /></Card>
      <Card title="2. 房屋淨值累積"><Chart type="bar" labels={lb} series={[{ name: "房屋淨值", color: C.green, data: ys.map((r) => r.equity) }]} /></Card>
      <Card title="3. 每年淨現金流"><Chart type="bar" labels={lb} series={[{ name: "實際現金流（含提前還款）", signed: true, data: ys.map((r) => r.cf) }]} />{ys.some((r) => r.prepay > 0) && <p className="hr-small">有提前還款的年度，實際現金流會包含該筆還款；營運現金流請見下方逐年明細。</p>}</Card>
      <Card title="4. 本金與利息"><Chart type="stack" labels={lb} series={[{ name: "本金", color: C.green, data: ys.map((r) => r.principal + r.prepay) }, { name: "利息", color: C.gold, data: ys.map((r) => r.interest) }]} /></Card>
      <Card title="5. 累計投資損益（假設當年出售）"><Chart type="bar" labels={lb} series={[{ name: "累計投資損益", signed: true, data: ys.map((r) => r.profit) }]} /></Card>
      <Card title="6. 出售年份與 IRR"><Chart labels={lb} pctAxis format={(v) => pct(v)} series={[{ name: "IRR", color: C.blue, data: ys.map((r) => r.irr) }]} /></Card>
      <Card title="7. 初期資金與最終回收資金"><Chart type="bar" labels={lb} series={[{ name: "初期投入", color: C.grey, data: ys.map(() => a.m.equity0) }, { name: "累計現金流＋出售淨回收", color: C.green, data: ys.map((r) => r.cum + r.saleNet) }]} /></Card>
      <Card title="逐年明細">
        <Table cols={[{ k: "year", t: "年" }, { k: "value", t: "房屋價值", f: money }, { k: "gross", t: "租金", f: money }, { k: "vacancyLoss", t: "空租損失", f: money }, { k: "opex", t: "持有成本", f: money }, { k: "principal", t: "本金", f: money }, ...YEAR_CF_COLS, { k: "cum", t: "累計現金流", f: money }, { k: "equity", t: "淨值", f: money }, { k: "saleNet", t: "出售淨回收", f: money }, { k: "profit", t: "累計損益", f: money, cls: (r) => signClass(r.profit) }, { k: "irr", t: "IRR", f: (v, r) => irrText(v, r.irrReason) }]} rows={ys} />
      </Card>
    </div>
  );
}

const SC_FIELDS = [["appreciation", "房價年漲跌 %"], ["rentFactor", "租金倍數"], ["vacancyMonths", "空租月數"], ["rateDelta", "利率增減 (百分點)"], ["costFactor", "持有成本倍數"]];

export function StressView({ p }) {
  const [sc, setSc] = useState(() => {
    const s = JSON.parse(JSON.stringify(SCENARIOS));
    if (p.rent > 0 && p.rentLow > 0) s.conservative.rentFactor = +(p.rentLow / p.rent).toFixed(4);
    if (p.rent > 0 && p.rentHigh > 0) s.optimistic.rentFactor = +(p.rentHigh / p.rent).toFixed(4);
    return s;
  });
  const res = useMemo(() => stressTest(p, sc), [p, sc]);
  const singles = useMemo(() => singleTests(p), [p]);
  const keys = ["conservative", "base", "optimistic"];
  const row = (label, f, cls) => <tr><th>{label}</th>{keys.map((k) => <td key={k} className={cls ? cls(res[k]) : ""}>{res[k] && res[k].monthlyCF !== undefined ? f(res[k]) : NA}</td>)}</tr>;
  const upd = (k, f, v) => setSc({ ...sc, [k]: { ...sc[k], [f]: v } });
  return (
    <div>
      <Note>以下為情境假設，不是市場預測。所有數字都可以修改。</Note>
      <Card title="三種情境比較">
        <div className="hr-table-wrap">
          <table className="hr-table sc">
            <thead><tr><th></th>{keys.map((k) => <th key={k}>{sc[k].label}</th>)}</tr></thead>
            <tbody>
              {row("每月淨現金流", (r) => money(r.monthlyCF), (r) => signClass(r?.monthlyCF))}
              {row("每年需額外投入", (r) => money(r.annualGap))}
              {row("最低資金準備", (r) => money(r.minReserve))}
              {row(`第 ${p.holdYears} 年房屋淨值`, (r) => money(r.equityH))}
              {row("出售淨利", (r) => money(r.profitH), (r) => signClass(r?.profitH))}
              {row("IRR", (r) => irrText(r.irr, r.irrReason))}
              {row("DSCR", (r) => (r.dscr === null ? "不適用" : r.dscr.toFixed(2)), (r) => (r?.dscr !== null && r?.dscr < 1 ? "neg" : ""))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="調整情境假設">
        {["conservative", "optimistic"].map((k) => (
          <div key={k}><b className="hr-sub">{sc[k].label}情境</b>
            <div className="hr-grid">{SC_FIELDS.map(([f, t]) => <NumField key={f} label={t} value={sc[k][f]} onChange={(v) => upd(k, f, v)} />)}</div>
          </div>
        ))}
        <p className="hr-small">基準情境使用目前輸入條件。租金倍數 0.8 代表租金減少 20%。</p>
      </Card>
      <Card title="單項壓力測試">
        <Table cols={[{ k: "label", t: "情境" }, { k: "monthlyCF", t: "月現金流", f: money, cls: (r) => signClass(r.monthlyCF) }, { k: "annualGap", t: "年缺口", f: money }, { k: "profitH", t: "出售淨利", f: (v) => money(v), cls: (r) => signClass(r.profitH) }, { k: "irr", t: "IRR", f: (v, r) => irrText(v, r.irrReason) }, { k: "dscr", t: "DSCR", f: (v) => (v === null || v === undefined ? "不適用" : v.toFixed(2)) }]} rows={singles} />
      </Card>
    </div>
  );
}

export function HealthView({ p, weights }) {
  const w = weights || DEFAULT_WEIGHTS;
  const h = useMemo(() => healthScore(p, w), [p, w]);
  return (
    <div>
      <Card title="投資健康度" help="health">
        <div className="hr-score">
          <div className={"hr-score-n" + (h.score === null ? " na" : "")}>{h.score === null ? "—" : Math.round(h.score)}</div>
          <div><b>{h.level}</b><p className="hr-small">此評分僅代表與你設定目標的符合程度，不代表專業鑑價、投資推薦或獲利保證。</p></div>
        </div>
        {h.reason && <Note kind="warn">{h.reason}</Note>}
      </Card>
      {h.items.map((i) => (
        <Card key={i.key} title={`${i.label}（權重 ${i.weight}）`}>
          <div className="hr-bar"><i style={{ width: (i.ratio === null ? 0 : i.ratio * 100) + "%" }} /></div>
          <p><b>{i.ratio === null ? "未評估" : `得分 ${i.score.toFixed(1)}（達成 ${(i.ratio * 100).toFixed(0)}%）`}</b>　{i.why}</p>
          <p className="hr-small">規則：{i.rule}</p>
        </Card>
      ))}
      <Card title="調整權重">
        <div className="hr-grid">
          {Object.entries({ price: "市場買入價格", yield: "淨租金投報率", cashflow: "現金流穩定性", debt: "貸款及償債", risk: "風險承受", data: "資料可信度" }).map(([k, t]) => (
            <NumField key={k} label={t} unit="分" value={w[k]} min={0} onChange={(v) => setSettings({ weights: { ...w, [k]: v } })} />
          ))}
        </div>
        <button className="hr-btn ghost sm" onClick={() => setSettings({ weights: { ...DEFAULT_WEIGHTS } })}>恢復預設權重</button>
        <p className="hr-small">權重會自動換算為總分 100。<Help title="評分方式" text="每一項的得分＝達成比例 × 該項權重 ÷ 權重總和 × 100。缺少任何一項的資料時，總分顯示「評估未完成」。" /></p>
      </Card>
    </div>
  );
}

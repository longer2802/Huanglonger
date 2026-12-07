// 進銷分析表：每日／每週／每月的進貨量與銷貨量，點一列看各產品明細。
import { useState } from "react";
import { md, today, weekday } from "../lib/dates";
import { aggregate, money, periodEnd, productBreakdown, qtyText, recentPeriods, round2, type Period } from "../lib/logic";
import { useData } from "../lib/store";
import { Empty } from "../ui";

const N: Record<Period, number> = { day: 14, week: 8, month: 6 };
const LABEL: Record<Period, string> = { day: "每日", week: "每週", month: "每月" };

function keyLabel(k: string, p: Period) {
  if (p === "day") return `${md(k)}（${weekday(k)}）`;
  if (p === "week") return `${md(k)}～${md(periodEnd(k, "week"))}`;
  return `${k.slice(0, 4)} 年 ${Number(k.slice(5, 7))} 月`;
}

export default function Analysis() {
  const d = useData()!;
  const [period, setPeriod] = useState<Period>("day");
  const [sel, setSel] = useState<string | null>(null);
  const now = today();
  const keys = recentPeriods(now, period, N[period]);
  const rows = aggregate(d.movements, period, keys);
  const max = Math.max(1, ...rows.map((r) => Math.max(r.inAmount, r.outAmount)));
  const tot = rows.reduce((a, r) => ({ inQty: a.inQty + r.inQty, outQty: a.outQty + r.outQty, inAmount: a.inAmount + r.inAmount, outAmount: a.outAmount + r.outAmount }), { inQty: 0, outQty: 0, inAmount: 0, outAmount: 0 });
  const cur = sel && keys.includes(sel) ? sel : keys[0];
  const detail = productBreakdown(d.movements, d.products, cur, periodEnd(cur, period));
  return (
    <div className="page">
      <h1>進銷分析</h1>
      <div className="seg" role="tablist" aria-label="期間">
        {(["day", "week", "month"] as Period[]).map((p) => (
          <button
            key={p}
            role="tab"
            aria-selected={period === p}
            className={period === p ? "on" : ""}
            onClick={() => {
              setPeriod(p);
              setSel(null);
            }}
          >
            {LABEL[p]}
          </button>
        ))}
      </div>
      <div className="legend small">
        <span className="lg">
          <span className="dot dot-in" /> 進貨
        </span>
        <span className="lg">
          <span className="dot dot-out" /> 銷貨
        </span>
        <span className="lg-note">金額以當時進貨單價計算；盤點調整不計入</span>
      </div>
      <div className="card table-card">
        <table className="tbl">
          <thead>
            <tr>
              <th>{period === "day" ? "日期" : period === "week" ? "週" : "月份"}</th>
              <th>進貨量</th>
              <th>銷貨量</th>
              <th className="bar-col">金額</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className={r.key === cur ? "sel" : ""} onClick={() => setSel(r.key)}>
                <td>{keyLabel(r.key, period)}</td>
                <td className="num">{r.inQty ? qtyText(r.inQty) : "—"}</td>
                <td className="num">{r.outQty ? qtyText(r.outQty) : "—"}</td>
                <td className="bar-col">
                  <div className="hbar in" style={{ width: `${(r.inAmount / max) * 100}%` }} title={`進貨 ${money(r.inAmount)}`} />
                  <div className="hbar out" style={{ width: `${(r.outAmount / max) * 100}%` }} title={`銷貨 ${money(r.outAmount)}`} />
                  <small className="muted">
                    {money(r.inAmount)}／{money(r.outAmount)}
                  </small>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>合計</td>
              <td className="num">{qtyText(tot.inQty)}</td>
              <td className="num">{qtyText(tot.outQty)}</td>
              <td className="bar-col">
                <small>
                  {money(round2(tot.inAmount))}／{money(round2(tot.outAmount))}
                </small>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <section className="card">
        <h2>{keyLabel(cur, period)} 各產品明細</h2>
        {!detail.length ? (
          <Empty>這段期間沒有進貨或銷貨</Empty>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>產品</th>
                <th>進貨</th>
                <th>銷貨</th>
              </tr>
            </thead>
            <tbody>
              {detail.map((x) => (
                <tr key={x.id}>
                  <td>{x.name}</td>
                  <td className="num">
                    {x.inQty ? `${qtyText(x.inQty)} ${x.unit}` : "—"}
                    {x.inAmount > 0 && <small className="muted block">{money(x.inAmount)}</small>}
                  </td>
                  <td className="num">
                    {x.outQty ? `${qtyText(x.outQty)} ${x.unit}` : "—"}
                    {x.outAmount > 0 && <small className="muted block">{money(x.outAmount)}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

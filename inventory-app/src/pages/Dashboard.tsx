import { useState } from "react";
import { AlertTriangle, ChevronRight, Download, TrendingUp, Activity } from "lucide-react";
import { daysSinceBackup } from "../lib/backup";
import { backupNow } from "./More";
import { md, today } from "../lib/dates";
import { aggregate, inventoryValue, isLow, money, pctChange, priceIncreases, priceTrends, qtyText, recentPeriods, suggestQty, volatileProducts } from "../lib/logic";
import { loadDemo, useData } from "../lib/store";
import { Pct, Spark, errToast, toast } from "../ui";

export default function Dashboard() {
  const d = useData()!;
  const [allUp, setAllUp] = useState(false);
  const [, bump] = useState(0);
  const now = today();
  if (!d.products.length) {
    return (
      <div className="page">
        <h1>歡迎使用進銷存</h1>
        <div className="card">
          <p>三個步驟開始：</p>
          <ol className="steps">
            <li>
              到 <a href="#/locations">庫存位置</a> 建立工作台、冰箱區、庫房等區塊
            </li>
            <li>
              到 <a href="#/suppliers">供應商</a> 新增廠商
            </li>
            <li>
              到 <a href="#/products">產品</a> 新增食材與耗材
            </li>
          </ol>
          <p className="muted small">資料只存在這台裝置的瀏覽器，不需要帳號密碼。記得定期到「更多 → 備份・匯出・匯入」匯出備份。</p>
          <button className="btn" onClick={() => loadDemo().then(() => toast("已載入範例資料"), errToast)}>
            先看範例資料
          </button>
        </div>
      </div>
    );
  }
  const low = d.products.filter(isLow).sort((a, b) => a.stock - (a.minStock ?? 0) - (b.stock - (b.minStock ?? 0)));
  const vol = volatileProducts(d, d.settings, now);
  const ups = priceIncreases(d.priceChanges);
  const trends = priceTrends(d, now, 30).slice(0, 8);
  const [td] = aggregate(d.movements, "day", recentPeriods(now, "day", 1));
  const name = (id: string) => d.products.find((p) => p.id === id);
  const food = d.products.filter((p) => p.category === "食材").length;
  const since = daysSinceBackup(now);
  return (
    <div className="page">
      {(since == null || since >= 7) && (
        <div className="backup-tip">
          <span className="grow">
            <b>{since == null ? "還沒備份過資料" : `已經 ${since} 天沒備份`}</b>
            <small className="muted block">資料只存在這台裝置，匯出備份檔存到雲端或 LINE 比較安心</small>
          </span>
          <button
            className="btn btn-sm btn-primary"
            onClick={() => {
              backupNow();
              bump((x) => x + 1);
            }}
          >
            <Download size={16} /> 立即備份
          </button>
        </div>
      )}
      <div className="stats">
        <div className="stat">
          <small>總庫存價值</small>
          <b>{money(inventoryValue(d.products))}</b>
        </div>
        <div className="stat">
          <small>產品數</small>
          <b>{d.products.length}</b>
          <small className="muted">
            食材 {food}・耗材 {d.products.length - food}
          </small>
        </div>
        <a className={`stat ${low.length ? "stat-warn" : ""}`} href="#/in?low=1">
          <small>低庫存</small>
          <b>{low.length}</b>
          <small className="muted">{low.length ? "點這裡去叫貨" : "庫存充足"}</small>
        </a>
      </div>

      <div className="today-line">
        今天：進貨 {qtyText(td.inQty)}（{money(td.inAmount)}）・銷貨 {qtyText(td.outQty)}（{money(td.outAmount)}）
        <a href="#/analysis">
          分析 <ChevronRight size={14} />
        </a>
      </div>

      <section className="card">
        <h2>
          <AlertTriangle size={18} className="warn-ic" /> 低庫存項目
        </h2>
        {!low.length ? (
          <p className="muted">沒有低於最低警告量的產品。</p>
        ) : (
          <>
            <ul className="rows">
              {low.map((p) => (
                <li key={p.id}>
                  <span className="grow">{p.name}</span>
                  <span className="low-txt">
                    {qtyText(p.stock)}／{qtyText(p.minStock!)} {p.unit}
                  </span>
                  <span className="muted small">建議叫 {qtyText(suggestQty(p))}</span>
                </li>
              ))}
            </ul>
            <a className="btn btn-primary btn-block" href="#/in?low=1">
              帶入建議量去進貨
            </a>
          </>
        )}
      </section>

      <section className="card">
        <h2>
          <Activity size={18} className="warn-ic" /> 高波動原物料
        </h2>
        <p className="muted small">
          {d.settings.volatilityDays} 天內價格異動 {d.settings.volatilityCount} 次以上（可在「更多 → 備份・匯出・匯入」調整）
        </p>
        {!vol.length ? (
          <p className="muted">目前沒有高波動的原物料。</p>
        ) : (
          <ul className="rows">
            {vol.map((v) => (
              <li key={v.product.id}>
                <span className="grow">
                  <b>{v.product.name}</b> <span className="tag tag-warn">高波動</span>
                  <br />
                  <small className="muted">
                    異動 {v.count} 次・{money(v.min)}～{money(v.max)}（差 {v.swing ?? 0}%）
                  </small>
                </span>
                <Spark points={[v.changes[0].oldPrice, ...v.changes.map((c) => c.newPrice)]} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>
          <TrendingUp size={18} className="up-txt" /> 原物料調漲紀錄
        </h2>
        {!ups.length ? (
          <p className="muted">還沒有調漲紀錄。進貨時輸入新的單價，或修改產品的進貨單價，就會自動記錄。</p>
        ) : (
          <>
            <ul className="rows">
              {(allUp ? ups : ups.slice(0, 8)).map((c) => (
                <li key={c.id}>
                  <span className="muted small date">{md(c.date)}</span>
                  <span className="grow">{name(c.productId)?.name ?? "（已刪除）"}</span>
                  <span>
                    {money(c.oldPrice)} → <b>{money(c.newPrice)}</b>
                  </span>
                  <Pct v={pctChange(c.oldPrice, c.newPrice)} />
                </li>
              ))}
            </ul>
            {ups.length > 8 && (
              <button className="link" onClick={() => setAllUp(!allUp)}>
                {allUp ? "收合" : `顯示全部 ${ups.length} 筆`}
              </button>
            )}
          </>
        )}
      </section>

      <section className="card">
        <h2>原物料價格趨勢（30 天）</h2>
        {!trends.length ? (
          <p className="muted">30 天內沒有價格變動。</p>
        ) : (
          <ul className="rows">
            {trends.map((t) => (
              <li key={t.product.id}>
                <span className="grow">
                  {t.product.name}
                  <br />
                  <small className="muted">
                    {money(t.series[0].price)} → {money(t.product.price)}
                  </small>
                </span>
                <Spark points={t.series.map((x) => x.price)} />
                <Pct v={t.change} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

import { useMemo, useRef, useState } from "react";
import { ExternalLink, RefreshCw, Upload, Copy, Trash2, GitCompare, History, Plus, Printer, Image, Link2, Download, Moon, Sun } from "lucide-react";
import { analyze, compareRows, demoProperty, healthScore, CALC_VERSION } from "./finance.js";
import { COUNTIES, TYPES, SOURCES, importMoiCSV, MIN_SAMPLES, fetchLatestCounty, seasonLabel, COUNTY_CODE } from "./market.js";
import { SNAPSHOT, SNAPSHOT_PERIOD } from "./marketData.js";
import { MarketMap, MapLegend } from "./map.jsx";
import { useStore, createProperty, updateProperty, deleteProperty, duplicateProperty, toggleCompare, saveVersion, restoreVersion, saveMarket, deleteMarket, setSettings, exportBackup, importBackup, wipeAll, setCurrent, STATUSES } from "./store.js";
import { Card, Metric, Note, Seg, Select, NumField, TextField, Table, Chart, download, toCSV } from "./ui.jsx";
import { money, pct, wan, signClass, num0 } from "./fmt.js";
import { Overview, BreakEvenView, MaxPriceView, StressView, HealthView } from "./results.jsx";

function rentNote(m) {
  if (!m) return null;
  if (m.samples > 0 && m.samples < MIN_SAMPLES) return <b className="warn">資料不足，僅供參考</b>;
  return null;
}

const LIVE_KEY = "hr-live-moi";
const readLive = () => { try { return JSON.parse(localStorage.getItem(LIVE_KEY) || "{}"); } catch { return {}; } };

function DistrictMap({ county, setCounty, district, setDistrict, cur }) {
  const [live, setLive] = useState(readLive);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const L = live[county];
  const rows = useMemo(() => (L
    ? L.stats.filter((x) => x.type === "住宅" && x.unitP50 > 0)
    : SNAPSHOT.filter((x) => x.county === county)
  ).slice().sort((a, b) => b.unitP50 - a.unitP50), [L, county]);
  const sel = rows.find((r) => r.district === district) || (rows.length === 1 && rows[0].district === county ? rows[0] : null);
  const srcText = L ? `內政部實價登錄 ${seasonLabel(L.season)}（${new Date(L.fetchedAt).toLocaleDateString("zh-TW")} 線上更新，交易日期近 12 個月）` : `內建快照：內政部實價登錄 ${SNAPSHOT_PERIOD}`;
  const refresh = async () => {
    setBusy(true); setMsg(null);
    const r = await fetchLatestCounty(county);
    setBusy(false);
    if (!r.ok) { setMsg({ kind: "warn", t: r.reason + "。目前仍顯示內建快照。" }); return; }
    const next = { ...readLive(), [county]: { season: r.season, fetchedAt: r.fetchedAt, stats: r.stats.filter((x) => x.type === "住宅" || x.type === "全部").map(({ district, type, samples, unitP25, unitP50, unitP75, totalP50, periodStart, periodEnd }) => ({ district, type, samples, unitP25, unitP50, unitP75, totalP50, periodStart, periodEnd })) } };
    try { localStorage.setItem(LIVE_KEY, JSON.stringify(next)); } catch { /* 無痕模式 */ }
    setLive(next);
    setMsg({ kind: "good", t: `已取得 ${county} ${seasonLabel(r.season)} 官方資料：讀取 ${r.log.total} 筆，保留 ${r.log.kept} 筆（排除特殊交易 ${r.log.special}、純土地 ${r.log.landOnly}）。` });
  };
  const apply = (m) => {
    if (!cur) { alert("請先在首頁建立或選擇一個物件"); return; }
    updateProperty(cur.id, { market: { unitP25: m.unitP25 || null, unitP50: m.unitP50, unitP75: m.unitP75 || null, samples: m.samples, sourceType: "official", period: `${county}${m.district} 住宅 ${srcText}` } });
    alert("已套用到「" + (cur.name || "目前物件") + "」，可在試算中再手動修改。");
  };
  return (
    <>
      <Card title="區域行情地圖（住宅每坪成交單價中位數）">
        <div className="hr-grid">
          <Select label="縣市" value={county} onChange={setCounty} options={Object.keys(COUNTY_CODE)} />
          <Select label="行政區" value={district} onChange={setDistrict} options={["", ...(COUNTIES[county] || [])]} />
        </div>
        <MarketMap county={county} rows={rows} selected={district} onPick={setDistrict} />
        <MapLegend rows={rows} />
        <p className="hr-small">資料：{srcText}。住宅＝電梯大樓、華廈、公寓、透天厝、套房；已扣除車位價格與面積，並排除特殊交易與純土地交易。樣本少於 {MIN_SAMPLES} 筆的區以斜體標示，僅供參考。點地圖上的區可查看細節。</p>
        <div className="hr-row wrap">
          <button className="hr-btn" disabled={busy} onClick={refresh}><RefreshCw size={16} className={busy ? "spin" : ""} />{busy ? "下載官方資料中…" : `更新 ${county} 最新官方資料`}</button>
          {L && <button className="hr-btn ghost sm" onClick={() => { const n = { ...readLive() }; delete n[county]; try { localStorage.setItem(LIVE_KEY, JSON.stringify(n)); } catch { /* 無痕模式 */ } setLive(n); setMsg(null); }}>改回內建快照</button>}
        </div>
        {msg && <Note kind={msg.kind}>{msg.t}</Note>}
      </Card>
      {sel && (
        <Card title={`${county}${sel.district === county ? "" : sel.district}｜住宅行情`}>
          <div className="hr-metrics">
            <Metric label="每坪單價中位數" value={wan(sel.unitP50)} big />
            <Metric label="P25～P75" value={`${wan(sel.unitP25)}～${wan(sel.unitP75)}`} />
            <Metric label="總價中位數" value={sel.totalP50 ? wan(sel.totalP50) : "—"} />
            <Metric label="樣本數" value={num0(sel.samples) + " 筆"} />
          </div>
          {sel.samples < MIN_SAMPLES && <Note kind="warn">樣本數不足 {MIN_SAMPLES} 筆，僅供參考。</Note>}
          <button className="hr-btn ghost sm" onClick={() => apply(sel)}>套用到目前物件</button>
        </Card>
      )}
      <Card title={`${county} 各區住宅單價中位數（${rows.length} 區）`}>
        {rows.length === 0 ? <p className="hr-small">此縣市沒有足夠的住宅成交資料。</p> : (
          <div className="hr-dtable">
            {rows.map((r) => (
              <button key={r.district} className={"hr-drow" + (r.district === district ? " on" : "")} onClick={() => setDistrict(r.district)}>
                <span>{r.district}</span><b>{wan(r.unitP50)}</b><span className="hr-small">{num0(r.samples)} 筆{r.samples < MIN_SAMPLES ? "・不足" : ""}</span>
              </button>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}

export function Market({ nav }) {
  const s = useStore();
  const cur = s.properties.find((p) => p.id === s.currentId);
  const [county, setCounty] = useState(cur?.county || "臺北市");
  const [district, setDistrict] = useState(cur?.district || "");
  const [type, setType] = useState("全部");
  const [imp, setImp] = useState(null);
  const [form, setForm] = useState({ kind: "sales", sourceType: "user", priceType: "median" });
  const fileRef = useRef(null);
  const list = s.markets.filter((m) => (!county || m.county === county || !m.county) && (!district || m.district === district) && (type === "全部" || m.type === type || m.type === "全部"));
  const apply = (m) => {
    if (!cur) { alert("請先建立或選擇一個物件"); return; }
    if (m.kind === "rent") {
      const base = m.rentP50 || m.totalP50;
      updateProperty(cur.id, { rent: Math.round(base || cur.rent), rentLow: Math.round(m.rentP25 || cur.rentLow || 0), rentHigh: Math.round(m.rentP75 || cur.rentHigh || 0) });
    } else updateProperty(cur.id, { market: { unitP25: m.unitP25 || null, unitP50: m.unitP50, unitP75: m.unitP75 || null, samples: m.samples, sourceType: m.sourceType, period: `${m.periodStart || ""}～${m.periodEnd || ""} ${m.source || ""}` } });
    alert("已套用到「" + (cur.name || "目前物件") + "」，可在試算中再手動修改。");
  };
  const onFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const r = importMoiCSV(await f.text(), county);
    setImp(r);
    if (r.ok) for (const st of r.stats) saveMarket({ ...st, id: `${st.kind}|${st.county}|${st.district}|${st.type}|${st.periodStart}|${st.periodEnd}`, file: f.name });
  };
  const saveManual = () => {
    const f = form;
    if (!district) { alert("請先選擇行政區"); return; }
    const n = (v) => (v === undefined || v === "" ? null : +v);
    const rec = f.kind === "sales"
      ? { kind: "sales", unitP25: f.priceType === "quartile" ? n(f.a) : null, unitP50: n(f.b), unitP75: f.priceType === "quartile" ? n(f.c) : null }
      : { kind: "rent", rentP25: f.priceType === "quartile" ? n(f.a) : null, rentP50: n(f.b), rentP75: f.priceType === "quartile" ? n(f.c) : null, rentMin: f.priceType === "minmax" ? n(f.a) : null, rentMax: f.priceType === "minmax" ? n(f.c) : null };
    if (!(rec.unitP50 > 0 || rec.rentP50 > 0)) { alert("請輸入中位數"); return; }
    saveMarket({ ...rec, county, district, type, samples: n(f.samples) || 0, periodStart: f.period || "", periodEnd: "", source: f.source || "使用者輸入", sourceType: f.sourceType, priceType: f.priceType, insufficient: !(n(f.samples) >= MIN_SAMPLES) });
    setForm({ ...form, a: "", b: "", c: "" });
  };
  const ff = (k) => (v) => setForm({ ...form, [k]: v });
  return (
    <div>
      <DistrictMap county={county} setCounty={(v) => { setCounty(v); setDistrict(""); }} district={district} setDistrict={setDistrict} cur={cur} />
      <Card title="我的行情紀錄（匯入／手動）">
        <div className="hr-grid">
          <Select label="房屋類型" value={type} onChange={setType} options={["全部", ...TYPES]} />
        </div>
        <p className="hr-small">以下篩選 {county}{district || "全部行政區"} 的紀錄。不使用虛構資料；每筆皆標示來源、期間與樣本數。</p>
      </Card>
      <Card title={`行情紀錄（${list.length}）`}>
        {list.length === 0 && <p className="hr-small">尚無自行匯入的紀錄。上方地圖已內建官方統計；也可匯入 CSV 或手動登錄合法取得的參考數字。</p>}
        {list.map((m) => (
          <div key={m.id} className="hr-mkt">
            <div className="hr-mkt-h"><b>{m.kind === "rent" ? "租金" : "買賣"}｜{m.county}{m.district}｜{m.type}</b><span className={"hr-tag " + m.sourceType}>{{ official: "官方統計", licensed: "授權平台", user: "使用者輸入" }[m.sourceType] || m.sourceType}</span></div>
            {m.kind === "sales" ? (
              <div className="hr-mkt-v">
                {m.totalP50 ? <span>總價中位數 <b>{wan(m.totalP50)}</b></span> : null}
                <span>每坪中位數 <b>{wan(m.unitP50)}</b></span>
                {m.unitP25 ? <span>P25 {wan(m.unitP25)}</span> : null}
                {m.unitP75 ? <span>P75 {wan(m.unitP75)}</span> : null}
              </div>
            ) : (
              <div className="hr-mkt-v">
                <span>月租中位數 <b>{money(m.rentP50 || m.totalP50)}</b></span>
                {(m.rentP25 || m.totalP25) ? <span>P25 {money(m.rentP25 || m.totalP25)}</span> : null}
                {(m.rentP75 || m.totalP75) ? <span>P75 {money(m.rentP75 || m.totalP75)}</span> : null}
                {m.rentMin ? <span>最低 {money(m.rentMin)}（非四分位數）</span> : null}
                {m.rentMax ? <span>最高 {money(m.rentMax)}（非四分位數）</span> : null}
              </div>
            )}
            <div className="hr-small">樣本 {num0(m.samples)} 筆｜期間 {m.periodStart || "未填"}{m.periodEnd ? "～" + m.periodEnd : ""}｜來源 {m.source}{m.file ? `（${m.file}）` : ""} {rentNote(m)}</div>
            <div className="hr-row">
              <button className="hr-btn ghost sm" onClick={() => apply(m)}>套用到目前物件</button>
              <button className="hr-icon danger" aria-label="刪除行情" onClick={() => deleteMarket(m.id)}><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
      </Card>
      <Card title="匯入官方實價登錄 CSV">
        <p className="hr-small">到內政部「不動產成交案件實際資訊資料供應系統」下載 CSV（買賣檔名如 a_lvr_land_a.csv，租賃為 _c），選擇對應縣市後匯入。系統會在瀏覽器內：轉換民國年、統一坪數（平方公尺 ÷ 3.305785）、扣除車位價格與面積、排除重複與特殊交易、排除純土地交易，再依行政區與房型統計 P25／中位數／P75。</p>
        <button className="hr-btn" onClick={() => fileRef.current?.click()}><Upload size={16} />選擇 CSV 檔（{county}）</button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={onFile} />
        {imp && (imp.ok ? <Note kind="good">匯入完成：讀取 {imp.log.total} 筆，保留 {imp.log.kept} 筆（重複 {imp.log.dup}、特殊交易 {imp.log.special}、純土地 {imp.log.landOnly}、無效 {imp.log.invalid}），產生 {imp.stats.length} 組統計。</Note> : <Note kind="warn">{imp.reason}</Note>)}
      </Card>
      <Card title="手動登錄行情（合法取得的參考數字）">
        <Seg small options={[{ value: "sales", label: "買賣單價" }, { value: "rent", label: "月租金" }]} value={form.kind} onChange={ff("kind")} />
        <Seg small options={[{ value: "median", label: "只有中位數" }, { value: "quartile", label: "有 P25/P75" }, ...(form.kind === "rent" ? [{ value: "minmax", label: "最低/最高" }] : [])]} value={form.priceType} onChange={ff("priceType")} />
        <div className="hr-grid">
          {form.priceType !== "median" && <NumField label={form.priceType === "quartile" ? "P25" : "最低"} unit={form.kind === "sales" ? "元/坪" : "元/月"} value={form.a} onChange={ff("a")} />}
          <NumField label="中位數" unit={form.kind === "sales" ? "元/坪" : "元/月"} value={form.b} onChange={ff("b")} />
          {form.priceType !== "median" && <NumField label={form.priceType === "quartile" ? "P75" : "最高"} unit={form.kind === "sales" ? "元/坪" : "元/月"} value={form.c} onChange={ff("c")} />}
          <NumField label="樣本數" unit="筆" value={form.samples} onChange={ff("samples")} />
          <TextField label="資料期間" value={form.period} onChange={ff("period")} placeholder="例如 2024/01～2024/12" />
          <TextField label="來源說明" value={form.source} onChange={ff("source")} placeholder="例如 內政部租金統計" />
          <Select label="資料類型" value={form.sourceType} onChange={ff("sourceType")} options={[{ value: "user", label: "使用者輸入" }, { value: "official", label: "官方統計" }, { value: "licensed", label: "授權平台" }]} />
        </div>
        <button className="hr-btn" onClick={saveManual}>儲存到行情紀錄</button>
        <p className="hr-small">若來源只提供最高、最低或中位數，請勿當成四分位數填寫。591 為刊登租金，不等於實際成交租金。</p>
      </Card>
      <Card title="資料來源與串接狀態">
        {SOURCES.map((x) => (
          <div key={x.id} className="hr-src">
            <div><b>{x.name}</b><span className={"hr-tag " + x.status}>{{ manual: "可手動匯入", not_connected: "尚未串接", connected: "已串接" }[x.status]}</span></div>
            <p className="hr-small">{x.note}</p>
            <a href={x.url} target="_blank" rel="noopener noreferrer" className="hr-link">{x.url}<ExternalLink size={13} /></a>
          </div>
        ))}
      </Card>
      {cur && <button className="hr-btn ghost wide" onClick={() => nav("calc/input/exit")}>回到目前物件的試算</button>}
    </div>
  );
}

const SORTS = [
  { value: "equity", label: "初期投入最低", f: (r) => r.m?.equity0 ?? Infinity, asc: true },
  { value: "yield", label: "淨投報最高", f: (r) => r.m?.netYield ?? -Infinity },
  { value: "cf", label: "現金流最高", f: (r) => r.m?.monthlyCF ?? -Infinity },
  { value: "gap", label: "目標價差最小", f: (r) => r.gap ?? Infinity, asc: true },
  { value: "irr", label: "IRR 最高", f: (r) => r.m?.irr ?? -Infinity },
  { value: "stress", label: "壓力缺口最低", f: (r) => r.stressGap ?? Infinity, asc: true },
];

export function Compare({ nav }) {
  const s = useStore();
  const [sort, setSort] = useState("cf");
  const sel = s.properties.filter((p) => s.settings.compare.includes(p.id));
  const rows = useMemo(() => {
    const r = compareRows(sel);
    const S = SORTS.find((x) => x.value === sort);
    return r.sort((a, b) => (S.asc ? S.f(a) - S.f(b) : S.f(b) - S.f(a)));
  }, [sel, sort]);
  const F = [
    ["房屋購入價格", (r) => money(r.m.price)], ["區域每坪單價", (r) => (r.unitPrice ? wan(r.unitPrice) : "未提供")], ["預估月租金", (r) => money(r.m.monthlyRent)],
    ["毛租金投報率", (r) => pct(r.m.grossYield)], ["淨租金投報率", (r) => pct(r.m.netYield)], ["初期投入資金", (r) => money(r.m.equity0)],
    ["每月房貸（含額外貸款）", (r) => money(r.m.totalMonthlyPayment)], ["每月淨現金流", (r) => money(r.m.monthlyCF), (r) => signClass(r.m.monthlyCF)], ["現金報酬率", (r) => pct(r.m.coc)],
    ["年度本金累積", (r) => money(r.m.principal1)], ["權益報酬率", (r) => pct(r.m.equityRoi)], ["DSCR", (r) => (r.m.dscr === null ? "不適用" : r.m.dscr.toFixed(2))],
    ["合理買入價（目標淨投報）", (r) => money(r.target)], ["開價與目標價差距", (r) => money(r.gap)], ["5 年投資淨利", (r) => money(r.p5)], ["10 年投資淨利", (r) => money(r.p10)], ["20 年投資淨利", (r) => money(r.p20)],
    ["IRR（持有期間）", (r) => (r.m.irr === null ? "無法可靠計算" : pct(r.m.irr))], ["保守情境月現金流", (r) => money(r.stressCF), (r) => signClass(r.stressCF)], ["保守情境年缺口", (r) => money(r.stressGap)],
    ["資料可信度", (r) => ({ official: "官方統計", licensed: "授權平台", user: "使用者輸入" }[r.dataSource] || "無行情資料")],
    ["持有年數／貸款條件", (r) => `${r.m.H} 年／${pct(r.m.ltv)}・${r.p.loanRate}%・${r.p.loanYears} 年`], ["稅務假設", (r) => (r.p.rentalTax || r.p.sellTax ? "手動估計（未完整計稅）" : "未輸入稅負")],
  ];
  return (
    <div>
      {sel.length < 2 && <Note>請到首頁儀表板勾選 2～5 間物件加入比較（目前 {sel.length} 間）。</Note>}
      {sel.length > 0 && (
        <>
          <Card title="排序">
            <div className="hr-chips">{SORTS.map((x) => <button key={x.value} className={"hr-chip" + (sort === x.value ? " on" : "")} onClick={() => setSort(x.value)}>{x.label}</button>)}</div>
          </Card>
          <div className="hr-table-wrap cmp">
            <table className="hr-table cmp">
              <thead><tr><th>項目</th>{rows.map((r) => <th key={r.p.id}><button className="hr-link" onClick={() => { setCurrent(r.p.id); nav("calc/overview"); }}>{r.p.name || "未命名"}</button></th>)}</tr></thead>
              <tbody>{F.map(([t, f, c]) => <tr key={t}><th>{t}</th>{rows.map((r) => <td key={r.p.id} className={!r.error && c ? c(r) : ""}>{r.error ? r.error : f(r)}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p className="hr-small">各物件的持有期間、稅務假設及貸款條件不同時，請留意最後兩列。</p>
        </>
      )}
      <button className="hr-btn ghost wide" onClick={() => nav("home")}>選擇比較物件</button>
    </div>
  );
}

function Actual({ p }) {
  const a = useMemo(() => analyze(p, { lite: true }), [p]);
  const act = p.actual || {};
  const up = (k) => (v) => updateProperty(p.id, { actual: { ...act, [k]: v } });
  const m = a.m;
  const rows = m ? [
    ["成交價格", m.price, act.price], ["每月租金", m.monthlyRent, act.rent], ["每月房貸", m.totalMonthlyPayment, act.mortgage], ["年度修繕支出", (p.opex?.repair || 0) + (p.capex || 0), act.repairs], ["年度空租月數", p.vacancyMonths, act.vacancy],
  ] : [];
  return (
    <div>
      <div className="hr-grid">
        <NumField label="實際成交價格" unit="元" value={act.price} onChange={up("price")} />
        <NumField label="實際月租金" unit="元" value={act.rent} onChange={up("rent")} />
        <NumField label="實際每月房貸" unit="元" value={act.mortgage} onChange={up("mortgage")} />
        <NumField label="實際年度修繕支出" unit="元" value={act.repairs} onChange={up("repairs")} />
        <NumField label="實際空租月數" unit="月" value={act.vacancy} onChange={up("vacancy")} />
      </div>
      {rows.some((r) => r[2]) && (
        <Table cols={[{ k: 0, t: "項目" }, { k: 1, t: "預估", f: (v, r) => (r[0].includes("空租") ? v : money(v)) }, { k: 2, t: "實際", f: (v, r) => (v ? (r[0].includes("空租") ? v : money(v)) : "—") }, { k: 3, t: "差異", f: (_, r) => (r[2] ? (r[0].includes("空租") ? (r[2] - r[1]).toFixed(1) : money(r[2] - r[1])) : "—") }]} rows={rows} />
      )}
    </div>
  );
}

export function Dashboard({ nav }) {
  const s = useStore();
  const [filter, setFilter] = useState("全部");
  const [open, setOpen] = useState(null);
  const list = s.properties.filter((p) => filter === "全部" || p.status === filter);
  const owned = s.properties.filter((p) => ["已購入", "裝修中", "出租中", "空租中", "待出售"].includes(p.status));
  const port = owned.reduce((acc, p) => { const a = analyze(p, { lite: true }); if (a.m) { acc.price += a.m.price; acc.equity += a.m.equity0; acc.cf += a.m.monthlyCF; acc.loan += a.m.loan + a.m.extraTotal; } return acc; }, { price: 0, equity: 0, cf: 0, loan: 0 });
  return (
    <div>
      <Card title="投資組合（已購入／裝修／出租／空租／待出售）">
        <div className="hr-metrics">
          <Metric label="物件數" value={owned.length + " 間"} />
          <Metric label="購入總價" value={money(port.price)} />
          <Metric label="初期投入合計" value={money(port.equity)} />
          <Metric label="貸款合計（含額外貸款）" value={money(port.loan)} />
          <Metric label="預估每月淨現金流" value={money(port.cf)} cls={signClass(port.cf)} big />
        </div>
      </Card>
      <div className="hr-row wrap">
        <button className="hr-btn" onClick={() => { createProperty(); nav("calc/input/basic"); }}><Plus size={16} />新增物件</button>
        <button className="hr-btn ghost" onClick={() => { createProperty(demoProperty()); nav("calc/overview"); }}>載入示範資料</button>
      </div>
      <div className="hr-chips">{["全部", ...STATUSES].map((x) => <button key={x} className={"hr-chip" + (filter === x ? " on" : "")} onClick={() => setFilter(x)}>{x}{x !== "全部" ? ` ${s.properties.filter((p) => p.status === x).length}` : ""}</button>)}</div>
      {list.length === 0 && <Note>還沒有物件。</Note>}
      {list.map((p) => {
        const a = analyze(p, { lite: true });
        const inCmp = s.settings.compare.includes(p.id);
        return (
          <Card key={p.id} className={"hr-prop" + (p.id === s.currentId ? " cur" : "")}>
            <div className="hr-prop-h" onClick={() => { setCurrent(p.id); nav("calc/overview"); }}>
              {p.photos?.[0] ? <img src={p.photos[0]} alt="" /> : <span className="hr-prop-ph" />}
              <div><b>{p.name || "未命名物件"}</b><div className="hr-small">{p.county}{p.district} {p.type}｜{p.status}｜{p.price ? wan(p.price) : "未填價格"}</div>
                {a.m ? <div className="hr-small">月現金流 <b className={signClass(a.m.monthlyCF)}>{money(a.m.monthlyCF)}</b>・淨投報 {pct(a.m.netYield)}</div> : <div className="hr-small warn">{a.errors[0]}</div>}
              </div>
            </div>
            <div className="hr-row wrap">
              <Select label="" value={p.status} onChange={(v) => updateProperty(p.id, { status: v })} options={STATUSES} />
              <button className={"hr-btn ghost sm" + (inCmp ? " on" : "")} onClick={() => { if (!toggleCompare(p.id) && !inCmp) alert("最多比較 5 間"); }}><GitCompare size={15} />{inCmp ? "已加入比較" : "加入比較"}</button>
              <button className="hr-btn ghost sm" onClick={() => duplicateProperty(p.id)}><Copy size={15} />複製方案</button>
              <button className="hr-btn ghost sm" onClick={() => setOpen(open === p.id ? null : p.id)}><History size={15} />版本・實際收益</button>
              <button className="hr-icon danger" aria-label="刪除物件" onClick={() => { if (confirm(`刪除「${p.name || "未命名物件"}」？此動作無法復原。`)) deleteProperty(p.id); }}><Trash2 size={17} /></button>
            </div>
            {open === p.id && (
              <div className="hr-sub-panel">
                <b className="hr-sub">歷史試算版本</b>
                <button className="hr-btn ghost sm" onClick={() => saveVersion(p.id, prompt("版本備註（可留白）") || "")}>儲存目前版本</button>
                {(p.versions || []).map((v, i) => (
                  <div key={i} className="hr-ver"><span>{new Date(v.at).toLocaleString("zh-TW")}　{v.note}　<span className="hr-small">公式 v{v.calcVersion}</span></span><button className="hr-link" onClick={() => { if (confirm("還原到此版本？目前輸入會被取代。")) restoreVersion(p.id, i); }}>還原</button></div>
                ))}
                <b className="hr-sub">預估 vs 實際</b>
                <Actual p={p} />
              </div>
            )}
          </Card>
        );
      })}
      <p className="hr-small center">免註冊即可使用；資料只存在這台裝置，可在「設定」匯出備份。</p>
    </div>
  );
}

export function Settings() {
  const s = useStore();
  const fileRef = useRef(null);
  const [msg, setMsg] = useState("");
  const onImport = async (e) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    const r = importBackup(await f.text());
    setMsg(r.ok ? `已匯入 ${r.added} 間物件、${r.markets} 筆行情（略過重複 ${r.skipped}）` : r.reason);
  };
  return (
    <div>
      <Card title="資料備份與隱私">
        <p className="hr-small">本版沒有雲端帳號，所有資料只存在這台裝置的瀏覽器。換手機或清除瀏覽器資料前，請先匯出備份。</p>
        <div className="hr-row wrap">
          <button className="hr-btn ghost sm" onClick={() => download(`house-roi-backup-${new Date().toISOString().slice(0, 10)}.json`, exportBackup(), "application/json")}><Download size={15} />匯出備份</button>
          <button className="hr-btn ghost sm" onClick={() => fileRef.current?.click()}><Upload size={15} />匯入備份</button>
          <button className="hr-btn ghost sm danger" onClick={() => { if (confirm("刪除這台裝置上的所有物件、行情與設定？此動作無法復原。")) wipeAll(); }}><Trash2 size={15} />刪除所有資料</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onImport} />
        {msg && <Note>{msg}</Note>}
      </Card>
      <Card title="顯示設定">
        <div className="hr-row wrap">
          <button className="hr-btn ghost sm" onClick={() => setSettings({ theme: s.settings.theme === "dark" ? "light" : "dark" })}>{s.settings.theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}{s.settings.theme === "dark" ? "淺色模式" : "深色模式"}</button>
          <button className="hr-btn ghost sm" onClick={() => setSettings({ pro: !s.settings.pro })}>{s.settings.pro ? "切換為初學者模式" : "切換為專業模式"}</button>
        </div>
      </Card>
      <Card title="方案與會員">
        <p className="hr-small">第一版全部功能免費開放，尚未建立會員、付款或雲端同步。免費體驗版／投資客進階版／專業房仲版的權限架構將於後續階段加入，不會自行開通任何收費服務。</p>
      </Card>
      <p className="hr-small center">房產投資雷達 House ROI・AI 數位森林・計算公式 v{CALC_VERSION}</p>
    </div>
  );
}

// ---------- 報告 ----------
const b64 = {
  enc: (obj) => btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  dec: (s) => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))))),
};
export const decodeShare = (s) => { try { return b64.dec(s); } catch { return null; } };

export function Report({ p, weights, readOnly, sharedAt }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState("");
  const [withAddr, setWithAddr] = useState(false);
  const [link, setLink] = useState("");
  const a = useMemo(() => analyze(p), [p]);
  const h = useMemo(() => (a.m ? healthScore(p, weights) : null), [p, a, weights]);
  if (a.errors.length) return <Note kind="warn">無法產生報告：{a.errors.join("；")}</Note>;
  const { m, years } = a;
  const date = sharedAt ? new Date(sharedAt) : new Date();
  const png = async () => {
    setBusy("產生 PNG 中…");
    try {
      const { default: h2c } = await import("html2canvas");
      const c = await h2c(ref.current, { scale: 2, backgroundColor: getComputedStyle(document.body).getPropertyValue("--bg") || "#F7F8F5" });
      c.toBlob((bl) => { download(`house-roi-report-${new Date().toISOString().slice(0, 10)}.png`, bl); setBusy(""); });
    } catch (e) { setBusy(""); alert("PNG 產生失敗：" + (e?.message || e)); }
  };
  const csv = () => download(`house-roi-cashflow-${new Date().toISOString().slice(0, 10)}.csv`, toCSV([["年度", "房屋價值", "租金", "空租損失", "持有成本", "本金", "利息", "淨現金流", "累計現金流", "剩餘貸款", "房屋淨值", "出售淨回收", "累計損益"], ...years.map((r) => [r.year, r.value, r.gross, r.vacancyLoss, r.opex, r.principal, r.interest, r.cf, r.cum, r.balance, r.equity, r.saleNet, r.profit].map((v) => Math.round(v)))]), "text/csv");
  const share = () => {
    const { photos: _ph, versions: _v, actual: _a, address, url: _u, notes: _n, ...rest } = p;
    const data = { p: { ...rest, address: withAddr ? address : "" }, at: Date.now(), v: CALC_VERSION };
    const u = location.origin + location.pathname + "#/share/" + b64.enc(data);
    setLink(u);
    navigator.clipboard?.writeText(u).catch(() => {});
  };
  const Page = ({ n, t, children }) => <section className="hr-page"><div className="hr-page-h"><span>第 {n} 頁</span><b>{t}</b></div>{children}</section>;
  const ys = years.slice(0, m.H);
  return (
    <div>
      {!readOnly && (
        <Card title="匯出報告" className="noprint">
          <div className="hr-row wrap">
            <button className="hr-btn sm" onClick={() => window.print()}><Printer size={15} />列印／存成 PDF</button>
            <button className="hr-btn ghost sm" onClick={png} disabled={!!busy}><Image size={15} />{busy || "PNG 長圖"}</button>
            <button className="hr-btn ghost sm" onClick={csv}><Download size={15} />CSV 財務明細</button>
            <button className="hr-btn ghost sm" onClick={share}><Link2 size={15} />唯讀分享連結</button>
          </div>
          <label className="hr-check"><input type="checkbox" checked={withAddr} onChange={(e) => setWithAddr(e.target.checked)} />分享連結包含地址（預設不包含；照片、備註與網址一律不包含）</label>
          {link && <><Note kind="good">已產生並嘗試複製到剪貼簿。資料直接編碼在連結中，不會上傳到伺服器；任何拿到連結的人都能看到內容。</Note><input className="hr-copy" readOnly value={link} onFocus={(e) => e.target.select()} /></>}
          <p className="hr-small">PDF 請在列印對話框選擇「另存為 PDF」。</p>
        </Card>
      )}
      {readOnly && <Note>這是唯讀分享報告，建立於 {date.toLocaleString("zh-TW")}（公式 v{p.calcVersion || CALC_VERSION}）。</Note>}
      <div ref={ref} className="hr-report">
        <div className="hr-report-brand"><b>房產投資雷達 House ROI</b><span>AI 數位森林｜投資分析報告｜{date.toLocaleDateString("zh-TW")}</span></div>
        <Page n={1} t="投資物件摘要">
          <h2>{p.name || "未命名物件"}</h2>
          <p>{p.county}{p.district} {p.address}｜{p.type}｜{p.area ? p.area + " 坪" : ""} {p.age ? "屋齡 " + p.age + " 年" : ""} {p.layout}｜投資模式 {p.mode}</p>
          <div className="hr-metrics"><Metric label="購入價格" value={money(m.price)} /><Metric label="初期投入" value={money(m.equity0)} /><Metric label="每月淨現金流" value={money(m.monthlyCF)} cls={signClass(m.monthlyCF)} /><Metric label="淨租金投報率" value={pct(m.netYield)} /><Metric label={`IRR（${m.H} 年）`} value={m.irr === null ? m.irrReason : pct(m.irr)} /></div>
        </Page>
        <Page n={2} t="區域房價及租金行情">
          {p.market?.unitP50 ? <p>每坪成交單價中位數 {wan(p.market.unitP50)}{p.market.unitP25 ? `（P25 ${wan(p.market.unitP25)}～P75 ${wan(p.market.unitP75)}）` : ""}；樣本 {p.market.samples || "未填"} 筆；{p.market.period}；來源類型：{{ official: "官方統計", licensed: "授權平台", user: "使用者輸入" }[p.market.sourceType] || "未設定"}。{p.market.samples > 0 && p.market.samples < MIN_SAMPLES ? "資料不足，僅供參考。" : ""}</p> : <p>未提供市場行情資料（本版不使用虛構行情）。</p>}
          <p>租金：基準 {money(m.monthlyRent)}{p.rentLow ? `、保守 ${money(p.rentLow)}` : ""}{p.rentHigh ? `、樂觀 ${money(p.rentHigh)}` : ""}（使用者輸入）。</p>
        </Page>
        <Page n={3} t="購入成本及貸款條件">
          <div className="hr-metrics"><Metric label="頭期款" value={money(m.down)} /><Metric label="購入交易成本" value={money(m.txCosts)} /><Metric label="裝潢設備修繕" value={money(m.initCosts)} /><Metric label="預備金" value={money(m.reserve)} /><Metric label="貸款" value={`${money(m.loan)}（${pct(m.ltv)}）`} /><Metric label="利率／年限／寬限" value={`${p.loanRate}%／${p.loanYears} 年／${p.graceYears} 年`} /><Metric label={m.extraTotal > 0 ? "每月還款合計" : "每月房貸"} value={money(m.totalMonthlyPayment)} /></div>
          {(p.extraLoans || []).filter((x) => x.amount > 0).map((x, i) => <p key={i}>額外貸款：{x.name || "未命名"} {money(x.amount)}，年利率 {x.rate}%、{x.years} 年、{{ annuity: "本息平均攤還", principal: "本金平均攤還", interest: "只繳息、到期還本" }[x.type || "annuity"]}；已從初期投入扣除，月付計入現金流，出售時扣除剩餘餘額。</p>)}
        </Page>
        <Page n={4} t="六大投資報酬率">
          <div className="hr-metrics six"><Metric label="毛租金投報率" value={pct(m.grossYield)} /><Metric label="淨租金投報率" value={pct(m.netYield)} sub={"全成本 " + pct(m.fullCostNetYield)} /><Metric label="現金報酬率" value={pct(m.coc)} /><Metric label="權益報酬率" value={pct(m.equityRoi)} /><Metric label="資本增值率" value={pct(m.appreciationRate)} /><Metric label="IRR" value={m.irr === null ? m.irrReason : pct(m.irr)} /></div>
        </Page>
        <Page n={5} t="現金流、本金累積及房屋增值">
          <Overview a={a} p={{ ...p, demo: false }} pro={false} />
        </Page>
        <Page n={6} t="合理買入價格及議價空間"><MaxPriceView p={p} set={() => {}} /></Page>
        <Page n={7} t="長期資產模擬">
          <Chart labels={ys.map((r) => r.year + "")} series={[{ name: "房屋價值", color: "var(--c1)", data: ys.map((r) => r.value) }, { name: "剩餘貸款", color: "var(--c2)", data: ys.map((r) => r.balance), dash: true }]} />
          <Table cols={[{ k: "year", t: "年" }, { k: "cf", t: "淨現金流", f: money }, { k: "balance", t: "剩餘貸款", f: money }, { k: "equity", t: "淨值", f: money }, { k: "profit", t: "累計損益", f: money }]} rows={ys} />
        </Page>
        <Page n={8} t="風險壓力測試"><StressView p={p} /></Page>
        <Page n={9} t="投資目標符合度及重要風險">
          {h && <p><b>投資健康度：{h.score === null ? "評估未完成" : Math.round(h.score) + " 分・" + h.level}</b></p>}
          {h?.items.map((i) => <p key={i.key}>・{i.label}：{i.ratio === null ? "未評估" : i.score.toFixed(1) + " 分"}，{i.why}</p>)}
          <BreakEvenView p={p} />
        </Page>
        <Page n={10} t="資料來源、計算公式及免責聲明">
          <p>使用者輸入條件：持有 {m.H} 年、房價年漲跌 {p.appreciation}%、租金年成長 {p.rentGrowth}%、空租 {p.vacancyMonths} 個月、出售成本 {p.sellCostPct}%、出售稅負估計 {money(m.sellTax)}、折現率 {p.discountRate}%。</p>
          <p>公式：毛投報＝滿租年租金÷購入價；NOI＝月租×(12－空租月)－年度營運成本；淨投報＝NOI÷購入價；現金報酬率＝(NOI－房貸本息－資本支出)÷初期投入；權益報酬率＝(淨現金流＋償還本金)÷初期投入；出售淨回收＝售價－出售成本－稅負－剩餘貸款；IRR 以年度現金流計算。</p>
          <p>免責聲明：本報告為依使用者輸入條件之確定性試算，不是正式不動產鑑價、投資建議或獲利保證；稅負為手動估計，未完整計稅，不得作為報稅依據；貸款條件不代表銀行核准。計算公式版本 v{CALC_VERSION}，資料日期 {date.toLocaleDateString("zh-TW")}。</p>
        </Page>
      </div>
    </div>
  );
}

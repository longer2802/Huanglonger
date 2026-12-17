import { useMemo, useRef, useState } from "react";
import { ExternalLink, RefreshCw, Upload, Copy, Trash2, GitCompare, History, Plus, Pencil, Printer, Image, Link2, Download, Moon, Sun } from "lucide-react";
import { analyze, compareRows, demoProperty, healthScore, CALC_VERSION, MODE_INFO } from "./finance.js";
import { COUNTIES, SOURCES, MIN_SAMPLES, fetchLatestCounty, seasonLabel, COUNTY_CODE, parseMoiRecords, statsFromRecords } from "./market.js";
import { fetchCountyRange, validateRange, RANGE_MAX_MONTHS } from "./marketRange.js";
import { SNAPSHOT, SNAPSHOT_PERIOD } from "./marketData.js";
import { MarketMap, MapLegend } from "./map.jsx";
import { useStore, createProperty, updateProperty, deleteProperty, duplicateProperty, toggleCompare, saveVersion, restoreVersion, setSettings, exportBackup, importBackup, wipeAll, setCurrent, STATUSES } from "./store.js";
import { Card, Metric, Note, Select, NumField, Table, Chart, download, toCSV } from "./ui.jsx";
import { money, pct, wan, signClass, num0 } from "./fmt.js";
import { Overview, BreakEvenView, MaxPriceView, StressView, HealthView, YEAR_CF_COLS, ModeVerdict } from "./results.jsx";
import { fixColorsForCanvas, toRgba } from "./pngfix.js";

const LIVE_KEY = "hr-live-moi";
const readLive = () => { try { return JSON.parse(localStorage.getItem(LIVE_KEY) || "{}"); } catch { return {}; } };

const pad2 = (n) => String(n).padStart(2, "0");
const ymNow = (back = 0) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - back); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; };
const ymText = (ym) => { const [y, m] = ym.split("-"); return `${y}/${m}`; };
const YEARS = (() => { const out = []; for (let y = new Date().getFullYear(); y >= 2012; y--) out.push({ value: String(y), label: `${y}（${y - 1911}）` }); return out; })();
const MONTHS = Array.from({ length: 12 }, (_, i) => ({ value: pad2(i + 1), label: `${i + 1} 月` }));

function YM({ label, value, onChange }) {
  const [y, m] = value.split("-");
  return (
    <label className="hr-field"><span className="hr-field-l">{label}</span>
      <span className="hr-ym">
        <select aria-label={label + "年份"} value={y} onChange={(e) => onChange(`${e.target.value}-${m}`)}>{YEARS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        <select aria-label={label + "月份"} value={m} onChange={(e) => onChange(`${y}-${e.target.value}`)}>{MONTHS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      </span>
    </label>
  );
}

const slim = (stats) => stats.filter((x) => x.type === "住宅" || x.type === "全部").map(({ district, type, samples, unitP25, unitP50, unitP75, totalP50, periodStart, periodEnd, batchRecs, batchGroups }) => ({ district, type, samples, unitP25, unitP50, unitP75, totalP50, periodStart, periodEnd, batchRecs, batchGroups }));

function DistrictMap({ county, setCounty, district, setDistrict, cur }) {
  const fileRef = useRef(null);
  const [live, setLive] = useState(readLive);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);
  const [mode, setMode] = useState("recent");
  const [from, setFrom] = useState(ymNow(12));
  const [to, setTo] = useState(ymNow(1));
  const rangeErr = mode === "range" ? validateRange(from, to) : null;
  const L = live[county];
  const rows = useMemo(() => (L
    ? L.stats.filter((x) => x.type === "住宅" && x.unitP50 > 0)
    : SNAPSHOT.filter((x) => x.county === county)
  ).slice().sort((a, b) => b.unitP50 - a.unitP50), [L, county]);
  const sel = rows.find((r) => r.district === district) || (rows.length === 1 && rows[0].district === county ? rows[0] : null);
  const srcText = L?.range ? `內政部實價登錄 交易期間 ${ymText(L.range.from)}～${ymText(L.range.to)}（${new Date(L.fetchedAt).toLocaleDateString("zh-TW")} 線上抓取 ${L.seasons.length} 季資料${L.dataEnd ? `，最新成交到 ${L.dataEnd}` : ""}）` : L?.file ? `匯入檔案 ${L.file}（${new Date(L.fetchedAt).toLocaleDateString("zh-TW")}，交易日期近 12 個月）` : L ? `內政部實價登錄 ${L.seasons?.length > 1 ? `${seasonLabel(L.seasons[0])}～${seasonLabel(L.seasons[L.seasons.length - 1])} 共 ${L.seasons.length} 季` : seasonLabel(L.season)}（${new Date(L.fetchedAt).toLocaleDateString("zh-TW")} 線上更新，交易日期近 12 個月）` : `內建快照：內政部實價登錄 ${SNAPSHOT_PERIOD}`;
  const fetchRange = async () => {
    if (rangeErr) return;
    setBusy("下載官方資料中…"); setMsg(null);
    const r = await fetchCountyRange(county, { from, to, onProgress: (t) => setBusy(t + "…") });
    setBusy("");
    if (!r.ok) { setMsg({ kind: "warn", t: r.reason + "。目前地圖未變更。" }); return; }
    save({ range: { from, to }, seasons: r.seasons, dataEnd: r.dataEnd, fetchedAt: r.fetchedAt, stats: slim(r.stats) });
    const late = r.missing.length ? `；${r.missing.map(seasonLabel).join("、")} 內政部尚未發布，最新成交只到 ${r.dataEnd}` : "";
    setMsg({ kind: r.missing.length ? "warn" : "good", t: `已取得 ${county} 交易期間 ${ymText(from)}～${ymText(to)} 的官方資料：下載 ${r.seasons.length} 季（${r.seasons.map(seasonLabel).join("、")}），期間內有效成交 ${r.log.kept} 筆（含店面等非住宅）（排除特殊交易 ${r.log.special}、純土地 ${r.log.landOnly}、期間外 ${r.log.outOfRange}）${late}。` });
  };
  const refresh = async () => {
    setBusy("下載官方資料中…"); setMsg(null);
    const r = await fetchLatestCounty(county, { onProgress: (t) => setBusy(t + "…") });
    setBusy("");
    if (!r.ok) { setMsg({ kind: "warn", t: r.reason + "。目前仍顯示內建快照。" }); return; }
    save({ season: r.season, seasons: r.seasons, fetchedAt: r.fetchedAt, stats: slim(r.stats) });
    setMsg({ kind: "good", t: `已取得 ${county} 最近 ${r.seasons.length} 季官方資料（${r.seasons.map(seasonLabel).join("、")}）：讀取 ${r.log.total} 筆，合併去重後保留 ${r.log.kept} 筆（排除特殊交易 ${r.log.special}、純土地 ${r.log.landOnly}、跨季重複 ${r.log.crossDup}），統計交易日期近 12 個月。` });
  };
  const save = (entry) => {
    const next = { ...readLive(), [county]: entry };
    try { localStorage.setItem(LIVE_KEY, JSON.stringify(next)); } catch { /* 無痕模式 */ }
    setLive(next);
  };
  const onFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const r = parseMoiRecords(await f.text());
    if (!r.ok) { setMsg({ kind: "warn", t: r.reason }); return; }
    if (r.isRent) { setMsg({ kind: "warn", t: "這是租賃資料；房價地圖需要買賣資料（檔名 _a 結尾）。" }); return; }
    const stats = slim(statsFromRecords(r.recs, { county, recentMonths: 12 }));
    if (!stats.some((x) => x.type === "住宅")) { setMsg({ kind: "warn", t: "檔案中沒有住宅成交資料。" }); return; }
    save({ file: f.name, fetchedAt: new Date().toISOString(), stats });
    setMsg({ kind: "good", t: `匯入完成（${county}）：讀取 ${r.log.total} 筆，保留 ${r.log.kept} 筆（重複 ${r.log.dup}、特殊交易 ${r.log.special}、純土地 ${r.log.landOnly}、無效 ${r.log.invalid}）。` });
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
        <div className="hr-sub">實價登錄期間</div>
        <div className="hr-chips" role="tablist">
          <button role="tab" aria-selected={mode === "recent"} className={"hr-chip" + (mode === "recent" ? " on" : "")} onClick={() => setMode("recent")}>最近 4 季</button>
          <button role="tab" aria-selected={mode === "range"} className={"hr-chip" + (mode === "range" ? " on" : "")} onClick={() => setMode("range")}>自訂年月</button>
        </div>
        {mode === "range" && (
          <>
            <div className="hr-range">
              <YM label="開始" value={from} onChange={setFrom} />
              <YM label="結束" value={to} onChange={setTo} />
            </div>
            <p className="hr-small">依「交易日期」篩選，最長 {RANGE_MAX_MONTHS} 個月，最早 2012 年 8 月。系統會自動下載涵蓋該期間的季別資料（多抓結束後 1 季以納入較晚登記的成交）。</p>
            {rangeErr && <Note kind="warn">{rangeErr}</Note>}
          </>
        )}
        <div className="hr-row wrap">
          {mode === "range"
            ? <button className="hr-btn" disabled={!!busy || !!rangeErr} onClick={fetchRange}><RefreshCw size={16} className={busy ? "spin" : ""} />{busy || `抓取 ${county} ${ymText(from)}～${ymText(to)} 資料`}</button>
            : <button className="hr-btn" disabled={!!busy} onClick={refresh}><RefreshCw size={16} className={busy ? "spin" : ""} />{busy || `更新 ${county} 最近 4 季官方資料`}</button>}
          <button className="hr-btn ghost sm" onClick={() => fileRef.current?.click()}><Upload size={15} />匯入 CSV</button>
          {L && <button className="hr-btn ghost sm" onClick={() => { const n = { ...readLive() }; delete n[county]; try { localStorage.setItem(LIVE_KEY, JSON.stringify(n)); } catch { /* 無痕模式 */ } setLive(n); setMsg(null); }}>改回內建快照</button>}
        </div>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={onFile} />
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
          {sel.batchRecs > 0 && <Note kind="warn">其中 {sel.batchRecs} 筆是「同一天、同總價、同坪數」的成交（{sel.batchGroups} 組，常見於建商一次賣出多戶），可能拉高或拉低中位數。</Note>}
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
  return (
    <div>
      <DistrictMap county={county} setCounty={(v) => { setCounty(v); setDistrict(""); }} district={district} setDistrict={setDistrict} cur={cur} />
      <p className="hr-small center">資料來源與授權說明請見「設定」。</p>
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
    ["每月房貸（含額外貸款）", (r) => money(r.m.totalMonthlyPayment)], ["每月營運淨現金流", (r) => money(r.m.monthlyCF), (r) => signClass(r.m.monthlyCF)], ["現金報酬率", (r) => pct(r.m.coc)],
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
  const port = owned.reduce((acc, p) => { const a = analyze(p, { lite: true }); if (a.m) { acc.price += a.m.price; acc.equity += a.m.equity0; acc.cf += a.m.monthlyCF; acc.loan += a.m.loan + a.m.extraTotal + a.m.lifeAmount; acc.act1 += a.m.cfPre1; acc.after += a.m.monthlyCFAfterPrepay ?? a.m.monthlyCF; if (a.m.prepayImpact) acc.pre = true; } return acc; }, { price: 0, equity: 0, cf: 0, loan: 0, pre: false, act1: 0, after: 0 });
  return (
    <div>
      <Card title="投資組合">
        <p className="hr-small hr-port-sub">已購入／裝修／出租／空租／待出售</p>
        <div className="hr-metrics">
          <Metric label="物件數" value={owned.length + " 間"} />
          <Metric label="購入總價" value={money(port.price)} />
          <Metric label="初期投入合計" value={money(port.equity)} />
          <Metric label="貸款合計（含額外貸款、房貸壽險）" value={money(port.loan)} />
          <Metric label={port.pre ? "一般營運月現金流（不含提前還款）" : "預估每月淨現金流"} value={money(port.cf)} cls={signClass(port.cf)} big />
          {port.pre && <Metric label="第 1 年實際現金流（含提前還款）" value={money(port.act1)} cls={signClass(port.act1)} sub="含主動提前還款，非營運虧損" />}
          {port.pre && <Metric label="提前還款後月現金流" value={money(port.after)} cls={signClass(port.after)} />}
        </div>
      </Card>
      <div className="hr-row wrap">
        <button className="hr-btn" onClick={() => { createProperty({ draft: true }); nav("calc/input/basic"); }}><Plus size={16} />新增物件</button>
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
              <div><b>{p.name || "未命名物件"}</b>{p.draft && <span className="hr-badge">草稿・未儲存</span>}<div className="hr-small">{p.county}{p.district} {p.type}｜{p.status}｜{p.price ? wan(p.price) : "未填價格"}</div>
                {a.m ? <div className="hr-small">{a.m.prepayImpact ? "營運月現金流" : "月現金流"} <b className={signClass(a.m.monthlyCF)}>{money(a.m.monthlyCF)}</b>・淨投報 {pct(a.m.netYield)}{a.m.prepayImpact && <><br />第 {a.m.prepayImpact.firstYear} 年含提前還款 {money(a.m.prepayImpact.total)}{a.m.afterPrepayYear ? `・第 ${a.m.afterPrepayYear} 年起 ${money(a.m.monthlyCFAfterPrepay)}／月` : ""}</>}</div> : <div className="hr-small warn">{a.errors[0]}</div>}
              </div>
            </div>
            <div className="hr-row wrap">
              <button className="hr-btn sm" aria-label={`編輯「${p.name || "未命名物件"}」`} onClick={() => { setCurrent(p.id); nav("calc/input/basic"); }}><Pencil size={15} />編輯</button>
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
          <button className="hr-btn ghost sm" onClick={() => setSettings({ pro: !s.settings.pro })}>{s.settings.pro ? "切換為初學者模式" : "切換為投資者模式"}</button>
        </div>
      </Card>
      <Card title="資料來源與串接狀態">
        {SOURCES.map((x) => (
          <div key={x.id} className="hr-src">
            <div><b>{x.name}</b><span className={"hr-tag " + x.status}>{{ manual: "可手動匯入", not_connected: "尚未串接", connected: "已串接" }[x.status]}</span></div>
            <p className="hr-small">{x.note}</p>
            <a href={x.url} target="_blank" rel="noopener noreferrer" className="hr-link">{x.url}<ExternalLink size={13} /></a>
          </div>
        ))}
        <p className="hr-small">地圖：© OpenStreetMap 貢獻者（底圖）、Leaflet、行政區界線 taiwan-atlas（源自內政部國土測繪中心）。</p>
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
      const bg = toRgba(getComputedStyle(document.body).backgroundColor) || "#F7F8F5";
      const c = await h2c(ref.current, { scale: 2, backgroundColor: bg, onclone: (d) => fixColorsForCanvas(d) });
      c.toBlob((bl) => { download(`house-roi-report-${new Date().toISOString().slice(0, 10)}.png`, bl); setBusy(""); });
    } catch (e) { setBusy(""); alert("PNG 產生失敗：" + (e?.message || e)); }
  };
  const csv = () => download(`house-roi-cashflow-${new Date().toISOString().slice(0, 10)}.csv`, toCSV([["年度", "房屋價值", "租金", "空租損失", "持有成本", "本金", "利息", "營運現金流", "提前還款", "實際現金流", "累計現金流", "剩餘貸款", "房屋淨值", "出售淨回收", "累計損益"], ...years.map((r) => [r.year, r.value, r.gross, r.vacancyLoss, r.opex, r.principal, r.interest, r.opCF, r.prepay, r.cf, r.cum, r.balance, r.equity, r.saleNet, r.profit].map((v) => Math.round(v)))]), "text/csv");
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
          <ModeVerdict a={a} />
          <h2>{p.name || "未命名物件"}</h2>
          <p>{p.county}{p.district} {p.address}｜{p.type}｜{p.area ? p.area + " 坪" : ""} {p.age ? "屋齡 " + p.age + " 年" : ""} {p.layout}｜投資模式 {MODE_INFO[p.mode] ? `${p.mode} ${MODE_INFO[p.mode].name}` : p.mode}</p>
          <div className="hr-metrics"><Metric label="購入價格" value={money(m.price)} /><Metric label="初期投入" value={money(m.equity0)} /><Metric label={m.prepayImpact ? "一般營運月現金流" : "每月淨現金流"} value={money(m.monthlyCF)} cls={signClass(m.monthlyCF)} />{m.prepayImpact && <Metric label="第 1 年實際現金流" value={money(m.cfPre1)} cls={signClass(m.cfPre1)} sub={`含提前還款 ${money(m.prepay1)}`} />}{m.prepayImpact && m.afterPrepayYear && <Metric label={`第 ${m.afterPrepayYear} 年起月現金流`} value={money(m.monthlyCFAfterPrepay)} cls={signClass(m.monthlyCFAfterPrepay)} />}<Metric label="淨租金投報率" value={pct(m.netYield)} /><Metric label={`IRR（${m.H} 年）`} value={m.irr === null ? m.irrReason : pct(m.irr)} />{p.mode === "A" && <Metric label={`第 ${m.H} 年出售淨利`} value={money(m.profitH)} cls={signClass(m.profitH)} />}{p.mode === "A" && <Metric label="年化報酬率" value={pct(m.annualizedH)} />}{p.mode === "B" && <Metric label="不含增值 IRR" value={m.irrNoAppr === null ? m.irrNoApprReason : pct(m.irrNoAppr)} />}</div>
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
          <div className="hr-metrics six"><Metric label="毛租金投報率" value={pct(m.grossYield)} /><Metric label="淨租金投報率" value={pct(m.netYield)} sub={"全成本 " + pct(m.fullCostNetYield)} /><Metric label="現金報酬率" value={pct(m.coc)} sub={m.prepayImpact ? "一般營運年" : null} /><Metric label="權益報酬率" value={pct(m.equityRoi)} sub={m.prepayImpact ? "一般營運年" : null} /><Metric label="資本增值率" value={pct(m.appreciationRate)} /><Metric label="IRR" value={m.irr === null ? m.irrReason : pct(m.irr)} /></div>
        </Page>
        <Page n={5} t="現金流、本金累積及房屋增值">
          <Overview a={a} p={{ ...p, demo: false, hideVerdict: true }} pro={false} />
        </Page>
        <Page n={6} t="合理買入價格及議價空間"><MaxPriceView p={p} set={() => {}} /></Page>
        <Page n={7} t="長期資產模擬">
          <Chart labels={ys.map((r) => r.year + "")} series={[{ name: "房屋價值", color: "var(--c1)", data: ys.map((r) => r.value) }, { name: "剩餘貸款", color: "var(--c2)", data: ys.map((r) => r.balance), dash: true }]} />
          <Table cols={[{ k: "year", t: "年" }, ...YEAR_CF_COLS, { k: "equity", t: "淨值", f: money }, { k: "profit", t: "累計損益", f: money }]} rows={ys} />
        </Page>
        <Page n={8} t="風險壓力測試"><StressView p={p} /></Page>
        <Page n={9} t="投資目標符合度及重要風險">
          {h && <p><b>投資健康度：{h.score === null ? "評估未完成" : Math.round(h.score) + " 分・" + h.level}</b></p>}
          {h?.items.map((i) => <p key={i.key}>・{i.label}：{i.ratio === null ? "未評估" : i.score.toFixed(1) + " 分"}，{i.why}</p>)}
          <BreakEvenView p={p} />
        </Page>
        <Page n={10} t="資料來源、計算公式及免責聲明">
          <p>使用者輸入條件：持有 {m.H} 年、房價年漲跌 {p.appreciation}%、租金年成長 {p.rentGrowth}%、空租 {p.vacancyMonths} 個月、出售成本 {p.sellCostPct}%、出售稅負估計 {money(m.sellTax)}、折現率 {p.discountRate}%。</p>
          <p>公式：毛投報＝滿租年租金÷購入價；NOI＝月租×(12－空租月)－年度營運成本；淨投報＝NOI÷購入價；現金報酬率＝(NOI－房貸本息－資本支出)÷初期投入（一般營運年，不含主動提前還款）；權益報酬率＝(營運現金流＋償還本金)÷初期投入，提前還款同時視為現金流出與本金償還，兩者抵銷；出售淨回收＝售價－出售成本－稅負－剩餘貸款；IRR 以年度現金流計算；年化報酬率＝(1＋累計 ROI)^(1÷持有年數)－1；不含增值 IRR＝假設第 {m.H} 年以原購入價出售。{m.salePrice > 0 ? `本報告以預估出售總價 ${money(m.salePrice)} 推算隱含年漲跌 ${pct(m.impliedGrowth)}。` : ""}投資評估結語依使用者設定的目標判斷（DSCR 門檻 1.2），不是投資建議。</p>
          <p>免責聲明：本報告為依使用者輸入條件之確定性試算，不是正式不動產鑑價、投資建議或獲利保證；稅負為手動估計，未完整計稅，不得作為報稅依據；貸款條件不代表銀行核准。計算公式版本 v{CALC_VERSION}，資料日期 {date.toLocaleDateString("zh-TW")}。</p>
        </Page>
      </div>
    </div>
  );
}

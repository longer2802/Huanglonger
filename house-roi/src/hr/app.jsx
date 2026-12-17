import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LayoutDashboard, Radar, Landmark, Calculator, Columns3, Settings as SettingsI, Moon, Sun, GraduationCap, Briefcase, Plus } from "lucide-react";
import { useStore, updateProperty, createProperty, setCurrent, setSettings } from "./store.js";
import { analyze, demoProperty } from "./finance.js";
import { Editor, STEPS } from "./calc.jsx";
import { SECTIONS, Overview, LoanView, MaxPriceView, BreakEvenView, SimView, StressView, HealthView } from "./results.jsx";
import { Dashboard, Settings, Market, Compare, Report, decodeShare } from "./pages.jsx";
import { LoanCalc } from "./mortgage.jsx";
import "./hr2.css";
import { Note, Select } from "./ui.jsx";
import { MARK } from "./icons.js";

// 初學者：中間分頁為「房貸試算」；投資者：中間分頁為「投資試算」（完整投資評估流程）
const tabsFor = (investor) => [
  { k: "home", t: "首頁", I: LayoutDashboard },
  { k: "market", t: "行情", I: Radar },
  investor ? { k: "calc", t: "投資試算", I: Calculator } : { k: "loan", t: "房貸試算", I: Landmark },
  { k: "compare", t: "比較", I: Columns3 },
  { k: "settings", t: "設定", I: SettingsI },
];

// 投資試算流程：輸入 → 貸款 → 現金流 → 反推買價 → 長期模擬 → 壓力測試 → 投資評估報告
export const FLOW = [
  { k: "calc/input/basic", m: "input", t: "輸入區域物件" },
  { k: "calc/loan", m: "loan", t: "銀行貸款試算" },
  { k: "calc/overview", m: "overview", t: "現金流分析" },
  { k: "calc/maxprice", m: "maxprice", t: "合理買價反推" },
  { k: "calc/sim", m: "sim", t: "長期資產模擬" },
  { k: "calc/stress", m: "stress", t: "風險壓力測試" },
  { k: "report", m: "report", t: "產生投資評估" },
];
const EXTRA = [{ k: "calc/breakeven", m: "breakeven", t: "損益兩平" }, { k: "calc/health", m: "health", t: "投資健康度" }];

// 換頁時步驟列會重新建立、捲回最左邊；這裡記住上次位置，並把目前步驟捲到可見範圍
let flowScroll = 0;
function FlowBar({ view, nav }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollLeft = flowScroll;
    const on = el.querySelector("button.on");
    if (on) {
      const l = on.offsetLeft - el.offsetLeft, r = l + on.offsetWidth;
      if (l < el.scrollLeft || r > el.scrollLeft + el.clientWidth) el.scrollLeft = Math.max(0, l - (el.clientWidth - on.offsetWidth) / 2);
    }
    flowScroll = el.scrollLeft;
  }, [view]);
  return (
    <div ref={ref} className="hr-flow noprint" role="navigation" aria-label="投資試算步驟" onScroll={(e) => { flowScroll = e.currentTarget.scrollLeft; }}>
      {FLOW.map((x, i) => <button key={x.k} className={view === x.m ? "on" : ""} onClick={() => nav(x.k)}><i>{i + 1}</i>{x.t}</button>)}
      {EXTRA.map((x) => <button key={x.k} className={"sub" + (view === x.m ? " on" : "")} onClick={() => nav(x.k)}>{x.t}</button>)}
    </div>
  );
}

function useHash() {
  const read = () => (typeof location === "undefined" ? "home" : location.hash.replace(/^#\/?/, "") || "home");
  const [h, setH] = useState("home");
  useEffect(() => {
    setH(read());
    const f = () => { setH(read()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return [h, (to) => { location.hash = "/" + to; }];
}

function Calc({ route, nav }) {
  const s = useStore();
  const p = s.properties.find((x) => x.id === s.currentId);
  const parts = route.split("/");
  const view = parts[1] || "overview";
  const step = parts[1] === "input" ? parts[2] || "basic" : null;
  const set = (patch) => updateProperty(p.id, patch);
  const a = useMemo(() => (p ? analyze(p) : null), [p]);
  if (!p) {
    return (
      <div>
        <Note>請先建立一個投資物件，或從已儲存的物件中選擇。</Note>
        <div className="hr-row wrap">
          <button className="hr-btn" onClick={() => { createProperty({ draft: true }); nav("calc/input/basic"); }}><Plus size={16} />新增投資物件</button>
          <button className="hr-btn ghost" onClick={() => { createProperty(demoProperty()); nav(route.includes("input") ? route : "calc/" + view); }}>載入示範資料</button>
        </div>
        {s.properties.length > 0 && <Select label="或選擇已儲存的物件" value="" onChange={(v) => v && setCurrent(v)} options={[{ value: "", label: "請選擇" }, ...s.properties.map((x) => ({ value: x.id, label: x.name || "未命名物件" }))]} />}
      </div>
    );
  }
  const pro = s.settings.pro;
  const isInput = view === "input";
  return (
    <div>
      <div className="hr-calc-h">
        <Select label="" value={p.id} onChange={(v) => setCurrent(v)} options={s.properties.map((x) => ({ value: x.id, label: (x.name || "未命名物件") + (x.demo ? "（示範）" : "") }))} />
      </div>
      <FlowBar view={isInput ? "input" : view} nav={nav} />
      {isInput ? (
        <Editor p={p} set={set} pro={pro} goHome={() => nav("home")} step={STEPS.some((x) => x.value === step) ? step : "basic"} setStep={(st) => nav(st === "results" ? "calc/overview" : "calc/input/" + st)} />
      ) : a.errors.length ? (
        <div><Note kind="warn">尚無法分析：{a.errors.join("；")}</Note><button className="hr-btn" onClick={() => nav("calc/input/cost")}>前往輸入</button></div>
      ) : (
        <div>
          {view === "overview" && <Overview a={a} p={p} pro={pro} onEditMode={() => nav("calc/input/basic")} />}
          {view === "loan" && <LoanView a={a} />}
          {view === "maxprice" && <MaxPriceView p={p} set={set} />}
          {view === "breakeven" && <BreakEvenView p={p} />}
          {view === "sim" && <SimView p={p} />}
          {view === "stress" && <StressView key={p.id} p={p} />}
          {view === "health" && <HealthView p={p} weights={s.settings.weights} />}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const s = useStore();
  const [route, nav] = useHash();
  const top = route.split("/")[0];
  const dark = s.settings.theme === "dark";
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const mt = document.querySelector('meta[name="theme-color"]');
    if (mt) mt.setAttribute("content", dark ? "#0F1F1B" : "#173C35");
  }, [dark]);
  const cur = s.properties.find((x) => x.id === s.currentId);
  const investor = !!s.settings.pro;
  let body;
  if (top === "share") {
    const d = decodeShare(route.slice(6));
    body = d && d.p ? <Report p={{ ...d.p, calcVersion: d.v }} readOnly sharedAt={d.at} weights={s.settings.weights} /> : <Note kind="warn">分享連結無效或已損毀。</Note>;
  } else if (top === "market") body = <Market nav={nav} />;
  else if (top === "calc") body = <Calc route={route} nav={nav} />;
  else if (top === "compare") body = <Compare nav={nav} />;
  else if (top === "loan") body = <LoanCalc />;
  else if (top === "settings" || top === "mine") body = <Settings />;
  else if (top === "report") body = cur ? <><FlowBar view="report" nav={nav} /><Report p={cur} weights={s.settings.weights} /></> : <Calc route="calc/report" nav={nav} />;
  else body = <Dashboard nav={nav} />;
  const title = { home: "房產資料總覽", market: "區域行情地圖", loan: "房貸試算", calc: "投資試算", compare: "多物件比較", settings: "設定", mine: "設定", report: "投資評估報告", share: "唯讀報告" }[top] || (top ? null : "房產資料總覽");
  return (
    <div className="hr-app">
      <header className="hr-top">
        <button className="hr-brand" onClick={() => nav("home")} aria-label="回首頁">
          <img src={MARK} alt="" width="30" height="30" />
          <span><b>房產投資雷達</b><small>House ROI</small></span>
        </button>
        <div className="hr-top-r">
          <div className="hr-who" role="group" aria-label="切換初學者／投資者">
            <button className={investor ? "" : "on"} aria-pressed={!investor} onClick={() => { setSettings({ pro: false }); if (top === "calc" || top === "report") nav("loan"); }}><GraduationCap size={14} />初學者</button>
            <button className={investor ? "on" : ""} aria-pressed={investor} onClick={() => { setSettings({ pro: true }); if (top === "loan") nav("calc"); }}><Briefcase size={14} />投資者</button>
          </div>
          <button className="hr-icon light" onClick={() => setSettings({ theme: dark ? "light" : "dark" })} aria-label={dark ? "切換淺色模式" : "切換深色模式"}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>
        </div>
      </header>
      <main className="hr-main">
        {title && <h1 className="hr-h1">{title}</h1>}
        {body}
      </main>
      <nav className="hr-nav">
        {tabsFor(investor).map(({ k, t, I }) => (
          <button key={k} className={top === k || (k === "calc" && top === "report") || (k === "home" && (top === "" || (!investor && ["calc", "report"].includes(top)))) || (k === "settings" && top === "mine") ? "on" : ""} onClick={() => nav(k)}><I size={21} /><span>{t}</span></button>
        ))}
      </nav>
    </div>
  );
}

import { useEffect, useState } from "react";
import { BarChart3, LayoutDashboard, Menu, Package, PackageMinus, PackagePlus } from "lucide-react";
import { init, useData } from "./lib/store";
import { AskHost, Toasts } from "./ui";
import Dashboard from "./pages/Dashboard";
import Purchase from "./pages/Purchase";
import Sales from "./pages/Sales";
import Products from "./pages/Products";
import Suppliers from "./pages/Suppliers";
import Analysis from "./pages/Analysis";
import More, { Locations, Log, SettingsPage } from "./pages/More";

export function useRoute(): [string, URLSearchParams] {
  const read = () => location.hash.replace(/^#/, "") || "/";
  const [h, setH] = useState(read);
  useEffect(() => {
    const f = () => {
      setH(read());
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  const [path, q = ""] = h.split("?");
  return [path, new URLSearchParams(q)];
}

const NAV = [
  { to: "/", label: "總覽", icon: LayoutDashboard },
  { to: "/in", label: "進貨", icon: PackagePlus },
  { to: "/out", label: "銷貨", icon: PackageMinus },
  { to: "/products", label: "產品", icon: Package },
  { to: "/analysis", label: "分析", icon: BarChart3 },
  { to: "/more", label: "更多", icon: Menu },
];

export default function App() {
  const data = useData();
  const [err, setErr] = useState("");
  const [path, q] = useRoute();
  useEffect(() => {
    init().catch((e) => setErr(String(e?.message ?? e)));
  }, []);
  const page = () => {
    switch (path) {
      case "/in":
        return <Purchase q={q} />;
      case "/out":
        return <Sales />;
      case "/products":
        return <Products q={q} />;
      case "/suppliers":
        return <Suppliers />;
      case "/analysis":
        return <Analysis />;
      case "/more":
        return <More />;
      case "/locations":
        return <Locations />;
      case "/log":
        return <Log />;
      case "/settings":
        return <SettingsPage />;
      default:
        return <Dashboard />;
    }
  };
  const active = (to: string) => (to === "/" ? path === "/" : path === to || (to === "/more" && ["/suppliers", "/locations", "/log", "/settings"].includes(path)));
  return (
    <div className="app">
      <header className="top">
        <a href="#/" className="brand">
          進銷存
        </a>
        <span className="top-date">{new Date().toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric", weekday: "short" })}</span>
      </header>
      <main className="main">{err ? <div className="card err">無法讀取資料：{err}（請確認瀏覽器沒有封鎖網站資料儲存）</div> : !data ? <p className="muted pad">載入中…</p> : page()}</main>
      <nav className="nav" aria-label="主選單">
        {NAV.map((n) => (
          <a key={n.to} href={"#" + n.to} className={active(n.to) ? "on" : ""} aria-current={active(n.to) ? "page" : undefined}>
            <n.icon size={22} />
            <span>{n.label}</span>
          </a>
        ))}
      </nav>
      <Toasts />
      <AskHost />
    </div>
  );
}

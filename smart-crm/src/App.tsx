import { lazy, Suspense, useEffect, useState } from "react";
import { CheckSquare, Home, Menu, Mic, Users } from "lucide-react";
import { AskHost, ErrorBox, Loading, Toasts, ask } from "./components/ui";
import { DEMO_WS, MAIN_WS, ensureWorkspaces, getSession, setWorkspace } from "./lib/db";
import { ensureDefaultTags, getSettings } from "./lib/store";
import { useRoute, useSettings, useTasks } from "./lib/hooks";
import { filterTasks } from "./lib/tasks";
import { setAppBadge } from "./lib/pwa";
import Dashboard from "./pages/Dashboard";
import { VoiceHost, openVoice } from "./voice/VoiceAssistant";

const Customers = lazy(() => import("./pages/Customers"));
const CustomerDetail = lazy(() => import("./pages/CustomerDetail"));
const CustomerForm = lazy(() => import("./pages/CustomerForm"));
const Tasks = lazy(() => import("./pages/Tasks"));
const Calendar = lazy(() => import("./pages/Calendar"));
const Products = lazy(() => import("./pages/Products"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const ProductForm = lazy(() => import("./pages/ProductForm"));
const Compare = lazy(() => import("./pages/Compare"));
const Opportunities = lazy(() => import("./pages/Opportunities"));
const OpportunityDetail = lazy(() => import("./pages/OpportunityDetail"));
const Service = lazy(() => import("./pages/Service"));
const ServiceDetail = lazy(() => import("./pages/ServiceDetail"));
const Referrals = lazy(() => import("./pages/Referrals"));
const Tags = lazy(() => import("./pages/Tags"));
const Reports = lazy(() => import("./pages/Reports"));
const Backup = lazy(() => import("./pages/Backup"));
const Team = lazy(() => import("./pages/Team"));
const SettingsPage = lazy(() => import("./pages/Settings"));
const More = lazy(() => import("./pages/More"));

function useTheme() {
  const s = useSettings();
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const t = s?.theme ?? "system";
      document.documentElement.dataset.theme = t === "system" ? (mq.matches ? "dark" : "light") : t;
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [s?.theme]);
}

function Page() {
  const { path } = useRoute();
  const [a, b, c] = path;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [a, b, c]);
  switch (a ?? "") {
    case "":
      return <Dashboard />;
    case "customers":
      if (b === "new") return <CustomerForm />;
      if (b && c === "edit") return <CustomerForm id={b} />;
      if (b) return <CustomerDetail id={b} />;
      return <Customers />;
    case "tasks":
      return <Tasks />;
    case "calendar":
      return <Calendar />;
    case "products":
      if (b === "new") return <ProductForm />;
      if (b === "compare") return <Compare />;
      if (b && c === "edit") return <ProductForm id={b} />;
      if (b) return <ProductDetail id={b} />;
      return <Products />;
    case "opportunities":
      if (b) return <OpportunityDetail id={b} />;
      return <Opportunities />;
    case "service":
      if (b) return <ServiceDetail id={b} />;
      return <Service />;
    case "referrals":
      return <Referrals />;
    case "tags":
      return <Tags />;
    case "reports":
      return <Reports />;
    case "backup":
      return <Backup />;
    case "team":
      return <Team />;
    case "settings":
      return <SettingsPage />;
    case "more":
      return <More />;
    default:
      return <ErrorBox error="找不到這個頁面" />;
  }
}

const NAV = [
  { href: "#/", key: "", label: "首頁", icon: Home },
  { href: "#/customers", key: "customers", label: "客戶", icon: Users },
  { href: "", key: "voice", label: "語音助理", icon: Mic },
  { href: "#/tasks", key: "tasks", label: "任務", icon: CheckSquare },
  { href: "#/more", key: "more", label: "更多", icon: Menu },
];
const MORE_KEYS = ["more", "products", "reports", "opportunities", "service", "calendar", "referrals", "tags", "backup", "team", "settings"];

function Shell() {
  const { path } = useRoute();
  const cur = path[0] ?? "";
  const ws = getSession().workspaceId;
  const online = useOnline();
  const [, force] = useState(0);
  const { tasks } = useTasks(0);
  const todayCount = filterTasks(tasks, "today").length;
  useEffect(() => setAppBadge(todayCount), [todayCount]);

  const switchWs = async () => {
    const toDemo = ws === MAIN_WS;
    const ok = await ask({
      title: toDemo ? "切換到示範資料" : "回到正式資料",
      message: toDemo ? "示範資料是匿名的虛構客戶，和你的正式資料完全分開，可以放心操作。可在「資料備份」載入或清除示範資料。" : "切換回你的正式客戶資料。",
      confirmText: "切換",
    });
    if (!ok) return;
    setWorkspace(toDemo ? DEMO_WS : MAIN_WS);
    await getSettings();
    await ensureDefaultTags();
    force((x) => x + 1);
    location.hash = "#/";
  };

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">
          <img src="./icon.svg" width={26} height={26} alt="" />
          <span>智能客戶管理系統CRM</span>
        </a>
        <button className={`ws-pill ${ws === DEMO_WS ? "demo" : ""}`} onClick={switchWs} aria-label="切換資料空間">
          {ws === DEMO_WS ? "示範資料" : "正式資料"}
        </button>
      </header>
      {!online && <div className="demo-banner" role="status">目前離線：資料仍會存在本機，可照常使用</div>}
      {ws === DEMO_WS && <div className="demo-banner">目前是「示範資料」：匿名虛構資料，與正式資料分開</div>}
      <main>
        <Suspense fallback={<Loading />}>
          <Page />
        </Suspense>
      </main>
      <nav className="bottomnav" aria-label="主選單">
        {NAV.map((n) => {
          const on = n.key === cur || (n.key === "more" && MORE_KEYS.includes(cur));
          const Icon = n.icon;
          if (n.key === "voice")
            return (
              <button key="voice" className="nav-voice" onClick={() => openVoice({ mode: "auto", customerId: cur === "customers" && path[1] && path[1] !== "new" ? path[1] : undefined })}>
                <Icon size={22} />
                <span>{n.label}</span>
              </button>
            );
          return (
            <a key={n.key} href={n.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>
              <Icon size={22} />
              <span>{n.label}</span>
              {n.key === "tasks" && todayCount > 0 && <em className="navbadge" aria-label={`今日 ${todayCount} 項`}>{todayCount > 99 ? "99+" : todayCount}</em>}
            </a>
          );
        })}
      </nav>
      <Toasts />
      <AskHost />
      <VoiceHost />
    </div>
  );
}

function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useTheme();
  useEffect(() => {
    (async () => {
      if (!("indexedDB" in window)) throw new Error("這個瀏覽器不支援本機資料庫（IndexedDB），請改用 Chrome、Safari 或 Edge，並關閉無痕模式。");
      await ensureWorkspaces();
      await getSettings();
      await ensureDefaultTags();
      try {
        await navigator.storage?.persist?.();
      } catch {
        /* 不支援 */
      }
      setReady(true);
    })().catch((e) => setErr(String(e?.message ?? e)));
  }, []);
  if (err) return <main><ErrorBox error={err} /></main>;
  if (!ready) return <Loading />;
  return <Shell />;
}

import { useEffect, useState, useCallback } from "react";
import { boot, api } from "./api";
import { Spinner, ErrorBox } from "./ui";
import Home from "./pages/Home";
import Register from "./pages/Register";
import CheckIn from "./pages/CheckIn";
import Leave from "./pages/Leave";
import Records from "./pages/Records";
import Articles from "./pages/Articles";
import More from "./pages/More";
import Admin from "./pages/Admin";
import Sop from "./pages/Sop";

export type Me = {
  lineName: string; notice: number; today: string;
  leaveTypes: { id: string; name: string; sort: number; active: boolean }[];
  employee: null | { id?: string; name: string; status: string; role: string; roleLabel?: string };
  store?: { id: string; name: string; address: string; lat: number | null; lng: number | null; radius_m: number } | null;
  shift?: { id: string; name: string; start_time: string; end_time: string; grace_min: number } | null;
  plan?: { source: "schedule" | "fixed" | "none"; start: string | null; end: string | null; grace: number; text: string; unscheduled: boolean; error: string };
  attendance?: { date: string; in: { time: string; flag: string } | null; out: { time: string; flag: string } | null };
  pending?: { leaves: number; employees: number; training?: number } | null;
};

export default function App() {
  const [path, setPath] = useState(location.pathname);
  const [me, setMe] = useState<Me | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    setErr("");
    try {
      setMe(await api<Me>("me"));
    } catch (e) {
      setErr((e as Error).message);
    }
  }, []);
  useEffect(() => {
    let alive = true;
    boot().then((r) => {
      if (!alive) return;
      if (!r.ok) setErr(r.error);
      else {
        setPath(location.pathname);
        load();
      }
    });
    const onPop = () => {
      setPath(location.pathname);
      scrollTo(0, 0);
    };
    addEventListener("popstate", onPop);
    return () => {
      alive = false;
      removeEventListener("popstate", onPop);
    };
  }, [load]);

  if (err) return <div className="mx-auto max-w-xl p-6"><ErrorBox text={err} retry={load} /></div>;
  if (!me) return <Spinner text="艾格森小幫手啟動中…" />;
  const emp = me.employee;
  if (!emp || emp.status !== "active") return <Register me={me} reload={load} />;
  const props = { me, reload: load };
  switch (path.replace(/\/+$/, "") || "/") {
    case "/checkin": return <CheckIn {...props} />;
    case "/leave": return <Leave {...props} />;
    case "/records": return <Records {...props} />;
    case "/rules": return <Articles {...props} category="rules" />;
    case "/rewards": return <Articles {...props} category="rewards" />;
    case "/more": return <More {...props} />;
    case "/admin": return <Admin {...props} />;
    case "/sop": return <Sop {...props} />;
    default: return <Home {...props} />;
  }
}

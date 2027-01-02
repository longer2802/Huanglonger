import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { BellRing, ClipboardList, Home, Pill, Phone, Settings, Users, WifiOff } from "lucide-react";
import { bootstrap } from "@/lib/server-fns";
import { registerSW, swStatus } from "@/lib/push-client";
import { useOnline, useProfile } from "@/lib/hooks";
import { playTone, unlockAudio } from "@/lib/tones";

const FULL = [
  { to: "/home", label: "首頁", icon: Home },
  { to: "/meds", label: "我的藥物", icon: Pill },
  { to: "/records", label: "用藥紀錄", icon: ClipboardList },
  { to: "/family", label: "家庭照護", icon: Users },
  { to: "/settings", label: "設定", icon: Settings },
];
const ELDER = [
  { to: "/home", label: "首頁", icon: Home },
  { to: "/records", label: "用藥紀錄", icon: ClipboardList },
  { to: "/contact", label: "聯絡家人", icon: Phone },
];

export default function AppShell({ children }) {
  const { profile, loading } = useProfile();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const online = useOnline();
  const qc = useQueryClient();
  const boot = useServerFn(bootstrap);
  const [subscribed, setSubscribed] = useState(true);

  // 外觀：長輩模式、字體大小、深色模式
  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle("elder", !!profile?.elder_mode);
    html.style.fontSize = profile?.font_scale && profile.font_scale !== 1 ? `${(profile.elder_mode ? 20 : 16) * profile.font_scale}px` : "";
    const dark = profile?.theme === "dark" || (profile?.theme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    html.classList.toggle("dark", dark);
  }, [profile?.elder_mode, profile?.font_scale, profile?.theme]);

  useEffect(() => {
    if (!loading && !profile?.onboarding_done && path !== "/onboarding" && !path.startsWith("/family/join")) navigate({ to: "/onboarding" });
  }, [loading, profile?.onboarding_done, path, navigate]);

  // 啟動：註冊 SW、展開排程、補送到期提醒、設定伺服器定時器；開著時每 2 分鐘再補一次
  useEffect(() => {
    registerSW().then(() => swStatus()).then((s) => setSubscribed(!!s?.endpoint)).catch(() => setSubscribed(false));
    const tick = () => boot({ data: {} }).then(() => qc.invalidateQueries({ queryKey: ["today"] })).catch(() => {});
    tick();
    const t = setInterval(() => document.visibilityState === "visible" && tick(), 120000);
    const onMsg = (ev) => {
      if (ev.data?.type === "open" && ev.data.url) window.location.assign(ev.data.url);
      if (ev.data?.type === "push-received") {
        qc.invalidateQueries();
        if (ev.data.kind === "reminder" || ev.data.kind === "test") playTone();
      }
    };
    navigator.serviceWorker?.addEventListener("message", onMsg);
    // iPhone 要使用者先碰過畫面才能發聲：第一次觸碰時解鎖 App 內提醒音效
    window.addEventListener("pointerdown", unlockAudio, { once: true });
    return () => { clearInterval(t); navigator.serviceWorker?.removeEventListener("message", onMsg); window.removeEventListener("pointerdown", unlockAudio); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tabs = profile?.elder_mode ? ELDER : FULL;
  return (
    <div className="min-h-screen pt-safe">
      {!online && (
        <div role="status" className="sticky top-0 z-40 flex items-center gap-2 bg-warn px-4 py-2 text-base font-bold text-foreground">
          <WifiOff className="h-5 w-5" />目前離線：畫面上的紀錄可能不是最新狀態，確認動作會等連線後才送出
        </div>
      )}
      {!subscribed && profile?.onboarding_done && path !== "/settings/push" && (
        <Link to="/settings/push" className="mx-auto mt-3 flex max-w-2xl items-center gap-3 rounded-2xl bg-warn-soft px-4 py-3 text-base font-bold text-warn-strong">
          <BellRing className="h-6 w-6 shrink-0" />這台裝置還沒開啟吃藥提醒，點這裡完成設定
        </Link>
      )}
      {children}
      {path !== "/onboarding" && (
        <nav aria-label="主選單" className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 pb-safe backdrop-blur">
          <ul className="mx-auto flex max-w-2xl">
            {tabs.map(({ to, label, icon: Icon }) => {
              const active = path === to || path.startsWith(`${to}/`);
              return (
                <li key={to} className="flex-1">
                  <Link to={to} aria-current={active ? "page" : undefined} className={`flex min-h-[64px] flex-col items-center justify-center gap-1 text-sm font-semibold ${active ? "text-primary" : "text-muted-foreground"}`}>
                    <Icon className="h-7 w-7" aria-hidden="true" />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}

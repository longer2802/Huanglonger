import { createFileRoute, Link } from "@tanstack/react-router";
import { Bell, Camera, ClipboardList, HeartHandshake, Package, ShieldCheck } from "lucide-react";
import AppIcon from "@/components/AppIcon";
import { useAuth } from "@/lib/AuthContext";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "藥記得 MedRemember｜記得吃藥，也記得有人牽掛你" }, { name: "description", content: "為長輩與家庭照護者設計的吃藥提醒：大字體、推播提醒、藥袋拍照、家人關懷與服藥紀錄。" }] }),
  component: Landing,
});

const FEATURES = [
  [Bell, "準時提醒", "加入手機主畫面後，時間到了會跳出通知，沒確認會再提醒。"],
  [Camera, "拍藥袋建檔", "拍照自動帶入文字，由你逐項確認，絕不自己猜。"],
  [HeartHandshake, "家人一起關心", "逾時未確認會通知已授權的家人。"],
  [ClipboardList, "服藥紀錄", "每日、每週、每月紀錄，回診時給醫師參考。"],
  [Package, "庫存與回診", "藥快吃完、回診前一天都會提醒。"],
  [ShieldCheck, "資料私人", "健康資料預設只有本人看得到。"],
];

function Landing() {
  const { isAuthenticated, isLoadingAuth, navigateToLogin } = useAuth();
  return (
    <main className="mx-auto max-w-2xl px-5 pb-16 pt-10">
      <div className="flex flex-col items-center text-center">
        <AppIcon size={112} />
        <h1 className="mt-4 text-4xl font-black text-primary">藥記得</h1>
        <p className="mt-2 text-2xl font-bold">記得吃藥，也記得有人牽掛你。</p>
        <p className="mt-2 text-lg text-muted-foreground">長輩友善的吃藥提醒與家庭照護 App</p>
      </div>
      <div className="mt-8 grid gap-3">
        {isAuthenticated ? (
          <Link to="/home" className="flex min-h-[64px] items-center justify-center rounded-2xl bg-primary text-xl font-bold text-primary-foreground">進入藥記得</Link>
        ) : (
          <button type="button" disabled={isLoadingAuth} onClick={() => navigateToLogin()} className="min-h-[64px] rounded-2xl bg-primary text-xl font-bold text-primary-foreground">登入／註冊開始使用</button>
        )}
        <Link to="/demo" className="flex min-h-[60px] items-center justify-center rounded-2xl border-2 border-primary/40 bg-card text-lg font-bold">先看看示範模式（虛構資料）</Link>
      </div>
      <ul className="mt-10 grid gap-3 sm:grid-cols-2">
        {FEATURES.map(([Icon, t, d]) => (
          <li key={t} className="rounded-2xl border border-border/80 bg-card shadow-card p-5">
            <Icon className="h-8 w-8 text-primary" aria-hidden="true" />
            <p className="mt-2 text-xl font-bold">{t}</p>
            <p className="mt-1 text-base text-muted-foreground">{d}</p>
          </li>
        ))}
      </ul>
      <p className="mt-8 rounded-2xl bg-secondary p-4 text-base">本系統只提供提醒、紀錄與資訊整理，不提供診斷、不調整劑量，也不判斷藥物能否併用。不確定是否服藥時，請聯絡家人、醫師或藥師。網頁推播可能受網路與手機設定影響，重要用藥請另設手機鬧鐘備援。</p>
      <p className="mt-6 text-center text-sm text-muted-foreground">AI 數位森林 出品</p>
    </main>
  );
}

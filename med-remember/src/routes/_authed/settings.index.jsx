import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Activity, Bell, CalendarPlus, ChevronRight, Download, LogOut, Music2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import { Switch } from "@/components/ui/switch";
import Field, { inputCls } from "@/components/med/Field";
import BigButton from "@/components/BigButton";
import { deleteMyData, exportMyData, getNotificationSettings, saveNotificationSettings } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import { useFn, useProfile } from "@/lib/hooks";

export const Route = createFileRoute("/_authed/settings/")({ head: () => ({ meta: [{ title: "設定｜藥記得" }] }), component: Settings });

const Toggle = ({ label, sub, checked, onChange }) => (
  <label className="flex min-h-[60px] items-center justify-between gap-3 border-b py-2 last:border-0">
    <span><span className="block text-lg font-semibold">{label}</span>{sub && <span className="text-base text-muted-foreground">{sub}</span>}</span>
    <Switch checked={!!checked} onCheckedChange={onChange} aria-label={label} />
  </label>
);

function Settings() {
  const { profile, save } = useProfile();
  const { logout } = useAuth();
  const ns = useFn(getNotificationSettings, ["nsettings"], {});
  const saveNs = useServerFn(saveNotificationSettings), exp = useServerFn(exportMyData), wipe = useServerFn(deleteMyData);
  const [n, setN] = useState(null);
  useEffect(() => { if (ns.data && !n) setN({ ...ns.data, stages: (ns.data.stage_offsets || [0, 10, 20]).join(",") }); }, [ns.data, n]);
  const p = (k) => (v) => save({ [k]: v }).catch((e) => toast.error(e.message));
  const saveN = async () => {
    try {
      const stage_offsets = n.stages.split(/[,，\s]+/).map(Number).filter((x) => Number.isFinite(x) && x >= 0);
      await saveNs({ data: { stage_offsets, family_after_min: Number(n.family_after_min), snooze_min: Number(n.snooze_min), hide_details_on_lock: !!n.hide_details_on_lock, require_interaction: !!n.require_interaction, family_alerts: !!n.family_alerts, inventory_alerts: !!n.inventory_alerts, appointment_alerts: !!n.appointment_alerts } });
      toast.success("提醒設定已儲存（之後的提醒生效）");
    } catch (e) { toast.error(e.message); }
  };
  const download = async () => {
    const data = await exp({ data: {} });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    a.download = `藥記得資料_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  return (
    <Page title="設定">
      <div className="space-y-4">
        <Link to="/settings/push" className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-border/80 bg-card shadow-card px-5 text-lg font-bold"><Bell className="h-7 w-7 text-primary" /><span className="flex-1">推播提醒與測試通知</span><ChevronRight /></Link>
        <Link to="/settings/sound" className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-border/80 bg-card shadow-card px-5 text-lg font-bold"><Music2 className="h-7 w-7 text-primary" /><span className="flex-1">提醒音效</span><ChevronRight /></Link>
        <Link to="/settings/calendar" className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-border/80 bg-card shadow-card px-5 text-lg font-bold"><CalendarPlus className="h-7 w-7 text-primary" /><span className="flex-1">加入手機行事曆</span><ChevronRight /></Link>
        <Link to="/diagnostics" className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-border/80 bg-card shadow-card px-5 text-lg font-bold"><Activity className="h-7 w-7 text-primary" /><span className="flex-1">系統診斷中心</span><ChevronRight /></Link>
        <Card>
          <h2 className="mb-1 text-xl font-bold">外觀</h2>
          <Toggle label="長輩模式" sub="字更大、只留首頁、紀錄、聯絡家人三個按鈕" checked={profile?.elder_mode} onChange={p("elder_mode")} />
          <Field label="字體大小">
            <div className="grid grid-cols-3 gap-2">{[[1, "標準"], [1.15, "大"], [1.3, "特大"]].map(([v, l]) => <button key={v} type="button" aria-pressed={(profile?.font_scale || 1) === v} onClick={() => p("font_scale")(v)} className={`min-h-[52px] rounded-2xl text-lg font-bold ${(profile?.font_scale || 1) === v ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>{l}</button>)}</div>
          </Field>
          <Field label="深色模式">
            <div className="grid grid-cols-3 gap-2">{[["system", "跟隨系統"], ["light", "淺色"], ["dark", "深色"]].map(([v, l]) => <button key={v} type="button" aria-pressed={(profile?.theme || "system") === v} onClick={() => p("theme")(v)} className={`min-h-[52px] rounded-2xl text-lg font-bold ${(profile?.theme || "system") === v ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>{l}</button>)}</div>
          </Field>
        </Card>
        {n && (
          <Card>
            <h2 className="mb-1 text-xl font-bold">提醒方式</h2>
            <Field label="提醒時間點（分鐘，逗號分隔）" hint="預設 0,10,20：準時、10 分鐘後、20 分鐘後各提醒一次"><input className={inputCls} value={n.stages} onChange={(e) => setN({ ...n, stages: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="幾分鐘後通知家人"><input type="number" className={inputCls} value={n.family_after_min} onChange={(e) => setN({ ...n, family_after_min: e.target.value })} /></Field>
              <Field label="稍後提醒（分鐘）"><input type="number" className={inputCls} value={n.snooze_min} onChange={(e) => setN({ ...n, snooze_min: e.target.value })} /></Field>
            </div>
            <Toggle label="鎖定畫面不顯示藥名" sub="建議開啟，保護隱私" checked={n.hide_details_on_lock} onChange={(v) => setN({ ...n, hide_details_on_lock: v })} />
            <Toggle label="通知停留到我處理" sub="部分裝置支援" checked={n.require_interaction} onChange={(v) => setN({ ...n, require_interaction: v })} />
            <Toggle label="逾時通知家人" checked={n.family_alerts} onChange={(v) => setN({ ...n, family_alerts: v })} />
            <Toggle label="藥快吃完提醒" checked={n.inventory_alerts} onChange={(v) => setN({ ...n, inventory_alerts: v })} />
            <Toggle label="回診與領藥提醒" checked={n.appointment_alerts} onChange={(v) => setN({ ...n, appointment_alerts: v })} />
            <BigButton className="mt-3" onClick={saveN}>儲存提醒設定</BigButton>
          </Card>
        )}
        <Card>
          <h2 className="mb-2 text-xl font-bold">個人資料</h2>
          <Field label="緊急聯絡人"><input className={inputCls} defaultValue={profile?.emergency_name || ""} onBlur={(e) => p("emergency_name")(e.target.value)} /></Field>
          <Field label="緊急聯絡電話"><input type="tel" className={inputCls} defaultValue={profile?.emergency_phone || ""} onBlur={(e) => p("emergency_phone")(e.target.value)} /></Field>
          <Link to="/onboarding" className="mt-2 block text-lg font-bold text-primary underline">重新設定身分、作息時間</Link>
        </Card>
        <Card className="space-y-3">
          <h2 className="text-xl font-bold">隱私與資料</h2>
          <p className="text-base text-muted-foreground">健康資料預設只有你看得到；家人必須經過你的邀請與授權。本系統只提供提醒與紀錄，不提供診斷或用藥建議。</p>
          <BigButton icon={Download} tone="soft" onClick={download}>下載我的所有資料</BigButton>
          <BigButton icon={Trash2} tone="danger" onClick={async () => { const t = prompt("這會永久刪除你的藥物、紀錄、錄音與家人授權。請輸入「刪除我的資料」確認"); if (t !== "刪除我的資料") return; const r = await wipe({ data: { confirm: t } }); toast.success(`已刪除 ${r.deleted} 筆資料`); logout(); }}>刪除我的資料</BigButton>
          <p className="text-sm text-muted-foreground">登入帳號本身的刪除需由 App 管理者在後台移除，刪除資料後可請管理者一併處理。</p>
          <BigButton icon={LogOut} tone="outline" onClick={() => logout()}>登出</BigButton>
        </Card>
      </div>
    </Page>
  );
}

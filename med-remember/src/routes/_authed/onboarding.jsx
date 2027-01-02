import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AlarmClock, ArrowRight, HeartHandshake, User, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import BigButton from "@/components/BigButton";
import { Card } from "@/components/Page";
import AppIcon from "@/components/AppIcon";
import InstallGuide from "@/components/InstallGuide";
import PushPanel from "@/components/PushPanel";
import Field, { inputCls } from "@/components/med/Field";
import { useAuth } from "@/lib/AuthContext";
import { useProfile } from "@/lib/hooks";

export const Route = createFileRoute("/_authed/onboarding")({ head: () => ({ meta: [{ title: "開始使用｜藥記得" }] }), component: Onboarding });

const AVATARS = ["👴", "👵", "🧓", "👨", "👩", "🙂", "🌳", "🌸"];
const STEPS = ["選擇身分", "個人資料", "加入主畫面", "開啟提醒", "測試通知"];

function Onboarding() {
  const { user } = useAuth();
  const { profile, save } = useProfile();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [f, setF] = useState(null);
  const form = f || { display_name: profile?.display_name || user?.full_name || "", avatar: profile?.avatar || "👴", family_title: profile?.family_title || "", language: profile?.language || "zh-TW", emergency_name: profile?.emergency_name || "", emergency_phone: profile?.emergency_phone || "", wake_time: profile?.wake_time || "07:00", breakfast_time: profile?.breakfast_time || "08:00", lunch_time: profile?.lunch_time || "12:30", dinner_time: profile?.dinner_time || "18:30", sleep_time: profile?.sleep_time || "22:00" };
  const set = (k) => (e) => setF({ ...form, [k]: e.target.value });

  const pickRole = async (role) => {
    await save({ role, display_name: form.display_name || "我" });
    setStep(1);
  };
  const saveProfile = async () => {
    if (!form.display_name.trim()) return toast.error("請輸入姓名或暱稱");
    await save({ ...form });
    if (profile?.role === "member") { await save({ onboarding_done: true }); navigate({ to: "/family/join" }); return; }
    setStep(2);
  };
  const finish = async () => { await save({ onboarding_done: true, backup_alarm_ack: true, install_guide_seen: true }); navigate({ to: profile?.role === "caregiver" ? "/family" : "/home" }); };

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 pb-16 pt-6">
      <div className="flex items-center gap-3"><AppIcon size={56} /><div><p className="text-2xl font-black text-primary">藥記得</p><p className="text-base text-muted-foreground">記得吃藥，也記得有人牽掛你。</p></div></div>
      <ol className="flex gap-1" aria-label="進度">{STEPS.map((s, i) => <li key={s} className={`h-2 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`} aria-current={i === step ? "step" : undefined}><span className="sr-only">{s}</span></li>)}</ol>
      <p className="text-lg font-bold">第 {step + 1} 步：{STEPS[step]}</p>

      {step === 0 && (
        <div className="space-y-3">
          <BigButton icon={User} onClick={() => pickRole("self")} sub="幫自己設定吃藥提醒">我要自己使用</BigButton>
          <BigButton icon={HeartHandshake} tone="soft" onClick={() => pickRole("caregiver")} sub="家人在自己手機上使用，你協助管理與關心">我要照顧家人</BigButton>
          <BigButton icon={UserPlus} tone="outline" onClick={() => pickRole("member")} sub="家人已經給你邀請碼或 QR Code">我要加入家人的照護群組</BigButton>
        </div>
      )}

      {step === 1 && (
        <Card className="space-y-2">
          <Field label="頭像"><div className="flex flex-wrap gap-2">{AVATARS.map((a) => <button key={a} type="button" aria-pressed={form.avatar === a} onClick={() => setF({ ...form, avatar: a })} className={`h-14 w-14 rounded-full text-3xl ${form.avatar === a ? "ring-4 ring-primary" : "bg-secondary"}`}>{a}</button>)}</div></Field>
          <Field label="姓名或暱稱"><input className={inputCls} value={form.display_name} onChange={set("display_name")} /></Field>
          <Field label="家人怎麼稱呼你" hint="提醒時會說「爸爸早安」"><input className={inputCls} value={form.family_title} onChange={set("family_title")} placeholder="如 爸爸、阿嬤" /></Field>
          <Field label="慣用語言"><select className={inputCls} value={form.language} onChange={set("language")}><option value="zh-TW">國語（繁體中文）</option><option value="nan-TW">台語（家人錄音）</option></select></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="緊急聯絡人"><input className={inputCls} value={form.emergency_name} onChange={set("emergency_name")} /></Field>
            <Field label="聯絡電話"><input type="tel" className={inputCls} value={form.emergency_phone} onChange={set("emergency_phone")} /></Field>
          </div>
          {profile?.role !== "member" && (
            <div className="grid grid-cols-2 gap-2">
              {[["wake_time", "起床"], ["breakfast_time", "早餐"], ["lunch_time", "午餐"], ["dinner_time", "晚餐"], ["sleep_time", "睡覺"]].map(([k, l]) => <Field key={k} label={`平常${l}時間`}><input type="time" className={inputCls} value={form[k]} onChange={set(k)} /></Field>)}
            </div>
          )}
          <BigButton icon={ArrowRight} onClick={saveProfile}>下一步</BigButton>
        </Card>
      )}

      {step === 2 && (
        <Card className="space-y-3">
          <p className="text-lg">把藥記得放到手機桌面，提醒才會像 App 一樣跳出來。</p>
          <InstallGuide />
          <BigButton icon={ArrowRight} onClick={() => setStep(3)}>我已經完成，下一步</BigButton>
          <button type="button" className="w-full text-base text-muted-foreground underline" onClick={() => setStep(3)}>先跳過（iPhone 不加入主畫面就無法收到提醒）</button>
        </Card>
      )}

      {step >= 3 && (
        <Card className="space-y-3">
          <p className="flex items-start gap-2 rounded-2xl bg-warn-soft p-3 text-lg text-warn-strong"><AlarmClock className="mt-1 h-6 w-6 shrink-0" />網頁推播可能受網路、手機通知設定與系統限制影響，也無法突破靜音或勿擾模式。重要的藥請另外設定手機鬧鐘備援。</p>
          <PushPanel onDone={() => setStep(4)} />
          <BigButton icon={Users} tone="ok" onClick={finish}>完成設定，開始使用</BigButton>
        </Card>
      )}
    </main>
  );
}

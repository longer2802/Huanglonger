import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AlarmClock, ArrowRight, Check, ChevronLeft, HeartHandshake, User, UserPlus } from "lucide-react";
import { toast } from "sonner";
import BigButton from "@/components/BigButton";
import { Card } from "@/components/Page";
import AppIcon from "@/components/AppIcon";
import Avatar from "@/components/Avatar";
import { AVATARS, avatarById } from "@/components/avatars";
import InstallGuide from "@/components/InstallGuide";
import PushPanel from "@/components/PushPanel";
import Field, { inputCls } from "@/components/med/Field";
import { useAuth } from "@/lib/AuthContext";
import { useProfile } from "@/lib/hooks";

export const Route = createFileRoute("/_authed/onboarding")({ head: () => ({ meta: [{ title: "開始使用｜藥記得" }] }), component: Onboarding });

const STEPS = ["選擇身分", "個人資料", "加入主畫面", "開啟提醒", "測試通知"];

function Footer({ onBack, children }) {
  return (
    <div className="flex gap-3 pt-2">
      {onBack && (
        <button type="button" onClick={onBack} className="flex min-h-[60px] shrink-0 items-center justify-center gap-1 rounded-2xl border border-border bg-card px-5 text-lg font-semibold text-foreground shadow-card">
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />上一步
        </button>
      )}
      <div className="flex-1">{children}</div>
    </div>
  );
}

function Onboarding() {
  const { user } = useAuth();
  const { profile, save } = useProfile();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const form = f || { display_name: profile?.display_name || user?.full_name || "", avatar: avatarById(profile?.avatar)?.id || "grandpa", family_title: profile?.family_title || "", language: profile?.language || "zh-TW", emergency_name: profile?.emergency_name || "", emergency_phone: profile?.emergency_phone || "", wake_time: profile?.wake_time || "07:00", breakfast_time: profile?.breakfast_time || "08:00", lunch_time: profile?.lunch_time || "12:30", dinner_time: profile?.dinner_time || "18:30", sleep_time: profile?.sleep_time || "22:00" };
  const set = (k) => (e) => setF({ ...form, [k]: e.target.value });
  const back = () => { setStep((s) => Math.max(0, s - 1)); window.scrollTo({ top: 0 }); };
  const go = (n) => { setStep(n); window.scrollTo({ top: 0 }); };
  const run = async (fn) => { if (busy) return; setBusy(true); try { await fn(); } catch (e) { toast.error(e.message || "儲存失敗，請再試一次"); } finally { setBusy(false); } };

  const pickRole = (role) => run(async () => { await save({ role, display_name: form.display_name || "我" }); go(1); });
  const saveProfile = () => run(async () => {
    if (!form.display_name.trim()) { toast.error("請輸入姓名或暱稱"); return; }
    await save({ ...form });
    if (profile?.role === "member") { await save({ onboarding_done: true }); navigate({ to: "/family/join" }); return; }
    go(2);
  });
  const finish = () => run(async () => { await save({ onboarding_done: true, backup_alarm_ack: true, install_guide_seen: true }); navigate({ to: profile?.role === "caregiver" ? "/family" : "/home" }); });
  const shown = Math.min(step, 4);

  return (
    <main className="mx-auto max-w-xl px-4 pb-16 pt-safe">
      <header className="sticky top-0 z-20 -mx-4 mb-4 border-b border-border/70 bg-background/90 px-4 pb-3 pt-3 backdrop-blur">
        <div className="flex items-center gap-3">
          {step > 0 ? (
            <button type="button" onClick={back} aria-label="返回上一步" className="-ml-1 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card shadow-card"><ChevronLeft className="h-6 w-6" /></button>
          ) : <AppIcon size={44} className="rounded-xl" />}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium tracking-wider text-muted-foreground">步驟 {shown + 1} / {STEPS.length}</p>
            <p className="text-xl font-bold text-foreground">{STEPS[shown]}</p>
          </div>
          <span className="text-sm font-semibold tracking-widest text-primary">藥記得</span>
        </div>
        <ol className="mt-3 grid grid-cols-5 gap-1.5" aria-label="設定進度">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === shown ? "step" : undefined} className={`h-1.5 rounded-full transition-colors ${i < shown ? "bg-primary" : i === shown ? "bg-gold" : "bg-muted"}`}><span className="sr-only">{s}{i < shown ? "（已完成）" : ""}</span></li>
          ))}
        </ol>
      </header>

      {step === 0 && (
        <div className="space-y-3">
          <p className="mb-1 text-lg text-muted-foreground">請選擇你使用藥記得的方式，之後可以再修改。</p>
          <BigButton icon={User} disabled={busy} onClick={() => pickRole("self")} sub="幫自己設定吃藥提醒">我要自己使用</BigButton>
          <BigButton icon={HeartHandshake} tone="outline" disabled={busy} onClick={() => pickRole("caregiver")} sub="家人在自己手機上使用，你協助管理與關心">我要照顧家人</BigButton>
          <BigButton icon={UserPlus} tone="outline" disabled={busy} onClick={() => pickRole("member")} sub="家人已經給你邀請碼或 QR Code">我要加入家人的照護群組</BigButton>
        </div>
      )}

      {step === 1 && (
        <Card className="space-y-1">
          <Field label="頭像">
            <div className="grid grid-cols-4 gap-3">
              {AVATARS.map((a) => {
                const on = form.avatar === a.id;
                return (
                  <button key={a.id} type="button" aria-pressed={on} aria-label={a.label} onClick={() => setF({ ...form, avatar: a.id })} className="flex flex-col items-center gap-1">
                    <span className={`relative rounded-full p-0.5 ${on ? "ring-2 ring-primary ring-offset-2 ring-offset-card" : ""}`}>
                      <Avatar id={a.id} size={60} />
                      {on && <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-card"><Check className="h-4 w-4" strokeWidth={3} /></span>}
                    </span>
                    <span className={`text-sm ${on ? "font-bold text-primary" : "text-muted-foreground"}`}>{a.label}</span>
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label="姓名或暱稱"><input className={inputCls} value={form.display_name} onChange={set("display_name")} autoComplete="name" /></Field>
          <Field label="家人怎麼稱呼你" hint="提醒時會說「爸爸早安」"><input className={inputCls} value={form.family_title} onChange={set("family_title")} placeholder="如 爸爸、阿嬤" /></Field>
          <Field label="慣用語言"><select className={inputCls} value={form.language} onChange={set("language")}><option value="zh-TW">國語（繁體中文）</option><option value="nan-TW">台語（家人錄音）</option></select></Field>
          <div className="grid grid-cols-2 gap-1">
            <Field label="緊急聯絡人"><input className={inputCls} value={form.emergency_name} onChange={set("emergency_name")} /></Field>
            <Field label="聯絡電話"><input type="tel" inputMode="tel" className={inputCls} value={form.emergency_phone} onChange={set("emergency_phone")} /></Field>
          </div>
          {profile?.role !== "member" && (
            <>
              <p className="px-3 pt-3 text-base font-semibold text-foreground/85">平常作息（用來建議提醒時間）</p>
              <div className="grid grid-cols-2 gap-1">
                {[["wake_time", "起床"], ["breakfast_time", "早餐"], ["lunch_time", "午餐"], ["dinner_time", "晚餐"], ["sleep_time", "睡覺"]].map(([k, l]) => <Field key={k} label={l}><input type="time" className={inputCls} value={form[k]} onChange={set(k)} /></Field>)}
              </div>
            </>
          )}
          <Footer onBack={back}><BigButton icon={ArrowRight} disabled={busy} onClick={saveProfile}>下一步</BigButton></Footer>
        </Card>
      )}

      {step === 2 && (
        <Card className="space-y-3">
          <p className="text-lg">把藥記得放到手機桌面，提醒才會像 App 一樣跳出來。</p>
          <InstallGuide />
          <Footer onBack={back}><BigButton icon={ArrowRight} onClick={() => go(3)}>完成，下一步</BigButton></Footer>
          <button type="button" className="w-full text-base text-muted-foreground underline" onClick={() => go(3)}>先跳過（iPhone 不加入主畫面就無法收到提醒）</button>
        </Card>
      )}

      {step >= 3 && (
        <Card className="space-y-3">
          <p className="flex items-start gap-3 rounded-xl border border-warn/40 bg-warn-soft p-4 text-base text-warn-strong"><AlarmClock className="mt-0.5 h-6 w-6 shrink-0" />網頁推播可能受網路、手機通知設定與系統限制影響，也無法突破靜音或勿擾模式。重要的藥請另外設定手機鬧鐘備援。</p>
          <PushPanel onDone={() => setStep(4)} />
          <Footer onBack={back}><BigButton icon={Check} tone="ok" disabled={busy} onClick={finish}>完成設定，開始使用</BigButton></Footer>
        </Card>
      )}
    </main>
  );
}

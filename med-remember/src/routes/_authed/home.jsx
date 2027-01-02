import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, Clock3, HelpCircle, Phone, Pill, Plus, Volume2 } from "lucide-react";
import { ActionTile, NextDoseHero, Timeline } from "@/components/HomeParts";
import { toast } from "sonner";
import BigButton from "@/components/BigButton";
import { Card } from "@/components/Page";
import ConfirmTaken from "@/components/ConfirmTaken";
import Avatar from "@/components/Avatar";
import { confirmEvent, getToday, requestHelp } from "@/lib/server-fns";
import { actionId, useFn, useNow, useProfile } from "@/lib/hooks";
import { fmtDate, minutesLabel, taipeiParts } from "@/lib/time";

export const Route = createFileRoute("/_authed/home")({ head: () => ({ meta: [{ title: "首頁｜藥記得" }] }), component: HomePage });

function HomePage() {
  const { profile } = useProfile();
  const now = useNow(15000);
  const q = useFn(getToday, ["today"], {}, { refetchInterval: 60000 });
  const confirm = useServerFn(confirmEvent), help = useServerFn(requestHelp);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [ask, setAsk] = useState(false);
  const d = q.data;
  const next = d?.next;
  const p = now ? taipeiParts(now) : null;
  const greet = !p ? "" : p.hour < 11 ? "早安" : p.hour < 14 ? "午安" : p.hour < 18 ? "下午好" : "晚安";
  const items = (d?.events || []).flatMap((e) => e.items);
  const done = items.filter((i) => i.status === "taken").length;
  const due = next && now && Date.parse(next.scheduled_at) <= now.getTime() + 15 * 60000;

  const act = async (action) => {
    if (!next) return;
    try {
      const r = await confirm({ data: { id: next.id, action, clientActionId: actionId(), offline: !navigator.onLine } });
      if (r.already) toast.info(`這次用藥已於 ${new Date(r.already.at).toLocaleTimeString("zh-TW", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit" })} 記錄服用`);
      else toast.success({ all: "已記錄，做得很好！", snooze: "好的，稍後再提醒你", uncertain: "已停止催促，並通知家人協助核對。請先不要自行補吃。" }[action]);
      qc.invalidateQueries({ queryKey: ["today"] });
    } catch (e) { toast.error(e.message); }
  };

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 pb-28 pt-4">
      <header className="flex items-center gap-3.5">
        <Avatar id={profile?.avatar} name={profile?.display_name} size={56} />
        <div className="min-w-0">
          <p className="truncate text-[28px] font-bold leading-tight">{greet}，{profile?.family_title || profile?.display_name || ""}！</p>
          {p && <p className="mt-0.5 text-lg text-muted-foreground">今天是 {fmtDate(p.date)}・現在 <span className="tabular font-semibold text-foreground">{p.time}</span></p>}
        </div>
      </header>

      {d?.alerts?.length > 0 && (
        <Card className="border-care/40 bg-care-soft">
          <p className="flex items-center gap-2 text-lg font-bold text-care-strong"><HelpCircle className="h-6 w-6" />家人已收到通知</p>
          <p className="mt-1 text-base">{d.alerts[0].message}</p>
        </Card>
      )}

      {q.isLoading ? (
        <NextDoseHero><p className="py-8 text-xl">載入中…</p></NextDoseHero>
      ) : next ? (
        <NextDoseHero
          time={next.time} label={next.label} tomorrow={next.date !== d.today} status={next.status}
          countdown={now ? (Date.parse(next.scheduled_at) > now.getTime() ? `還有 ${minutesLabel(Date.parse(next.scheduled_at) - now.getTime())}` : `已經過了 ${minutesLabel(now.getTime() - Date.parse(next.scheduled_at))}`) : null}
          meds={next.items.filter((i) => i.status === "pending").map((i) => ({ id: i.id, name: i.med_name, dose: i.dose_text }))}
          done={done} total={items.length}
        />
      ) : (
        <NextDoseHero done={done} total={items.length}>
          <p className="mt-3 text-2xl font-semibold">今天沒有待確認的用藥了</p>
          <Link to="/meds/new" className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-white/10 px-4 text-lg font-semibold ring-1 ring-white/20"><Plus className="h-5 w-5" />新增藥物</Link>
        </NextDoseHero>
      )}

      <div className="grid gap-3">
        <BigButton icon={CheckCircle2} tone="ok" className="min-h-[68px] text-xl" onClick={() => setAsk(true)} disabled={!next || !due} sub={next && !due ? "用藥時間前 15 分鐘才能確認" : undefined}>我已經吃好了</BigButton>
        <div className="grid grid-cols-2 gap-3">
          <ActionTile icon={Pill} onClick={() => next && navigate({ to: "/event/$id", params: { id: next.id } })} disabled={!next}>查看現在要吃的藥</ActionTile>
          <ActionTile icon={Clock3} accent="gold" onClick={() => act("snooze")} disabled={!next || !due}>稍後再提醒</ActionTile>
          <ActionTile icon={HelpCircle} accent="care" onClick={() => act("uncertain")} disabled={!next || !due}>我不確定有沒有吃</ActionTile>
          <ActionTile icon={Phone} onClick={async () => { const r = await help({ data: {} }).catch((e) => toast.error(e.message)); if (r) toast.success(r.members ? `已通知 ${r.members} 位家人` : "還沒有家人加入，請到「家庭照護」邀請"); }}>聯絡家人</ActionTile>
          <ActionTile icon={Volume2} className="col-span-2 min-h-[76px] flex-row items-center justify-start" onClick={() => next && navigate({ to: "/event/$id", params: { id: next.id }, search: { play: 1 } })} disabled={!next} sub="家人錄音或語音朗讀">播放語音</ActionTile>
        </div>
      </div>

      <Card>
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-xl font-bold">今日用藥時間軸</h2>
          {items.length > 0 && <span className="tabular text-base text-muted-foreground">{done} / {items.length} 項已確認</span>}
        </div>
        {(d?.events || []).length === 0 ? <p className="text-lg text-muted-foreground">今天沒有排定的用藥。</p> : <Timeline events={d.events} currentId={next?.id} />}
      </Card>
      <ConfirmTaken open={ask} onOpenChange={setAsk} onConfirm={() => act("all")} />
    </main>
  );
}

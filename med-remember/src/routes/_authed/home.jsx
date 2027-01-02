import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, Clock3, HelpCircle, Phone, Pill, Plus, Volume2 } from "lucide-react";
import { toast } from "sonner";
import BigButton from "@/components/BigButton";
import StatusPill from "@/components/StatusPill";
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
      <header>
        <div className="flex items-center gap-3"><Avatar id={profile?.avatar} name={profile?.display_name} size={52} /><p className="text-3xl font-bold">{greet}，{profile?.family_title || profile?.display_name || ""}！</p></div>
        {p && <p className="mt-1 text-xl text-muted-foreground">今天是 {fmtDate(p.date)}，現在 <span className="tabular font-bold text-foreground">{p.time}</span></p>}
      </header>

      {d?.alerts?.length > 0 && (
        <Card className="border-care/40 bg-care-soft">
          <p className="flex items-center gap-2 text-lg font-bold text-care-strong"><HelpCircle className="h-6 w-6" />家人已收到通知</p>
          <p className="mt-1 text-base">{d.alerts[0].message}</p>
        </Card>
      )}

      <Card>
        <p className="text-lg font-semibold text-muted-foreground">下一次用藥</p>
        {q.isLoading ? <p className="py-6 text-xl">載入中…</p> : next ? (
          <>
            <div className="mt-1 flex flex-wrap items-end gap-3">
              <span className="tabular text-[44px] font-black leading-none text-primary">{next.time}</span>
              <span className="pb-1 text-xl font-semibold">{next.label}{next.date !== d.today ? "（明天）" : ""}</span>
              <StatusPill status={next.status} big className="mb-1" />
            </div>
            {now && <p className="mt-2 text-xl">{Date.parse(next.scheduled_at) > now.getTime() ? `還有 ${minutesLabel(Date.parse(next.scheduled_at) - now.getTime())}` : `已經過了 ${minutesLabel(now.getTime() - Date.parse(next.scheduled_at))}`}</p>}
            <ul className="mt-3 space-y-1 text-xl">
              {next.items.filter((i) => i.status === "pending").map((i) => <li key={i.id} className="flex items-center gap-2"><Pill className="h-6 w-6 text-primary" />{i.med_name} <span className="text-muted-foreground">{i.dose_text}</span></li>)}
            </ul>
          </>
        ) : (
          <div className="py-4">
            <p className="text-xl">今天沒有待確認的用藥了。</p>
            <Link to="/meds/new" className="mt-3 inline-flex items-center gap-2 text-lg font-bold text-primary underline"><Plus className="h-5 w-5" />新增藥物</Link>
          </div>
        )}
        {items.length > 0 && (
          <div className="mt-4">
            <div className="flex justify-between text-lg"><span>今日進度</span><span className="font-bold">{done} / {items.length} 項</span></div>
            <div className="mt-2 h-4 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={items.length}>
              <div className="h-full rounded-full bg-ok" style={{ width: `${(done / items.length) * 100}%` }} />
            </div>
          </div>
        )}
      </Card>

      <div className="grid gap-3">
        <BigButton icon={Pill} onClick={() => next && navigate({ to: "/event/$id", params: { id: next.id } })} disabled={!next}>查看現在要吃的藥</BigButton>
        <BigButton icon={CheckCircle2} tone="ok" onClick={() => setAsk(true)} disabled={!next || !due}>我已經吃好了</BigButton>
        <div className="grid grid-cols-2 gap-3">
          <BigButton icon={Clock3} tone="soft" onClick={() => act("snooze")} disabled={!next || !due}>稍後再提醒</BigButton>
          <BigButton icon={HelpCircle} tone="care" onClick={() => act("uncertain")} disabled={!next || !due}>我不確定有沒有吃</BigButton>
          <BigButton icon={Phone} tone="outline" onClick={async () => { const r = await help({ data: {} }).catch((e) => toast.error(e.message)); if (r) toast.success(r.members ? `已通知 ${r.members} 位家人` : "還沒有家人加入，請到「家庭照護」邀請"); }}>聯絡家人</BigButton>
          <BigButton icon={Volume2} tone="outline" onClick={() => next && navigate({ to: "/event/$id", params: { id: next.id }, search: { play: 1 } })} disabled={!next}>播放語音</BigButton>
        </div>
      </div>

      <Card>
        <h2 className="mb-3 text-xl font-bold">今日用藥時間軸</h2>
        {(d?.events || []).length === 0 ? <p className="text-lg text-muted-foreground">今天沒有排定的用藥。</p> : (
          <ol className="space-y-2">
            {d.events.map((e) => (
              <li key={e.id}>
                <Link to="/event/$id" params={{ id: e.id }} className="flex items-center gap-3 rounded-2xl border p-3 hover:bg-secondary/50">
                  <span className="tabular w-16 text-2xl font-bold">{e.time}</span>
                  <span className="flex-1"><span className="block text-lg font-semibold">{e.label}</span><span className="text-base text-muted-foreground">{e.items.length} 項藥物</span></span>
                  <StatusPill status={e.status} />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Card>
      <ConfirmTaken open={ask} onOpenChange={setAsk} onConfirm={() => act("all")} />
    </main>
  );
}

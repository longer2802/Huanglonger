import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BellRing, CheckCircle2, Clock3, HelpCircle, ListChecks, Phone, Pill } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import BigButton from "@/components/BigButton";
import StatusPill from "@/components/StatusPill";
import PhotoZoom from "@/components/PhotoZoom";
import VoicePlay from "@/components/VoicePlay";
import ConfirmTaken from "@/components/ConfirmTaken";
import { confirmEvent, getEvent, requestHelp } from "@/lib/server-fns";
import { actionId, useFn, useOnline } from "@/lib/hooks";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/time";
import { LOGTXT } from "@/lib/labels";
import { getTonePref, playTone, unlockAudio } from "@/lib/tones";

export const Route = createFileRoute("/_authed/event/$id")({
  validateSearch: (s) => ({ play: s.play ? 1 : undefined, ring: s.ring ? 1 : undefined }),
  head: () => ({ meta: [{ title: "本次用藥｜藥記得" }] }),
  component: EventPage,
});

const MEAL = { before: "飯前", after: "飯後", with: "隨餐", bedtime: "睡前", any: "不限", unknown: "" };

function EventPage() {
  const { id } = Route.useParams();
  const { play, ring } = Route.useSearch();
  const [ringBlocked, setRingBlocked] = useState(false);
  // 從通知點進來：嘗試播放這台裝置選的提醒音；手機擋下自動播放時改顯示按鈕
  useEffect(() => {
    if (!ring || getTonePref().id === "none") return;
    playTone().then((ok) => setRingBlocked(!ok));
  }, [ring]);
  const q = useFn(getEvent, ["event", id], { id });
  const confirm = useServerFn(confirmEvent), help = useServerFn(requestHelp);
  const qc = useQueryClient();
  const online = useOnline();
  const [picked, setPicked] = useState([]);
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);
  if (q.isLoading) return <Page title="載入中…" back />;
  if (!q.data) return <Page title="找不到這次用藥" back><p className="text-lg">可能已被取消，或你沒有查看權限。</p></Page>;
  const { event: ev, items, meds, voices, logs, canConfirm, profile } = q.data;
  const pending = items.filter((i) => i.status === "pending" || i.status === "uncertain");
  const taken = items.filter((i) => i.status === "taken");
  const closed = ["confirmed", "uncertain", "help"].includes(ev.status);

  const run = async (action, itemIds) => {
    if (!online) { toast.error("目前離線，紀錄尚未送出。請連上網路再按一次，避免狀態不確定。"); return; }
    setBusy(true);
    try {
      const r = await confirm({ data: { id: ev.id, action, itemIds, clientActionId: actionId() } });
      if (r.already) toast.info(`已於 ${fmtTime(r.already.at)} 記錄服用${r.already.by ? `（${r.already.by}）` : ""}`);
      else toast.success({ all: "已記錄全部服用", items: "已記錄勾選的藥物", snooze: "好的，10 分鐘後再提醒", uncertain: "已通知家人協助核對，請先不要自行補吃", help: "已通知家人" }[action]);
      setPicked([]);
      await qc.invalidateQueries();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Page title={`${ev.time} ${ev.label}`} subtitle={fmtDate(ev.date)} back actions={<StatusPill status={ev.status} big />}>
      {taken.length > 0 && (
        <Card className="mb-4 border-ok/40 bg-ok-soft">
          <p className="flex items-center gap-2 text-xl font-bold text-ok"><CheckCircle2 className="h-7 w-7" />您在 {fmtDateTime(taken[0].taken_at)} 已記錄服用{taken.length < items.length ? ` ${taken.length} 項` : ""}。</p>
          <p className="mt-1 text-lg">如不確定，請先聯絡家人或藥師確認，不要自行補吃。</p>
        </Card>
      )}
      {ev.status === "uncertain" && <Card className="mb-4 border-care/40 bg-care-soft"><p className="text-lg font-bold text-care-strong">已標記「不確定有沒有吃」，系統已停止催促並通知家人。請核對藥盒或聯絡家人、醫師或藥師，不要自行補吃。</p></Card>}
      {ringBlocked && !closed && (
        <button type="button" onClick={() => { unlockAudio(); playTone().then((ok) => setRingBlocked(!ok)); }} className="mb-4 flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-warn-soft text-lg font-bold text-warn-strong">
          <BellRing className="h-6 w-6" />播放提醒音
        </button>
      )}
      {voices.length > 0 && <div className="mb-4 space-y-2">{voices.map((v) => <VoicePlay key={v.id} rec={v} autoFocus={!!play} />)}</div>}

      <div className="space-y-3">
        {items.map((it) => {
          const m = meds[it.medication_id] || {};
          const canPick = canConfirm && (it.status === "pending" || it.status === "uncertain");
          return (
            <Card key={it.id} className={picked.includes(it.id) ? "ring-4 ring-primary" : ""}>
              <div className="flex items-start gap-3">
                <Pill className="mt-1 h-8 w-8 shrink-0 text-primary" />
                <div className="flex-1">
                  <p className="text-2xl font-bold">{it.med_name}</p>
                  {m.english_name && <p className="text-base text-muted-foreground">{m.english_name} {m.strength}</p>}
                  <p className="mt-1 text-xl">每次 <b>{it.dose_text || "依醫囑"}</b>{MEAL[m.meal_relation] ? `・${MEAL[m.meal_relation]}` : ""}</p>
                </div>
                <StatusPill status={it.status === "taken" ? "confirmed" : it.status === "uncertain" ? "uncertain" : ev.status === "overdue" ? "overdue" : "waiting"} />
              </div>
              {(m.bag || m.pill) && <div className="mt-3 grid grid-cols-2 gap-2"><PhotoZoom src={m.bag} alt="藥袋照片" /><PhotoZoom src={m.pill} alt="藥品照片" /></div>}
              {m.instructions && <p className="mt-3 whitespace-pre-line text-lg"><b>服用說明：</b>{m.instructions}</p>}
              {m.warnings && <p className="mt-2 whitespace-pre-line rounded-2xl bg-warn-soft p-3 text-lg text-warn-strong"><b>注意事項：</b>{m.warnings}</p>}
              {m.family_note && <p className="mt-2 rounded-2xl bg-secondary p-3 text-lg"><b>家人備註：</b>{m.family_note}</p>}
              {it.status === "taken" && <p className="mt-2 text-base text-ok">已於 {fmtDateTime(it.taken_at)} 由 {it.taken_by_name} 記錄</p>}
              {canPick && items.length > 1 && (
                <label className="mt-3 flex min-h-[56px] cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 text-lg font-semibold">
                  <input type="checkbox" className="h-7 w-7 accent-[hsl(var(--primary))]" checked={picked.includes(it.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, it.id] : p.filter((x) => x !== it.id)))} />
                  這項已經吃了
                </label>
              )}
            </Card>
          );
        })}
      </div>

      <p className="my-4 text-base text-muted-foreground">請以藥袋上的藥名及醫囑為準。本 App 不會依照藥物外觀判斷藥品，也不提供劑量建議。</p>

      {canConfirm && !closed && pending.length > 0 && (
        <div className="space-y-3">
          <BigButton icon={CheckCircle2} tone="ok" disabled={busy} onClick={() => setAsk("all")}>我已經全部吃好了</BigButton>
          {items.length > 1 && <BigButton icon={ListChecks} tone="soft" disabled={busy || !picked.length} onClick={() => setAsk("items")} sub={picked.length ? `已勾選 ${picked.length} 項` : "請先在上方勾選已吃的藥"}>只完成部分用藥</BigButton>}
          <div className="grid grid-cols-2 gap-3">
            <BigButton icon={Clock3} tone="soft" disabled={busy} onClick={() => run("snooze")}>10 分鐘後再提醒</BigButton>
            <BigButton icon={HelpCircle} tone="care" disabled={busy} onClick={() => run("uncertain")}>我不確定有沒有吃</BigButton>
          </div>
        </div>
      )}
      <div className="mt-3 grid gap-3">
        <BigButton icon={Phone} tone="outline" onClick={() => run("help")} disabled={busy || !canConfirm}>聯絡家人</BigButton>
        {profile?.emergency_phone && <a href={`tel:${profile.emergency_phone}`} className="flex min-h-[60px] items-center justify-center rounded-2xl border-2 text-lg font-bold">撥打緊急聯絡人 {profile.emergency_name}</a>}
      </div>

      {logs.length > 0 && (
        <Card className="mt-4">
          <h2 className="mb-2 text-lg font-bold">這次的紀錄</h2>
          <ul className="space-y-1 text-base">{logs.map((l) => <li key={l.id}>{fmtDateTime(l.at)}・{l.actor_name}・{LOGTXT[l.action] || l.action}{l.offline ? "（離線補送）" : ""}{l.note ? `：${l.note}` : ""}</li>)}</ul>
        </Card>
      )}
      <ConfirmTaken open={!!ask} partial={ask === "items"} onOpenChange={(o) => !o && setAsk(null)} onConfirm={() => run(ask, ask === "items" ? picked : undefined)} />
    </Page>
  );
}

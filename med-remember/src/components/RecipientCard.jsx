import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BellOff, CalendarDays, Mic, Package, Pill, ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/Page";
import StatusPill from "@/components/StatusPill";
import { ackAlert, removeMember } from "@/lib/server-fns";
import { fmtTime } from "@/lib/time";

/** 家人總覽：照護者看到的一位長輩 */
export default function RecipientCard({ r, onChange }) {
  const ack = useServerFn(ackAlert), leave = useServerFn(removeMember);
  const L = ({ to, icon: Icon, children, show = true }) => show ? <Link to={to} search={{ as: r.recipientId }} className="flex min-h-[52px] items-center justify-center gap-1 rounded-2xl bg-secondary text-base font-bold"><Icon className="h-5 w-5" />{children}</Link> : null;
  return (
    <Card>
      <div className="flex items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-3xl" aria-hidden="true">{r.avatar || "🙂"}</span>
        <div className="flex-1"><p className="text-xl font-bold">{r.name}</p><p className="text-base text-muted-foreground">你是{r.relation}</p></div>
      </div>
      {!r.perms.view ? <p className="mt-3 text-lg">對方尚未授權你查看用藥資料。</p> : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 text-lg">
            <p>今日完成 <b>{r.doneItems}/{r.totalItems}</b></p>
            <p>最後確認 <b>{r.lastConfirmed ? fmtTime(r.lastConfirmed) : "—"}</b></p>
            <p>下一次 <b>{r.next ? r.next.time : "—"}</b></p>
            <p>藥快吃完 <b className={r.lowStock ? "text-danger-strong" : ""}>{r.lowStock} 項</b></p>
            <p className="col-span-2">下次回診 <b>{r.nextAppointment ? `${r.nextAppointment.date} ${r.nextAppointment.time || ""} ${r.nextAppointment.hospital || ""}` : "—"}</b></p>
            <p className={`col-span-2 flex items-center gap-1 ${r.devices ? "" : "font-bold text-danger-strong"}`}>{!r.devices && <BellOff className="h-5 w-5" />}推播裝置：{r.devices ? `${r.devices} 台已訂閱` : "尚未開啟，對方收不到提醒"}</p>
          </div>
          {r.pending.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{r.pending.map((p) => <Link key={p.id} to="/event/$id" params={{ id: p.id }} className="flex items-center gap-2 text-lg"><span className="font-bold">{p.time}</span><StatusPill status={p.status} /></Link>)}</div>}
          {r.alerts.map((a) => (
            <div key={a.id} className="mt-2 rounded-2xl bg-care-soft p-3 text-lg text-care-strong">
              {a.message}
              <button type="button" className="ml-2 font-bold underline" onClick={async () => { await ack({ data: { id: a.id, resolve: true } }); toast.success("已標記為處理完成"); onChange?.(); }}>我已處理</button>
            </div>
          ))}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <L to="/records" icon={ClipboardList}>看紀錄</L>
            <L to="/meds" icon={Pill}>藥物</L>
            <L to="/inventory" icon={Package}>庫存</L>
            <L to="/appointments" icon={CalendarDays}>回診</L>
            <L to="/family/voice" icon={Mic} show={r.perms.record}>錄製語音</L>
          </div>
        </>
      )}
      <button type="button" className="mt-3 text-base text-muted-foreground underline" onClick={async () => { if (confirm("確定退出這個照護群組？")) { await leave({ data: { id: r.memberId } }); onChange?.(); } }}>退出照護</button>
    </Card>
  );
}

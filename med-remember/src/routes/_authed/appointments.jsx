import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { CalendarPlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import BigButton from "@/components/BigButton";
import Field, { inputCls } from "@/components/med/Field";
import { deleteAppointment, getAppointments, saveAppointment } from "@/lib/server-fns";
import { fmtDate, todayTaipei } from "@/lib/time";
import { useFn } from "@/lib/hooks";

export const Route = createFileRoute("/_authed/appointments")({
  validateSearch: (s) => ({ as: typeof s.as === "string" ? s.as : undefined }),
  head: () => ({ meta: [{ title: "回診與領藥｜藥記得" }] }),
  component: Appts,
});

const blank = () => ({ kind: "visit", hospital: "", department: "", doctor: "", date: todayTaipei(), time: "09:00", ticket_no: "", notes: "", pickup_date: "" });

function Appts() {
  const { as } = Route.useSearch();
  const q = useFn(getAppointments, ["appts"], { subjectId: as });
  const save = useServerFn(saveAppointment), del = useServerFn(deleteAppointment);
  const [f, setF] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    try {
      const { id, ...appt } = f;
      await save({ data: { subjectId: as, id, appt: { ...appt, time: appt.time || null, pickup_date: appt.pickup_date || null } } });
      toast.success("已儲存，前一天晚上 7 點與當天會提醒"); setF(null); q.refetch();
    } catch (e) { toast.error(e.message); }
  };
  return (
    <Page title="回診與領藥" back>
      {f ? (
        <Card className="mb-4 space-y-2">
          <Field label="類型"><select className={inputCls} value={f.kind} onChange={set("kind")}><option value="visit">回診</option><option value="pickup">領慢性處方箋藥物</option></select></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="醫院名稱"><input className={inputCls} value={f.hospital} onChange={set("hospital")} /></Field>
            <Field label="科別"><input className={inputCls} value={f.department} onChange={set("department")} /></Field>
            <Field label="醫師"><input className={inputCls} value={f.doctor} onChange={set("doctor")} /></Field>
            <Field label="掛號號碼"><input className={inputCls} value={f.ticket_no} onChange={set("ticket_no")} /></Field>
            <Field label="日期"><input type="date" className={inputCls} value={f.date} onChange={set("date")} /></Field>
            <Field label="看診時間"><input type="time" className={inputCls} value={f.time} onChange={set("time")} /></Field>
          </div>
          <Field label="慢性處方箋領藥日期"><input type="date" className={inputCls} value={f.pickup_date} onChange={set("pickup_date")} /></Field>
          <Field label="注意事項"><textarea rows={2} className={`${inputCls} py-2`} value={f.notes} onChange={set("notes")} placeholder="如：空腹抽血、帶健保卡" /></Field>
          <div className="grid grid-cols-2 gap-2"><BigButton tone="outline" onClick={() => setF(null)}>取消</BigButton><BigButton onClick={submit}>儲存</BigButton></div>
        </Card>
      ) : <BigButton icon={CalendarPlus} className="mb-4" onClick={() => setF(blank())}>新增回診或領藥</BigButton>}
      <div className="space-y-3">
        {q.data?.map((a) => (
          <Card key={a.id}>
            <button type="button" className="w-full text-left" onClick={() => setF({ ...blank(), ...a })}>
              <p className="text-xl font-bold">{fmtDate(a.date)} {a.time}</p>
              <p className="text-lg">{a.kind === "pickup" ? "領藥" : "回診"}・{a.hospital} {a.department} {a.doctor}{a.ticket_no ? `・${a.ticket_no} 號` : ""}</p>
              {a.pickup_date && <p className="text-base">領藥日：{a.pickup_date}</p>}
              {a.notes && <p className="text-base text-muted-foreground">{a.notes}</p>}
            </button>
            <button type="button" className="mt-2 flex items-center gap-1 text-base font-bold text-danger-strong" onClick={async () => { if (confirm("取消這筆預約？")) { await del({ data: { subjectId: as, id: a.id } }); q.refetch(); } }}><Trash2 className="h-5 w-5" />取消</button>
          </Card>
        ))}
        {q.data?.length === 0 && <Card><p className="text-lg">沒有即將到來的回診。</p></Card>}
      </div>
    </Page>
  );
}

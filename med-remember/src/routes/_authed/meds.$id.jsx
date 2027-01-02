import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, Pause, Pencil, Play, Plus, Square, Pill } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import BigButton from "@/components/BigButton";
import MedForm from "@/components/med/MedForm";
import ScheduleEditor from "@/components/med/ScheduleEditor";
import PhotoZoom from "@/components/PhotoZoom";
import { activateSchedules, getMedication, logPrn, saveMedication, saveSchedule, setMedicationStatus, setScheduleStatus } from "@/lib/server-fns";
import { describeSchedule, validateSchedule } from "@/lib/schedule";
import { todayTaipei } from "@/lib/time";
import { actionId, useFn, useProfile } from "@/lib/hooks";
import { MEAL } from "@/lib/labels";

export const Route = createFileRoute("/_authed/meds/$id")({
  validateSearch: (s) => ({ as: typeof s.as === "string" ? s.as : undefined }),
  head: () => ({ meta: [{ title: "藥物資料｜藥記得" }] }),
  component: MedDetail,
});

const FIELDS = ["name", "english_name", "strength", "hospital", "prescribed_date", "dose_amount", "dose_unit", "frequency_text", "meal_relation", "days", "start_date", "end_date", "total_quantity", "instructions", "warnings", "family_note", "prn"];

function MedDetail() {
  const { id } = Route.useParams();
  const { as } = Route.useSearch();
  const { profile } = useProfile();
  const q = useFn(getMedication, ["med", id], { id, subjectId: as });
  const qc = useQueryClient();
  const fns = { saveMed: useServerFn(saveMedication), saveSch: useServerFn(saveSchedule), act: useServerFn(activateSchedules), medSt: useServerFn(setMedicationStatus), schSt: useServerFn(setScheduleStatus), prn: useServerFn(logPrn) };
  const [edit, setEdit] = useState(null);
  const [ok, setOk] = useState(false);
  const [sched, setSched] = useState(null);
  const run = async (f, msg) => { try { await f(); toast.success(msg); await qc.invalidateQueries(); } catch (e) { toast.error(e.message); } };
  if (q.isLoading) return <Page title="載入中…" back />;
  if (!q.data) return <Page title="找不到這項藥物" back />;
  const { med, photos, schedules, inventory } = q.data;

  const saveEdit = () => run(async () => {
    if (!ok) throw new Error("請勾選「我已確認與藥袋及醫囑一致」");
    const clean = Object.fromEntries(FIELDS.filter((k) => edit[k] !== undefined && edit[k] !== "").map((k) => [k, edit[k]]));
    await fns.saveMed({ data: { subjectId: as, id: med.id, med: clean, confirmed: true, force_duplicate: true } });
    setEdit(null); setOk(false);
  }, "已更新，未來的提醒已同步調整");
  const saveSched = () => run(async () => {
    const e = validateSchedule(sched.value); if (e.length) throw new Error(e.join("；"));
    const { id: sid, ...rest } = sched.value;
    const keep = ["pattern", "weekdays", "interval_days", "dates", "times", "start_date", "end_date", "long_term", "dose_amount"];
    const r = await fns.saveSch({ data: { subjectId: as, id: sid, medication_id: med.id, schedule: Object.fromEntries(keep.map((k) => [k, rest[k] ?? (k === "dates" || k === "weekdays" ? [] : k === "long_term" ? false : null)])) } });
    if (!sid) await fns.act({ data: { subjectId: as, ids: [r.id] } });
    setSched(null);
  }, "排程已儲存並啟用");

  return (
    <Page title={med.name} subtitle={[med.strength, med.hospital].filter(Boolean).join("・")} back>
      {(photos.bag_photo_id || photos.pill_photo_id) && <div className="mb-4 grid grid-cols-2 gap-2"><PhotoZoom src={photos.bag_photo_id} alt="藥袋照片" /><PhotoZoom src={photos.pill_photo_id} alt="藥品照片" /></div>}
      {!edit ? (
        <Card className="mb-4 space-y-1 text-lg">
          <p>每次 <b>{med.dose_amount ?? "?"} {med.dose_unit}</b>・{MEAL[med.meal_relation]}・{med.frequency_text}</p>
          {med.instructions && <p className="whitespace-pre-line">{med.instructions}</p>}
          {med.warnings && <p className="whitespace-pre-line rounded-2xl bg-warn-soft p-3 text-warn-strong">{med.warnings}</p>}
          {med.family_note && <p>家人備註：{med.family_note}</p>}
          <p className="text-base text-muted-foreground">由 {med.created_by_name || "本人"} 確認於 {med.confirmed_at?.slice(0, 10)}</p>
          <button type="button" className="mt-2 flex items-center gap-1 font-bold text-primary underline" onClick={() => setEdit({ ...med })}><Pencil className="h-5 w-5" />修改藥物資料</button>
        </Card>
      ) : (
        <Card className="mb-4 space-y-3">
          <MedForm value={edit} onChange={setEdit} />
          <label className="flex min-h-[60px] items-center gap-3 rounded-2xl border-4 border-primary px-4 text-lg font-bold"><input type="checkbox" className="h-7 w-7" checked={ok} onChange={(e) => setOk(e.target.checked)} />我已確認與藥袋及醫囑一致</label>
          <div className="grid grid-cols-2 gap-2"><BigButton tone="outline" onClick={() => setEdit(null)}>取消</BigButton><BigButton icon={CheckCircle2} onClick={saveEdit}>儲存</BigButton></div>
        </Card>
      )}

      {med.prn ? (
        <BigButton icon={Pill} tone="ok" onClick={() => run(() => fns.prn({ data: { subjectId: as, medicationId: med.id, clientActionId: actionId() } }), "已記錄這次服用")}>記錄：剛剛吃了一次</BigButton>
      ) : (
        <Card className="mb-4">
          <h2 className="mb-2 text-xl font-bold">提醒排程</h2>
          {schedules.map((s) => (
            <div key={s.id} className="mb-3 rounded-2xl border p-3">
              <p className="text-lg font-semibold">{describeSchedule(s)}</p>
              <p className="text-base text-muted-foreground">{s.status === "paused" ? "已暫停" : s.enabled ? "提醒中" : "尚未啟用"}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="flex min-h-[48px] items-center gap-1 rounded-xl bg-secondary px-3 text-base font-bold" onClick={() => setSched({ value: { ...s } })}><Pencil className="h-5 w-5" />修改</button>
                {!s.enabled && <button type="button" className="flex min-h-[48px] items-center gap-1 rounded-xl bg-ok px-3 text-base font-bold text-primary-foreground" onClick={() => run(() => fns.act({ data: { subjectId: as, ids: [s.id] } }), "已啟用")}><Play className="h-5 w-5" />啟用</button>}
                {s.enabled && s.status === "active" && <button type="button" className="flex min-h-[48px] items-center gap-1 rounded-xl bg-warn-soft px-3 text-base font-bold text-warn-strong" onClick={() => run(() => fns.schSt({ data: { subjectId: as, id: s.id, status: "paused" } }), "已暫停，未來的提醒已取消")}><Pause className="h-5 w-5" />暫停提醒</button>}
                {s.status === "paused" && <button type="button" className="flex min-h-[48px] items-center gap-1 rounded-xl bg-secondary px-3 text-base font-bold" onClick={() => run(() => fns.schSt({ data: { subjectId: as, id: s.id, status: "active" } }), "已恢復提醒")}><Play className="h-5 w-5" />恢復</button>}
                <button type="button" className="flex min-h-[48px] items-center gap-1 rounded-xl border-2 px-3 text-base font-bold" onClick={() => confirm("確定結束這個療程？之後不會再提醒。") && run(() => fns.schSt({ data: { subjectId: as, id: s.id, status: "ended" } }), "療程已結束")}><Square className="h-5 w-5" />結束療程</button>
              </div>
            </div>
          ))}
          {sched ? (
            <div className="space-y-3 rounded-2xl border-2 border-primary p-3">
              <ScheduleEditor value={sched.value} onChange={(value) => setSched({ value })} profile={profile} />
              <div className="grid grid-cols-2 gap-2"><BigButton tone="outline" onClick={() => setSched(null)}>取消</BigButton><BigButton icon={CheckCircle2} onClick={saveSched}>儲存排程</BigButton></div>
            </div>
          ) : (
            <BigButton icon={Plus} tone="soft" onClick={() => setSched({ value: { pattern: "daily", times: [], start_date: todayTaipei(), long_term: false, dose_amount: med.dose_amount } })}>新增提醒時段</BigButton>
          )}
        </Card>
      )}
      {inventory && <Card className="mb-4 text-lg">庫存：剩 <b>{inventory.quantity_left}</b> {med.dose_unit}{inventory.per_day > 0 && `，預估 ${Math.floor(inventory.quantity_left / inventory.per_day)} 天`}</Card>}
      <div className="grid grid-cols-2 gap-2">
        {med.status === "active" ? <BigButton icon={Pause} tone="soft" onClick={() => run(() => fns.medSt({ data: { subjectId: as, id: med.id, status: "paused" } }), "已暫停這項藥物")}>暫停此藥</BigButton> : <BigButton icon={Play} tone="soft" onClick={() => run(() => fns.medSt({ data: { subjectId: as, id: med.id, status: "active" } }), "已恢復")}>恢復使用</BigButton>}
        <BigButton icon={Square} tone="outline" onClick={() => confirm("確定停止使用這項藥物？請依醫師指示操作。") && run(() => fns.medSt({ data: { subjectId: as, id: med.id, status: "ended" } }), "已標記為停止使用")}>停止使用</BigButton>
      </div>
    </Page>
  );
}

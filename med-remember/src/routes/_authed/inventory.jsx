import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Package } from "lucide-react";
import { toast } from "sonner";
import Page, { Card } from "@/components/Page";
import Field, { inputCls } from "@/components/med/Field";
import { adjustInventory, getInventory } from "@/lib/server-fns";
import { useFn } from "@/lib/hooks";

export const Route = createFileRoute("/_authed/inventory")({
  validateSearch: (s) => ({ as: typeof s.as === "string" ? s.as : undefined }),
  head: () => ({ meta: [{ title: "藥物庫存｜藥記得" }] }),
  component: Inventory,
});

function Row({ med, inv, as, onDone }) {
  const adj = useServerFn(adjustInventory);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ quantity: "", alert: (inv?.alert_days || [7, 3, 1]).join(","), expiry: inv?.expiry_date || "", pickup: inv?.next_pickup_date || "" });
  const days = inv?.per_day > 0 ? inv.quantity_left / inv.per_day : null;
  const tone = days == null ? "" : days <= 3 ? "text-danger-strong" : days <= 7 ? "text-warn-strong" : "text-ok";
  const go = async (mode) => {
    try {
      const alert_days = f.alert.split(/[,，\s]+/).map(Number).filter((n) => n > 0).slice(0, 5);
      await adj({ data: { subjectId: as, medicationId: med.id, mode, quantity: Number(f.quantity) || 0, alert_days, expiry_date: f.expiry || null, next_pickup_date: f.pickup || null } });
      toast.success({ refill: "已補充", count: "盤點完成", setup: "已儲存" }[mode]); setOpen(false); onDone();
    } catch (e) { toast.error(e.message); }
  };
  return (
    <Card>
      <button type="button" className="w-full text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <p className="flex items-center gap-2 text-xl font-bold"><Package className="h-6 w-6 text-primary" />{med.name}</p>
        {inv ? (
          <div className="mt-1 grid grid-cols-2 gap-1 text-lg">
            <p>預估剩餘 <b>{inv.quantity_left}</b> {med.dose_unit}</p>
            <p className={tone}>可用 <b>{days == null ? "—" : Math.floor(days)}</b> 天</p>
            <p className="text-base text-muted-foreground">初始 {inv.initial_quantity}・已記錄服用 {inv.taken_total || 0}</p>
            <p className="text-base text-muted-foreground">{inv.next_pickup_date ? `下次領藥 ${inv.next_pickup_date}` : ""}{inv.expiry_date ? ` 效期 ${inv.expiry_date}` : ""}</p>
          </div>
        ) : <p className="text-lg text-muted-foreground">尚未設定庫存，點這裡設定</p>}
      </button>
      {open && (
        <div className="mt-3 space-y-2 border-t pt-3">
          <Field label="數量"><input type="number" inputMode="numeric" className={inputCls} value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" className="min-h-[56px] rounded-2xl bg-primary text-lg font-bold text-primary-foreground" onClick={() => go("refill")}>補充這麼多</button>
            <button type="button" className="min-h-[56px] rounded-2xl bg-secondary text-lg font-bold" onClick={() => go("count")}>盤點剩這麼多</button>
            <button type="button" className="min-h-[56px] rounded-2xl border-2 text-lg font-bold" onClick={() => go("setup")}>只存設定</button>
          </div>
          <Field label="剩幾天時提醒（逗號分隔）"><input className={inputCls} value={f.alert} onChange={(e) => setF({ ...f, alert: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="有效期限"><input type="date" className={inputCls} value={f.expiry} onChange={(e) => setF({ ...f, expiry: e.target.value })} /></Field>
            <Field label="下次領藥日"><input type="date" className={inputCls} value={f.pickup} onChange={(e) => setF({ ...f, pickup: e.target.value })} /></Field>
          </div>
        </div>
      )}
    </Card>
  );
}

function Inventory() {
  const { as } = Route.useSearch();
  const q = useFn(getInventory, ["inventory"], { subjectId: as });
  return (
    <Page title="藥物庫存" subtitle="依已確認的服藥紀錄自動扣除，僅為預估，請定期盤點" back>
      <div className="space-y-3">{q.data?.meds.map((m) => <Row key={m.id} med={m} as={as} inv={q.data.inventory.find((i) => i.medication_id === m.id)} onDone={() => q.refetch()} />)}</div>
      {q.data?.meds.length === 0 && <Card><p className="text-lg">還沒有藥物。</p></Card>}
    </Page>
  );
}

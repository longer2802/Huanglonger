import { createFileRoute, Link } from "@tanstack/react-router";
import { Pill, Plus, Package, CalendarDays } from "lucide-react";
import Page, { Card } from "@/components/Page";
import { getMedications } from "@/lib/server-fns";
import { describeSchedule } from "@/lib/schedule";
import { useFn } from "@/lib/hooks";

export const Route = createFileRoute("/_authed/meds/")({
  validateSearch: (s) => ({ as: typeof s.as === "string" ? s.as : undefined }),
  head: () => ({ meta: [{ title: "我的藥物｜藥記得" }] }),
  component: MedsPage,
});

const STATUS = { active: ["使用中", "bg-ok-soft text-ok"], paused: ["已暫停", "bg-warn-soft text-warn-strong"], ended: ["已結束", "bg-idle-soft text-idle"] };

function MedsPage() {
  const { as } = Route.useSearch();
  const q = useFn(getMedications, ["meds"], { subjectId: as });
  const d = q.data;
  return (
    <Page title="我的藥物" actions={<Link to="/meds/new" search={{ as }} className="flex min-h-[52px] items-center gap-1 rounded-2xl bg-primary px-4 text-lg font-bold text-primary-foreground"><Plus className="h-6 w-6" />新增</Link>}>
      <div className="mb-4 grid grid-cols-2 gap-3">
        <Link to="/inventory" search={{ as }} className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl border-2 text-lg font-bold"><Package className="h-6 w-6 text-primary" />藥物庫存</Link>
        <Link to="/appointments" search={{ as }} className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl border-2 text-lg font-bold"><CalendarDays className="h-6 w-6 text-primary" />回診領藥</Link>
      </div>
      {q.isLoading && <p className="text-lg">載入中…</p>}
      {d && d.meds.length === 0 && <Card><p className="text-lg">還沒有任何藥物。按右上角「新增」拍藥袋或手動輸入。</p></Card>}
      <ul className="space-y-3">
        {d?.meds.map((m) => {
          const scheds = d.schedules.filter((s) => s.medication_id === m.id);
          const inv = d.inventory.find((i) => i.medication_id === m.id);
          const daysLeft = inv?.per_day > 0 ? Math.floor(inv.quantity_left / inv.per_day) : null;
          const [label, cls] = STATUS[m.status] || STATUS.active;
          return (
            <li key={m.id}>
              <Link to="/meds/$id" params={{ id: m.id }} search={{ as }} className="block rounded-2xl border border-border/80 bg-card shadow-card p-4">
                <div className="flex items-start gap-3">
                  <Pill className="mt-1 h-8 w-8 text-primary" />
                  <div className="flex-1">
                    <p className="text-xl font-bold">{m.name} <span className="text-base font-normal text-muted-foreground">{m.strength}</span></p>
                    <p className="text-base text-muted-foreground">{m.hospital}</p>
                    {m.prn ? <p className="text-lg">需要時才吃</p> : scheds.map((s) => <p key={s.id} className="text-lg">{describeSchedule(s)}{!s.enabled && <span className="ml-2 rounded-full bg-warn-soft px-2 text-sm font-bold text-warn-strong">尚未啟用</span>}</p>)}
                    {daysLeft != null && <p className={`text-base font-semibold ${daysLeft <= 3 ? "text-danger-strong" : daysLeft <= 7 ? "text-warn-strong" : "text-muted-foreground"}`}>預估剩 {daysLeft} 天</p>}
                  </div>
                  <span className={`rounded-full px-3 py-1 text-sm font-bold ${cls}`}>{label}</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}

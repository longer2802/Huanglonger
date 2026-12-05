import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Plus } from "lucide-react";
import { Empty, Loading, PageHeader, Tabs, ask, toast } from "../components/ui";
import { useLive, useTasks } from "../lib/hooks";
import { list, softDelete } from "../lib/db";
import { addDays, addMonths, daysInMonth, endOfMonth, fmtDate, make, parts, startOfMonth, startOfWeek, today, weekdayLabel } from "../lib/dates";
import { buildIcs } from "../lib/ics";
import { download } from "../lib/csv";
import { sortTasks, type Task } from "../lib/tasks";
import type { Appointment } from "../lib/types";
import { AppointmentDialog } from "./dialogs";
import { TaskRowIcon } from "./taskActions";

export default function Calendar() {
  const t = today();
  const [month, setMonth] = useState(startOfMonth(t));
  const [sel, setSel] = useState(t);
  const [view, setView] = useState<"month" | "agenda">("month");
  const [dlg, setDlg] = useState<{ date?: string; existing?: Appointment } | null>(null);
  const appts = useLive(async () => (await list("appointments")).filter((a) => !a.cancelled)).data;
  const customers = useLive(() => list("customers")).data ?? [];
  const { tasks } = useTasks(62);
  const open = useMemo(() => tasks.filter((x) => !x.done && x.source !== "appointment"), [tasks]);

  if (!appts) return <Loading />;
  const byDay = (d: string) => ({ a: appts.filter((x) => x.date === d).sort((p, q) => (p.time ?? "").localeCompare(q.time ?? "")), t: open.filter((x) => x.effectiveDue === d) });
  const [y, m] = parts(month);
  const first = startOfWeek(month);
  const cells = Array.from({ length: Math.ceil((daysInMonth(y, m) + ((new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7)) / 7) * 7 }, (_, i) => addDays(first, i));
  const name = (id?: string) => customers.find((c) => c.id === id)?.name;

  const exportIcs = () => {
    download(`crm_${t}.ics`, buildIcs(appts.filter((a) => a.date >= addDays(t, -30)), sortTasks(open)), "text/calendar;charset=utf-8");
    toast("已下載 .ics（一次性匯出，不會自動同步）");
  };

  const Day = ({ d }: { d: string }) => {
    const { a, t: ts } = byDay(d);
    return (
      <div className="list">
        {a.length === 0 && ts.length === 0 && <p className="muted small">沒有行程</p>}
        {a.map((x) => (
          <div key={x.id} className="item" style={{ cursor: "default" }}>
            <b style={{ width: 48, flex: "none" }}>{x.time || "全天"}</b>
            <button className="row-main" style={{ border: 0, background: "none", textAlign: "left", cursor: "pointer", padding: 0 }} onClick={() => setDlg({ existing: x })}>
              <b>{x.title}</b>
              <div className="meta">{[name(x.customerId || undefined), x.location].filter(Boolean).join("・")}</div>
            </button>
            <button
              className="btn btn-sm btn-ghost"
              onClick={async () => {
                if (await ask({ title: "刪除預約", message: `刪除「${x.title}」？`, danger: true, confirmText: "刪除" })) await softDelete("appointments", x.id);
              }}
            >
              刪除
            </button>
          </div>
        ))}
        {ts.map((x: Task) => (
          <a key={x.key} className="item" href={x.href}>
            <TaskRowIcon task={x} />
            <div className="row-main">
              <b>{x.title}</b>
              <div className="meta">{x.detail}</div>
            </div>
          </a>
        ))}
      </div>
    );
  };

  return (
    <>
      <PageHeader
        title="行事曆"
        actions={
          <>
            <button className="btn btn-sm" onClick={exportIcs}>
              <Download size={16} /> .ics
            </button>
            <button className="btn btn-sm btn-primary" onClick={() => setDlg({ date: sel })}>
              <Plus size={16} /> 預約
            </button>
          </>
        }
      />
      <Tabs
        tabs={[
          { id: "month", label: "月曆" },
          { id: "agenda", label: "議程（未來 14 天）" },
        ]}
        value={view}
        onChange={setView}
      />
      {view === "month" ? (
        <>
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
            <button className="icon-btn" onClick={() => setMonth(addMonths(month, -1))} aria-label="上個月">
              <ChevronLeft />
            </button>
            <b>
              {y} 年 {m} 月
            </b>
            <button className="icon-btn" onClick={() => setMonth(addMonths(month, 1))} aria-label="下個月">
              <ChevronRight />
            </button>
          </div>
          <div className="cal">
            {["一", "二", "三", "四", "五", "六", "日"].map((d) => (
              <div key={d} className="dow">
                {d}
              </div>
            ))}
            {cells.map((d) => {
              const { a, t: ts } = byDay(d);
              const out = d < month || d > endOfMonth(month);
              return (
                <button key={d} className={`${out ? "out" : ""} ${d === t ? "today" : ""} ${d === sel ? "sel" : ""}`} onClick={() => setSel(d)} aria-label={`${fmtDate(d)}，${a.length} 個預約、${ts.length} 個任務`}>
                  {parts(d)[2]}
                  <span className="dots">
                    {a.slice(0, 3).map((x) => (
                      <i key={x.id} className="dot d-info" />
                    ))}
                    {ts.slice(0, 3).map((x) => (
                      <i key={x.key} className={`dot ${x.bucket <= 2 ? "d-danger" : ""}`} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="section-title">
            <h2>
              {fmtDate(sel)}（{weekdayLabel(sel)}）
            </h2>
            <button className="btn btn-sm" onClick={() => setDlg({ date: sel })}>
              <Plus size={14} /> 這天新增預約
            </button>
          </div>
          <Day d={sel} />
          <p className="small muted">藍點＝預約；綠點＝任務；紅點＝逾期或緊急。</p>
        </>
      ) : (
        <>
          {Array.from({ length: 14 }, (_, i) => addDays(t, i)).map((d) => {
            const { a, t: ts } = byDay(d);
            if (!a.length && !ts.length && d !== t) return null;
            return (
              <div key={d} style={{ marginBottom: 14 }}>
                <h3 style={{ margin: "6px 0" }}>
                  {fmtDate(d)}（{weekdayLabel(d)}）{d === t && <span className="badge badge-info">今天</span>}
                </h3>
                <Day d={d} />
              </div>
            );
          })}
          {open.filter((x) => x.effectiveDue < make(...(parts(t) as [number, number, number]))).length > 0 && (
            <div className="notice notice-warn">另有逾期任務，請到「任務 → 逾期」處理。</div>
          )}
          {appts.length === 0 && open.length === 0 && <Empty title="未來兩週沒有行程" />}
        </>
      )}
      {dlg && <AppointmentDialog date={dlg.date} existing={dlg.existing} onClose={() => setDlg(null)} />}
    </>
  );
}

import { useState } from "react";
import { ArrowDown, ArrowUp, CalendarClock, Check, Download, Plus, RotateCcw } from "lucide-react";
import { Empty, Loading, Modal, PageHeader, Tabs, Field, toast } from "../components/ui";
import { useRoute, useTasks } from "../lib/hooks";
import { addDays, fmtDate, today, weekdayLabel } from "../lib/dates";
import { filterTasks, sortTasks, type Task, type TaskView } from "../lib/tasks";
import { buildIcs } from "../lib/ics";
import { download } from "../lib/csv";
import { list } from "../lib/db";
import { completeTask, reorderTask, rescheduleTask, resetOrder, TaskRowIcon, undoTask } from "./taskActions";
import { TaskDialog } from "./dialogs";

export default function Tasks() {
  const { tasks, loading } = useTasks(31);
  const { query } = useRoute();
  const [view, setView] = useState<TaskView>(() => (["today", "week", "month", "overdue", "done"].includes(query.get("f") ?? "") ? (query.get("f") as TaskView) : "today"));
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<Task | null>(null);
  if (loading) return <Loading />;
  const t = today();
  const counts = Object.fromEntries((["today", "week", "month", "overdue", "done"] as TaskView[]).map((v) => [v, filterTasks(tasks, v, t).length]));
  const rows = view === "done" ? filterTasks(tasks, "done", t) : sortTasks(filterTasks(tasks, view, t));
  const manual = rows.some((r) => r.manualRank != null);

  const exportIcs = async () => {
    const appts = (await list("appointments")).filter((a) => a.date >= t);
    download(`crm_${t}.ics`, buildIcs(appts, sortTasks(filterTasks(tasks, "month", t))), "text/calendar;charset=utf-8");
    toast("已下載 .ics，可匯入 Google 日曆或手機行事曆（一次性匯出，不會自動同步）");
  };

  return (
    <>
      <PageHeader
        title="任務中心"
        sub="定聯、銷售追蹤、服務、生日、節慶、預約與自訂待辦"
        actions={
          <>
            <button className="btn btn-sm" onClick={exportIcs}>
              <Download size={16} /> 匯出行事曆
            </button>
            <button className="btn btn-sm btn-primary" onClick={() => setAdding(true)}>
              <Plus size={16} /> 待辦
            </button>
          </>
        }
      />
      <Tabs
        tabs={[
          { id: "today", label: "今日", count: counts.today },
          { id: "week", label: "本週", count: counts.week },
          { id: "month", label: "本月", count: counts.month },
          { id: "overdue", label: "逾期", count: counts.overdue },
          { id: "done", label: "已完成" },
        ]}
        value={view}
        onChange={setView}
      />
      {view !== "done" && (
        <div className="toolbar small muted">
          自動排序：P1 服務 → 逾期 → A 級定聯 → 今日預約 → 即將成交 → 其他
          {manual && (
            <button className="btn btn-sm" onClick={() => resetOrder(rows)}>
              恢復自動排序
            </button>
          )}
        </div>
      )}
      {rows.length === 0 ? (
        <div className="card">
          <Empty title={view === "done" ? "還沒有完成的任務" : "這個範圍沒有待辦"} />
        </div>
      ) : (
        <div className="list">
          {rows.map((task, i) => (
            <div key={task.key} className="item" style={{ cursor: "default", alignItems: "flex-start" }}>
              <TaskRowIcon task={task} />
              <a className="row-main" href={task.href}>
                <b>{task.title}</b>
                <div className="meta">
                  {task.done ? `完成於 ${fmtDate(task.doneAt?.slice(0, 10))}` : `${fmtDate(task.effectiveDue)}（${weekdayLabel(task.effectiveDue)}）`}
                  {task.effectiveDue !== task.due && !task.done && `・原 ${fmtDate(task.due)}`}
                  {task.detail && `・${task.detail}`}
                </div>
                {!task.done && <span className={`badge ${task.bucket <= 2 ? "badge-danger" : task.bucket <= 5 ? "badge-warn" : ""}`}>{task.bucketLabel}</span>}
              </a>
              {task.done ? (
                <button className="btn btn-sm" onClick={() => undoTask(task)}>
                  <RotateCcw size={14} /> 還原
                </button>
              ) : (
                <div className="inline" style={{ gap: 2, flexWrap: "nowrap" }}>
                  <button className="icon-btn" disabled={i === 0} onClick={() => reorderTask(rows, i, -1)} aria-label={`上移 ${task.title}`}>
                    <ArrowUp size={16} />
                  </button>
                  <button className="icon-btn" disabled={i === rows.length - 1} onClick={() => reorderTask(rows, i, 1)} aria-label={`下移 ${task.title}`}>
                    <ArrowDown size={16} />
                  </button>
                  <button className="icon-btn" onClick={() => setMoving(task)} aria-label={`延後 ${task.title}`}>
                    <CalendarClock size={16} />
                  </button>
                  <button className="icon-btn" onClick={() => completeTask(task)} aria-label={`完成 ${task.title}`} title={task.source === "contact" ? "記錄聯繫後完成" : "完成"}>
                    <Check size={18} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="small muted" style={{ marginTop: 16 }}>
        提醒只會在打開 App 時顯示（首頁清單與「任務」徽章）。瀏覽器關閉時不會跳出通知；需要手機提醒請用「匯出行事曆」匯入手機行事曆。
      </p>
      {adding && <TaskDialog onClose={() => setAdding(false)} />}
      {moving && <RescheduleDialog task={moving} onClose={() => setMoving(null)} />}
    </>
  );
}

function RescheduleDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const [d, setD] = useState(addDays(task.effectiveDue < today() ? today() : task.effectiveDue, 1));
  const editable = task.source === "custom" || task.source === "appointment";
  const quick = [1, 3, 7].map((n) => addDays(today(), n));
  return (
    <Modal
      title={editable ? "改期" : "延後"}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-primary"
            onClick={async () => {
              await rescheduleTask(task, d);
              onClose();
            }}
          >
            確定
          </button>
        </>
      }
    >
      <div className="form">
        <b>{task.title}</b>
        <div className="inline">
          {quick.map((q, i) => (
            <button key={q} className={`btn btn-sm ${d === q ? "btn-primary" : ""}`} onClick={() => setD(q)}>
              {["明天", "3 天後", "下週"][i]}
            </button>
          ))}
        </div>
        <Field label="日期" hint={editable ? undefined : "定聯、追蹤等任務只能延後；原本的應聯繫日不會改變"}>
          <input type="date" value={d} min={editable ? undefined : task.due} onChange={(e) => setD(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

import { completeCustomTask } from "../voice/executor";
import { Cake, CalendarClock, Gift, Handshake, LifeBuoy, ListTodo, PhoneCall } from "lucide-react";
import { errToast, toast } from "../components/ui";
import { get } from "../lib/db";
import { go } from "../lib/hooks";
import { nowIso } from "../lib/dates";
import { saveCustomTask, setTaskState } from "../lib/store";
import type { Task } from "../lib/tasks";

const ICON = { contact: PhoneCall, opportunity: Handshake, service: LifeBuoy, birthday: Cake, holiday: Gift, custom: ListTodo, appointment: CalendarClock };

export function TaskRowIcon({ task }: { task: Task }) {
  const I = ICON[task.source] ?? ListTodo;
  return <I size={18} className="muted" aria-hidden style={{ flex: "none" }} />;
}

/** 把手動排序寫入每個任務（只影響目前清單的相對順序） */
export async function reorderTask(list: Task[], index: number, dir: -1 | 1) {
  const j = index + dir;
  if (j < 0 || j >= list.length) return;
  const order = [...list];
  [order[index], order[j]] = [order[j], order[index]];
  try {
    for (let i = 0; i < order.length; i++) if (order[i].manualRank !== i) await setTaskState(order[i].key, { manualRank: i });
  } catch (e) {
    errToast(e);
  }
}

export async function resetOrder(list: Task[]) {
  for (const t of list) if (t.manualRank != null) await setTaskState(t.key, { manualRank: null });
  toast("已恢復自動排序");
}

/** 完成任務：定聯任務要記錄聯繫才算完成（會帶到聯繫紀錄表單） */
export async function completeTask(t: Task) {
  try {
    if (t.source === "contact") {
      go(`#/customers/${t.customerId}?log=1`);
      return;
    }
    if (t.source === "custom" && t.refId) {
      // 每月固定日的待辦完成後會自動產生下個月的一筆
      await completeCustomTask(t.refId);
    } else {
      await setTaskState(t.key, { done: true, doneAt: nowIso(), title: t.title, source: t.source, customerId: t.customerId ?? "" });
    }
    toast(`已完成：${t.title}`);
  } catch (e) {
    errToast(e);
  }
}

export async function undoTask(t: Task) {
  try {
    if (t.source === "custom" && t.refId) {
      const ct = await get("tasks", t.refId);
      if (ct) await saveCustomTask({ ...ct, done: false, doneAt: "" });
    } else await setTaskState(t.key, { done: false, doneAt: "" });
    toast("已移回待辦");
  } catch (e) {
    errToast(e);
  }
}

/** 延後或改期 */
export async function rescheduleTask(t: Task, date: string) {
  try {
    if (!date) throw new Error("請選擇日期");
    if (t.source === "custom" && t.refId) {
      const ct = await get("tasks", t.refId);
      if (ct) await saveCustomTask({ ...ct, dueDate: date });
    } else if (t.source === "appointment" && t.refId) {
      const a = await get("appointments", t.refId);
      if (a) {
        const { saveAppointment } = await import("../lib/store");
        await saveAppointment({ ...a, date });
      }
    } else {
      if (date < t.due) throw new Error("推導任務只能延後，不能提前（要提前請直接處理）");
      await setTaskState(t.key, { postponedTo: date });
    }
    toast(`已改到 ${date}`);
  } catch (e) {
    errToast(e);
  }
}

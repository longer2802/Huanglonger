// 任務中心：定聯、銷售追蹤、服務案件、生日、節慶、預約由資料「即時推導」，
// 每個任務有唯一 key（來源＋資料 id＋應辦日期），所以不會重複產生。
// 完成／延後／手動排序存在 taskStates（以 key 對應），自訂待辦存在 tasks。
import { contactStatus, marketingContactAllowed, overdueDays } from "./contact";
import { addDays, diffDays, isoToDate, make, nextBirthday, parts, today } from "./dates";
import type { Appointment, Customer, CustomTask, DateStr, ID, SalesOpportunity, ServiceCase, Settings, TaskSource, TaskState } from "./types";
import { GRADE_LABEL } from "./types";

export interface Task {
  key: string;
  source: TaskSource;
  title: string;
  detail?: string;
  customerId?: ID;
  refId?: ID;
  /** 原本應辦日 */
  due: DateStr;
  /** 延後後的日期（沒延後則等於 due） */
  effectiveDue: DateStr;
  /** 1 最優先 … 6 其他 */
  bucket: number;
  bucketLabel: string;
  manualRank: number | null;
  done: boolean;
  doneAt?: string;
  /** 點擊後前往的頁面 */
  href: string;
}

export interface TaskData {
  customers: Customer[];
  opportunities: SalesOpportunity[];
  cases: ServiceCase[];
  appointments: Appointment[];
  customTasks: CustomTask[];
  states: TaskState[];
  settings: Pick<Settings, "remindDays" | "salesStages">;
}

export const BUCKET_LABEL: Record<number, string> = {
  1: "P1 緊急服務",
  2: "已逾期",
  3: "A 級客戶定聯",
  4: "今日預約",
  5: "即將成交",
  6: "其他",
};

/** 節慶（國曆固定日或規則日；農曆節日因需曆法換算，請用自訂待辦） */
export function holidaysOf(year: number): { name: string; date: DateStr }[] {
  const nthWeekday = (m: number, weekday: number, n: number) => {
    const first = new Date(Date.UTC(year, m - 1, 1)).getUTCDay();
    const day = 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
    return make(year, m, day);
  };
  return [
    { name: "元旦", date: make(year, 1, 1) },
    { name: "情人節", date: make(year, 2, 14) },
    { name: "母親節", date: nthWeekday(5, 0, 2) },
    { name: "父親節", date: make(year, 8, 8) },
    { name: "教師節", date: make(year, 9, 28) },
    { name: "聖誕節", date: make(year, 12, 25) },
  ];
}

const nearClose = (o: SalesOpportunity, on: DateStr) =>
  o.status === "進行中" && (o.stage >= 6 || (!!o.expectedCloseDate && diffDays(on, o.expectedCloseDate) >= 0 && diffDays(on, o.expectedCloseDate) <= 14));

/** horizonDays：往後推導幾天內的任務（週／月檢視用） */
export function deriveTasks(d: TaskData, on: DateStr = today(), horizonDays = 31): Task[] {
  const out: Task[] = [];
  const stateBy = new Map(d.states.filter((s) => !s.deletedAt).map((s) => [s.key, s]));
  const cust = new Map(d.customers.map((c) => [c.id, c]));
  const horizon = addDays(on, Math.max(d.settings.remindDays, horizonDays));
  const name = (id?: ID) => (id ? cust.get(id)?.name ?? "（已刪除客戶）" : "");

  const push = (t: Omit<Task, "effectiveDue" | "manualRank" | "done" | "bucket" | "bucketLabel"> & { bucket?: number }) => {
    const st = stateBy.get(t.key);
    const effectiveDue = st?.postponedTo && st.postponedTo > t.due ? st.postponedTo : t.due;
    let bucket = t.bucket ?? 6;
    if (bucket > 2 && effectiveDue < on) bucket = 2;
    out.push({ ...t, effectiveDue, bucket, bucketLabel: BUCKET_LABEL[bucket], manualRank: st?.manualRank ?? null, done: !!st?.done, doneAt: st?.doneAt || undefined });
  };

  // 1. 定聯（只對同意行銷、未拒絕、未暫停的客戶）
  for (const c of d.customers) {
    if (c.deletedAt || !marketingContactAllowed(c)) continue;
    const st = contactStatus(c, d.settings.remindDays, on);
    if (c.nextContactDate > horizon) continue;
    const od = overdueDays(c, on);
    push({
      key: `contact:${c.id}:${c.nextContactDate}`,
      source: "contact",
      title: `定聯 ${c.name}`,
      detail: `${GRADE_LABEL[c.grade]}・${st}${od ? ` ${od} 天` : ""}`,
      customerId: c.id,
      refId: c.id,
      due: c.nextContactDate,
      href: `#/customers/${c.id}`,
      bucket: c.grade === "A" ? 3 : 6,
    });
  }

  // 2. 銷售追蹤
  for (const o of d.opportunities) {
    if (o.deletedAt || o.status !== "進行中") continue;
    const c = cust.get(o.customerId);
    if (!c || c.deletedAt) continue;
    const due = o.nextFollowUpDate || "";
    const near = nearClose(o, on);
    if (!due && !near) continue;
    const effDue = due || on;
    if (effDue > horizon && !near) continue;
    push({
      key: `opp:${o.id}:${effDue}`,
      source: "opportunity",
      title: `追蹤 ${o.name}`,
      detail: `${name(o.customerId)}・${d.settings.salesStages[o.stage - 1] ?? `階段 ${o.stage}`}`,
      customerId: o.customerId,
      refId: o.id,
      due: effDue,
      href: `#/opportunities/${o.id}`,
      bucket: near ? 5 : 6,
    });
  }

  // 3. 服務案件（售後服務與行銷分開：拒絕行銷的客戶仍會有服務任務）
  for (const s of d.cases) {
    if (s.deletedAt || s.status === "已完成" || s.status === "已取消") continue;
    const due = s.followUpDate || s.dueDate || s.openedAt;
    if (s.priority !== "P1" && due > horizon) continue;
    push({
      key: `svc:${s.id}:${due}`,
      source: "service",
      title: `服務 ${s.title}`,
      detail: `${name(s.customerId)}・${s.priority}・${s.status}${s.dueTime && due === s.dueDate ? `・${s.dueTime}` : ""}`,
      customerId: s.customerId,
      refId: s.id,
      due,
      href: `#/service/${s.id}`,
      bucket: s.priority === "P1" ? 1 : 6,
    });
  }

  // 4. 生日（拒絕聯繫者不提醒）
  for (const c of d.customers) {
    if (c.deletedAt || c.doNotContact || !c.birthday) continue;
    const nb = nextBirthday(c.birthday, on);
    if (nb > horizon) continue;
    push({ key: `bday:${c.id}:${nb}`, source: "birthday", title: `${c.name} 生日`, detail: `${parts(nb)[1]}/${parts(nb)[2]}`, customerId: c.id, refId: c.id, due: nb, href: `#/customers/${c.id}` });
  }

  // 5. 節慶
  for (const y of [parts(on)[0], parts(on)[0] + 1]) {
    for (const h of holidaysOf(y)) {
      if (h.date < on || h.date > horizon) continue;
      push({ key: `holiday:${h.name}:${h.date}`, source: "holiday", title: `節慶關懷：${h.name}`, detail: "可傳送祝福給同意行銷的客戶", due: h.date, href: "#/tasks" });
    }
  }

  // 6. 預約
  for (const a of d.appointments) {
    if (a.deletedAt || a.cancelled) continue;
    if (a.date > horizon && a.date !== on) continue;
    push({
      key: `appt:${a.id}`,
      source: "appointment",
      title: `${a.time ? a.time + " " : ""}${a.title}`,
      detail: [name(a.customerId || undefined), a.location].filter(Boolean).join("・"),
      customerId: a.customerId || undefined,
      refId: a.id,
      due: a.date,
      href: "#/calendar",
      bucket: a.date === on ? 4 : 6,
    });
  }

  // 7. 自訂待辦
  for (const t of d.customTasks) {
    if (t.deletedAt) continue;
    out.push({
      key: `custom:${t.id}`,
      source: "custom",
      title: t.title,
      detail: [t.unscheduled ? (t.windowStart ? `待安排（${t.windowStart.slice(5).replace("-", "/")}～${t.dueDate.slice(5).replace("-", "/")}）` : "待安排（未指定日期）") : t.category, !t.unscheduled && t.dueTime ? t.dueTime : "", name(t.customerId || undefined)].filter(Boolean).join("・"),
      customerId: t.customerId || undefined,
      refId: t.id,
      due: t.dueDate,
      effectiveDue: t.dueDate,
      bucket: t.dueDate < on ? 2 : 6,
      bucketLabel: BUCKET_LABEL[t.dueDate < on ? 2 : 6],
      manualRank: stateBy.get(`custom:${t.id}`)?.manualRank ?? null,
      done: t.done,
      doneAt: t.doneAt || undefined,
      href: t.customerId ? `#/customers/${t.customerId}` : "#/tasks",
    });
  }

  // 8. 已完成但來源已改變的推導任務（例如定聯完成後日期已更新）
  const seen = new Set(out.map((t) => t.key));
  for (const s of d.states) {
    if (s.deletedAt || !s.done || seen.has(s.key) || s.key.startsWith("custom:")) continue;
    out.push({
      key: s.key,
      source: s.source ?? "custom",
      title: s.title ?? "已完成任務",
      customerId: s.customerId || undefined,
      due: isoToDate(s.doneAt || s.updatedAt),
      effectiveDue: isoToDate(s.doneAt || s.updatedAt),
      bucket: 6,
      bucketLabel: BUCKET_LABEL[6],
      manualRank: null,
      done: true,
      doneAt: s.doneAt || s.updatedAt,
      href: s.customerId ? `#/customers/${s.customerId}` : "#/tasks",
    });
  }
  return out;
}

/** 優先順序：手動排序 → P1 服務 → 逾期 → A 級定聯 → 今日預約 → 即將成交 → 其他；同級再依日期 */
export function sortTasks(ts: Task[]): Task[] {
  return [...ts].sort((a, b) => {
    const ar = a.manualRank ?? Infinity;
    const br = b.manualRank ?? Infinity;
    if (ar !== br) return ar - br;
    if (a.bucket !== b.bucket) return a.bucket - b.bucket;
    if (a.effectiveDue !== b.effectiveDue) return a.effectiveDue < b.effectiveDue ? -1 : 1;
    return a.title.localeCompare(b.title, "zh-Hant");
  });
}

export type TaskView = "today" | "week" | "month" | "overdue" | "done" | "all";

export function filterTasks(ts: Task[], view: TaskView, on: DateStr = today()): Task[] {
  const open = ts.filter((t) => !t.done);
  switch (view) {
    case "today":
      return open.filter((t) => t.effectiveDue <= on);
    case "week":
      return open.filter((t) => t.effectiveDue <= addDays(on, 6));
    case "month":
      return open.filter((t) => t.effectiveDue <= addDays(on, 30));
    case "overdue":
      return open.filter((t) => t.effectiveDue < on);
    case "done":
      return ts.filter((t) => t.done).sort((a, b) => ((a.doneAt ?? "") < (b.doneAt ?? "") ? 1 : -1));
    default:
      return open;
  }
}

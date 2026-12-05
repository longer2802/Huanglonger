// SmartScheduler：每日智慧工作清單。
// 任務本身仍由 lib/tasks.ts 依資料推導（key 唯一 → 不會重複建立）；這裡負責「分組、排序、容量提醒、建議時段」。
// 原則：定聯截止日與預約行程分開；已確認的預約不移動；排不完就明講，不偷偷延後截止日。
import { addDays, diffDays, parts } from "../lib/dates";
import { contactStatus, marketingContactAllowed } from "../lib/contact";
import { deriveTasks, sortTasks, type Task, type TaskData } from "../lib/tasks";
import type { Appointment, Customer, DateStr, ServiceCase, Settings } from "../lib/types";

export interface WorkSettings {
  workDays: number[]; // 1=週一 … 7=週日
  workStart: string;
  workEnd: string;
  dailyCapacity: number;
  daysOff: DateStr[];
}

export const DEFAULT_WORK: WorkSettings = { workDays: [1, 2, 3, 4, 5], workStart: "09:00", workEnd: "18:00", dailyCapacity: 8, daysOff: [] };

export function workOf(s: Partial<Settings>): WorkSettings {
  return {
    workDays: s.workDays?.length ? s.workDays : DEFAULT_WORK.workDays,
    workStart: s.workStart || DEFAULT_WORK.workStart,
    workEnd: s.workEnd || DEFAULT_WORK.workEnd,
    dailyCapacity: s.dailyCapacity && s.dailyCapacity > 0 ? s.dailyCapacity : DEFAULT_WORK.dailyCapacity,
    daysOff: s.daysOff ?? [],
  };
}

function weekday(d: DateStr) {
  const [y, m, dd] = parts(d);
  const w = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
  return w === 0 ? 7 : w;
}

export function isWorkDay(d: DateStr, w: WorkSettings) {
  return w.workDays.includes(weekday(d)) && !w.daysOff.includes(d);
}

export interface PlanItem {
  task: Task;
  note?: string;
}

export interface DailyPlan {
  mustToday: PlanItem[];
  suggestToday: PlanItem[];
  overdue: PlanItem[];
  dueSoon: PlanItem[];
  appointments: PlanItem[];
  waiting: { text: string; href: string }[];
  /** 排不完的提醒 */
  capacityWarnings: string[];
  /** A 級等客戶：預約在定聯截止日之後 */
  deadlineWarnings: { text: string; href: string }[];
  isWorkDay: boolean;
}

/**
 * 今日必須完成：P1 服務、今天到期的定聯、今天的行程、今天到期的待辦
 * 今日建議完成：未來 3 天內到期、可彈性安排的（容量內）
 * 逾期尚未完成、即將到期（remindDays 內）、已確認行程、等待客戶回覆
 */
export function dailyPlan(d: TaskData & { appointments: Appointment[]; cases: ServiceCase[]; customers: Customer[] }, s: Partial<Settings>, on: DateStr): DailyPlan {
  const w = workOf(s);
  const all = sortTasks(deriveTasks({ ...d, appointments: d.appointments.filter((a) => !a.cancelled) }, on, 14).filter((t) => !t.done));
  const overdue = all.filter((t) => t.effectiveDue < on && t.source !== "appointment");
  const appts = all.filter((t) => t.source === "appointment" && t.effectiveDue === on);
  const must = all.filter((t) => t.effectiveDue === on && t.source !== "appointment" && !isUnscheduled(t, d));
  const p1 = all.filter((t) => t.bucket === 1 && t.effectiveDue > on);
  const remind = s.remindDays ?? 3;
  const soon = all.filter((t) => t.effectiveDue > on && t.effectiveDue <= addDays(on, remind) && t.source !== "appointment" && t.bucket !== 1);
  const flexible = all.filter((t) => isUnscheduled(t, d) && t.effectiveDue >= on);
  const mustToday = [...p1, ...must].map((task) => ({ task }));
  const room = Math.max(0, w.dailyCapacity - mustToday.length - appts.length - Math.min(overdue.length, w.dailyCapacity));
  const suggestPool = [...flexible, ...soon.filter((t) => !flexible.includes(t))];
  const suggestToday = suggestPool.slice(0, room).map((task) => ({ task, note: isUnscheduled(task, d) ? "待安排，可以今天處理" : `${diffDays(on, task.effectiveDue)} 天後到期` }));
  const capacityWarnings: string[] = [];
  const todayLoad = mustToday.length + appts.length + overdue.length;
  if (todayLoad > w.dailyCapacity) capacityWarnings.push(`今天必須處理 ${todayLoad} 項，超過你設定的每日 ${w.dailyCapacity} 項，截止日不會自動延後，請調整或請人協助`);
  // 未來 7 天：每一天到期的項目超過容量
  for (let i = 1; i <= 7; i++) {
    const day = addDays(on, i);
    const n = all.filter((t) => t.effectiveDue === day).length;
    if (n > w.dailyCapacity) capacityWarnings.push(`${day.slice(5).replace("-", "/")} 有 ${n} 項到期，超過每日 ${w.dailyCapacity} 項`);
    if (n > 0 && !isWorkDay(day, w)) capacityWarnings.push(`${day.slice(5).replace("-", "/")} 是休息日，但有 ${n} 項到期，可提前處理`);
  }
  const waiting: DailyPlan["waiting"] = [];
  for (const c of d.cases) if (!c.deletedAt && (c.status === "等待客戶" || c.status === "等待第三方")) waiting.push({ text: `${c.title}（${c.status}）`, href: `#/service/${c.id}` });
  const deadlineWarnings: DailyPlan["deadlineWarnings"] = [];
  for (const c of d.customers) {
    if (c.deletedAt || !marketingContactAllowed(c)) continue;
    const st = contactStatus(c, remind, on);
    if (st === "尚未到期") continue;
    const next = d.appointments.filter((a) => !a.deletedAt && !a.cancelled && a.customerId === c.id && a.date >= on).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
    if (next && next.date > c.nextContactDate) deadlineWarnings.push({ text: `${c.name}：定聯截止 ${c.nextContactDate.slice(5).replace("-", "/")}，但預約在 ${next.date.slice(5).replace("-", "/")}，截止前請先聯繫一次`, href: `#/customers/${c.id}` });
  }
  return {
    mustToday,
    suggestToday,
    overdue: overdue.map((task) => ({ task, note: `逾期 ${diffDays(task.effectiveDue, on)} 天` })),
    dueSoon: soon.map((task) => ({ task })),
    appointments: appts.map((task) => ({ task })),
    waiting,
    capacityWarnings,
    deadlineWarnings,
    isWorkDay: isWorkDay(on, w),
  };
}

function isUnscheduled(t: Task, d: TaskData) {
  if (t.source !== "custom") return false;
  return !!d.customTasks.find((x) => x.id === t.refId)?.unscheduled;
}

/** 建議空檔：工作時段內、避開已確認行程的第一個整點（不會移動已確認的預約） */
export function suggestSlot(date: DateStr, appts: Appointment[], s: Partial<Settings>, durationMin = 60): string | null {
  const w = workOf(s);
  if (!isWorkDay(date, w)) return null;
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const busy = appts.filter((a) => !a.deletedAt && !a.cancelled && a.date === date && a.time).map((a) => [toMin(a.time!), toMin(a.time!) + (a.durationMin ?? 60)]);
  for (let m = toMin(w.workStart); m + durationMin <= toMin(w.workEnd); m += 30) {
    if (busy.every(([b, e]) => m + durationMin <= b || m >= e)) return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }
  return null;
}

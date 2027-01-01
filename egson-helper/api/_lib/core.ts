import { db, AppError } from "./db.js";
import { imageUrl, sniffImage } from "./img.js";
import { summarizeDay, dayAnomalies, DEFAULT_BIZ, OT_THRESHOLD_MIN, OT_UNIT_MIN, type Punch, type BizHours, type TeamWindow } from "./hours.js";
import { loadSchedule, daySchedule, segText, scheduleConfigured, scheduleEmployees, putEvents, deleteEvents, leaveEventId, parseAvailability, isWeekendDate, type SchedShift, type SchedEmployee } from "./schedule.js";
import { push, liffUrl, type LineUser } from "./line.js";
import { SOP, LEVELS, stationByKey, type Level } from "./sop-data.js";
import { localDate, localHM, atLocal, addDays, daysBetween, isDate, isHM, isMonth, monthRange, distanceM } from "./time.js";

export type Role = "owner" | "manager" | "staff";
export type Employee = {
  id: string; line_user_id: string; line_name: string; name: string; phone: string;
  role: Role; status: "pending" | "active" | "inactive"; store_id: string | null; shift_id: string | null;
  schedule_emp_id: string | null;
};
export type Ctx = { user: LineUser; emp: Employee | null; now: Date; origin: string };

const ROLE_LABEL: Record<Role, string> = { owner: "老闆", manager: "店長", staff: "員工" };
const isMgr = (e: Employee | null) => !!e && e.status === "active" && (e.role === "manager" || e.role === "owner");

// ---------- 輸入檢查 ----------
const str = (v: unknown, name: string, max: number, required = false) => {
  const s = typeof v === "string" ? v.trim() : v == null ? "" : null;
  if (s === null) throw new AppError(`${name}格式不正確`);
  if (required && !s) throw new AppError(`請填寫${name}`);
  if (s.length > max) throw new AppError(`${name}最多 ${max} 個字`);
  return s;
};
const num = (v: unknown, name: string, min: number, max: number) => {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new AppError(`${name}不正確`);
  return n;
};
const uuid = (v: unknown, name = "ID") => {
  if (typeof v !== "string" || !/^[0-9a-f-]{36}$/i.test(v)) throw new AppError(`${name}不正確`);
  return v;
};
const optUuid = (v: unknown, name: string) => (v == null || v === "" ? null : uuid(v, name));

async function setting<T>(key: string, fallback: T): Promise<T> {
  const [r] = await db()`select value from egson_settings where key = ${key}`;
  return (r?.value as T) ?? fallback;
}

// ---------- 營業時間（判斷打卡異常用），存在 egson_settings 的 business_hours ----------
async function getBizHours(): Promise<BizHours> {
  let v = await setting<unknown>("business_hours", null);
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { v = null; } }
  const o = (v ?? {}) as Partial<BizHours>;
  return {
    open: isHM(o.open) ? o.open : null, close: isHM(o.close) ? o.close : null,
    margin_min: Number.isFinite(o.margin_min) ? Number(o.margin_min) : DEFAULT_BIZ.margin_min,
    max_work_min: Number.isFinite(o.max_work_min) ? Number(o.max_work_min) : DEFAULT_BIZ.max_work_min,
  };
}
async function saveBusinessHours(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  const clear = input.open === "" || input.open == null;
  if (!clear && (!isHM(input.open) || !isHM(input.close))) throw new AppError("請填寫開店和打烊時間");
  if (!clear && input.open === input.close) throw new AppError("開店和打烊時間不能一樣");
  const v: BizHours = {
    open: clear ? null : (input.open as string), close: clear ? null : (input.close as string),
    margin_min: Math.round(num(input.margin_min ?? 60, "前後容許時間", 0, 240)),
    max_work_min: Math.round(num(input.max_work_min ?? 720, "單日工時上限", 60, 1440)),
  };
  const sql = db();
  await sql`insert into egson_settings (key, value) values ('business_hours', ${sql.json(v)})
    on conflict (key) do update set value = excluded.value`;
  return v;
}
/** 團隊管理（排班系統的夥伴資料）：讀不到就回 null，改用營業時間判斷 */
async function loadTeam(): Promise<Map<string, SchedEmployee> | null> {
  if (!scheduleConfigured()) return null;
  try { return new Map((await scheduleEmployees()).map((e) => [e.id, e])); } catch { return null; }
}
function teamWindow(team: Map<string, SchedEmployee> | null, schedId: string | null | undefined, date: string): TeamWindow | null {
  const t = team && schedId ? team.get(schedId) : undefined;
  if (!t) return null;
  const we = isWeekendDate(date);
  const w = parseAvailability(we ? t.weekend : t.weekday);
  return w ? { label: we ? "假日" : "平日", window: w } : null;
}
/** 店長後台「團隊管理」：只讀，資料以排班系統為準 */
async function teamView(ctx: Ctx) {
  guard(ctx, "manager");
  const links = await db()`select id, name, schedule_emp_id from egson_employees where status <> 'pending' and schedule_emp_id is not null`;
  if (!scheduleConfigured()) return { configured: false, ok: false, error: "", members: [] };
  try {
    const emps = await scheduleEmployees();
    return {
      configured: true, ok: true, error: "",
      members: emps.map((e) => ({
        id: e.id, name: e.name, position: e.position, weekday: e.weekday ?? "", weekend: e.weekend ?? "", preferences: e.preferences ?? "",
        color: /^#[0-9a-f]{6}$/i.test(e.color ?? "") ? e.color : "", shape: e.shape ?? "", symbol: e.symbol ?? "",
        weekday_ok: parseAvailability(e.weekday) != null, weekend_ok: parseAvailability(e.weekend) != null,
        linked: links.find((l) => l.schedule_emp_id === e.id)?.name ?? null,
      })),
    };
  } catch (e) {
    return { configured: true, ok: false, error: (e as Error).message, members: [] };
  }
}

async function checkedDays(first: string, last: string, empId?: string) {
  const sql = db();
  const rows = await sql`select c.employee_id, c.work_date::text as work_date, c.note, c.created_at, e.name as checked_by_name
    from egson_attendance_checks c left join egson_employees e on e.id = c.checked_by
    where c.work_date between ${first} and ${last} ${empId ? sql`and c.employee_id = ${empId}` : sql``}`;
  return new Map(rows.map((r) => [`${r.employee_id}|${r.work_date}`, { by: r.checked_by_name as string | null, note: r.note as string }]));
}

// ---------- 公休日（固定每週幾＋臨時日期），存在 egson_settings 的 closures ----------
type Closures = { weekly: number[]; dates: { date: string; note: string }[] };
const WEEK = "日一二三四五六";
async function getClosureSet(): Promise<Closures> {
  let v = await setting<Partial<Closures> | string | null>("closures", null);
  if (typeof v === "string") try { v = JSON.parse(v) as Partial<Closures>; } catch { v = null; }
  return {
    weekly: v && Array.isArray(v.weekly) ? v.weekly.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6) : [],
    dates: v && Array.isArray(v.dates) ? v.dates.filter((x) => x && isDate(x.date)) : [],
  };
}
/** 這天公休的話回傳說明文字，否則 null */
function closedOn(c: Closures, d: string): string | null {
  const t = c.dates.find((x) => x.date === d);
  if (t) return t.note ? `臨時公休・${t.note}` : "臨時公休";
  const w = new Date(d + "T00:00:00Z").getUTCDay();
  return c.weekly.includes(w) ? `固定公休（每週${WEEK[w]}）` : null;
}

async function managersToNotify(): Promise<Employee[]> {
  const sql = db();
  const mgrs = await sql<Employee[]>`select * from egson_employees where status = 'active' and role = 'manager'`;
  if (mgrs.length) return mgrs;
  return sql<Employee[]>`select * from egson_employees where status = 'active' and role = 'owner'`;
}

async function notifyMany(list: Employee[], messages: unknown[]) {
  let sent = 0;
  const failed: string[] = [];
  for (const m of list) {
    const r = await push(m.line_user_id, messages);
    if (r.ok) sent++;
    else failed.push(r.status === 429 ? `${m.name}（本月免費訊息已用完）` : m.name);
  }
  return { sent, failed };
}

const fmtDate = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const leaveSpan = (l: { start_date: string; end_date: string; start_time: string | null; end_time: string | null }) =>
  (l.start_date === l.end_date ? fmtDate(l.start_date) : `${fmtDate(l.start_date)}–${fmtDate(l.end_date)}`) +
  (l.start_time ? ` ${l.start_time}–${l.end_time}` : "（全天）");

function leaveFlex(l: LeaveRow, conflicts: string[] | null = null) {
  const row = (k: string, v: string) => ({
    type: "box", layout: "baseline", spacing: "sm",
    contents: [
      { type: "text", text: k, size: "sm", color: "#8A8F98", flex: 2 },
      { type: "text", text: v || "—", size: "sm", color: "#1F2937", flex: 5, wrap: true },
    ],
  });
  return {
    type: "flex",
    altText: `請假申請：${l.employee_name} ${l.type_name} ${leaveSpan(l)}`,
    contents: {
      type: "bubble",
      header: { type: "box", layout: "vertical", backgroundColor: "#0F766E", paddingAll: "16px",
        contents: [{ type: "text", text: "新的請假申請", color: "#FFFFFF", weight: "bold", size: "lg" }] },
      body: { type: "box", layout: "vertical", spacing: "md", contents: [
        row("員工", l.employee_name), row("假別", l.type_name), row("日期", leaveSpan(l)), row("原因", l.reason),
        ...(conflicts === null ? [] : [row("排班", conflicts.length ? `${conflicts.join("\n")}\n⚠️ 需要找人代班` : "這段期間沒有排班")]),
      ] },
      footer: { type: "box", layout: "horizontal", spacing: "sm", contents: [
        { type: "button", style: "primary", color: "#0F766E", height: "sm",
          action: { type: "postback", label: "核准", data: `leave=approve&id=${l.id}`, displayText: `核准 ${l.employee_name} 的假單` } },
        { type: "button", style: "secondary", height: "sm",
          action: { type: "postback", label: "不核准", data: `leave=reject&id=${l.id}`, displayText: `不核准 ${l.employee_name} 的假單` } },
      ] },
    },
  };
}

type LeaveRow = {
  id: string; employee_id: string; employee_name: string; line_user_id: string; type_id: string; type_name: string;
  start_date: string; end_date: string; start_time: string | null; end_time: string | null; reason: string;
  urgent: boolean; status: string; reviewer_name: string | null; reviewed_at: Date | null; review_note: string; created_at: Date;
  schedule_emp_id: string | null; schedule_sync: string;
};
const leaveSelect = () => db()`
  select l.*, e.name as employee_name, e.line_user_id, e.schedule_emp_id, t.name as type_name, r.name as reviewer_name
  from egson_leaves l
  join egson_employees e on e.id = l.employee_id
  join egson_leave_types t on t.id = l.type_id
  left join egson_employees r on r.id = l.reviewer_id`;

/**
 * 把假單同步到排班系統的「事件」：核准 → 每天一筆「姓名 假別」；取消／退回 → 刪掉。
 * 失敗不影響假單本身，只記下原因，店長可以在假單頁按「重新同步」。
 */
const MAX_SYNC_DAYS = 31;
async function syncLeave(id: string): Promise<string> {
  if (!scheduleConfigured()) return "";
  const sql = db();
  const [l] = await sql<LeaveRow[]>`${leaveSelect()} where l.id = ${id}`;
  if (!l) return "";
  const days: string[] = [];
  for (let d = l.start_date; d <= l.end_date && days.length <= MAX_SYNC_DAYS; d = addDays(d, 1)) days.push(d);
  let state: string;
  try {
    if (l.status === "approved") {
      if (days.length > MAX_SYNC_DAYS) throw new Error(`假期超過 ${MAX_SYNC_DAYS} 天，請到排班系統手動標記`);
      const time = l.start_time ? `（${l.start_time.slice(0, 5)}–${l.end_time!.slice(0, 5)}）` : "";
      // 有對應排班表的夥伴，事件用排班系統上的名字（小幫手名字可能是 LINE 暱稱）
      const [link] = await sql`select schedule_emp_id from egson_employees where id = ${l.employee_id}`;
      const team = link?.schedule_emp_id ? await loadTeam() : null;
      const name = (link?.schedule_emp_id && team?.get(link.schedule_emp_id)?.name) || l.employee_name;
      await putEvents(days.map((d, i) => ({
        id: leaveEventId(l.id, d), date: d, title: `${name} ${l.type_name}${time}${days.length > 1 ? `（第 ${i + 1}/${days.length} 天）` : ""}`,
        description: `艾格森小幫手自動同步${l.reason ? `・原因：${l.reason}` : ""}。取消假單會自動刪除，請勿手動修改。`,
      })));
      state = "ok";
    } else {
      if (!l.schedule_sync || l.schedule_sync === "removed") return l.schedule_sync;
      await deleteEvents(days.map((d) => leaveEventId(l.id, d)));
      state = "removed";
    }
  } catch (e) {
    state = `error:${(e as Error).message}`.slice(0, 300);
    console.error("syncLeave", id, (e as Error).message);
  }
  await sql`update egson_leaves set schedule_sync = ${state} where id = ${id}`;
  return state;
}

// ---------- 權限 ----------
type Need = "any" | "active" | "manager" | "owner";
function guard(ctx: Ctx, need: Need): Employee {
  const e = ctx.emp;
  if (need === "any") return e as Employee;
  if (!e) throw new AppError("請先完成員工綁定", 403, "not_registered");
  if (e.status === "pending") throw new AppError("你的帳號正在等待店長開通", 403, "pending");
  if (e.status !== "active") throw new AppError("你的帳號已停用，如有疑問請洽店長", 403, "inactive");
  if (need === "manager" && !isMgr(e)) throw new AppError("只有店長或老闆可以使用這個功能", 403, "forbidden");
  if (need === "owner" && e.role !== "owner") throw new AppError("只有老闆可以使用這個功能", 403, "forbidden");
  return e;
}

// ---------- 當天的班：排班表優先，固定班別備用 ----------
type Plan = {
  source: "schedule" | "fixed" | "none";
  start: string | null; end: string | null; grace: number;
  text: string; unscheduled: boolean; error: string;
};
const overnightEnd = (date: string, start: string, end: string) => atLocal(date, end).getTime() + (end <= start ? 864e5 : 0);

async function planFor(emp: Employee, date: string): Promise<Plan> {
  const sql = db();
  const fixed = emp.shift_id ? (await sql`select name, start_time, end_time, grace_min from egson_shifts where id = ${emp.shift_id}`)[0] : null;
  const grace = fixed?.grace_min ?? 5;
  const fallback = (error = ""): Plan => fixed
    ? { source: "fixed", start: fixed.start_time, end: fixed.end_time, grace, text: `${fixed.name} ${fixed.start_time}–${fixed.end_time}`, unscheduled: false, error }
    : { source: "none", start: null, end: null, grace, text: "", unscheduled: false, error };
  if (!emp.schedule_emp_id || !scheduleConfigured()) return fallback();
  const { first, last } = monthRange(date.slice(0, 7));
  const r = await loadSchedule(first, last);
  if (!r.ok) return fallback(r.error);
  const ds = daySchedule(r.shifts, emp.schedule_emp_id, date);
  if (ds) return { source: "schedule", start: ds.start, end: ds.end, grace, text: segText(ds), unscheduled: false, error: "" };
  // 這個月排班表完全沒資料＝還沒排班，先用固定班別；有資料但沒排到他＝今天沒有班
  if (!r.shifts.length) return fallback();
  return { source: "schedule", start: null, end: null, grace, text: "", unscheduled: true, error: "" };
}

// ---------- 打卡 ----------
async function checkIn(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "active");
  const kind = input.kind === "in" || input.kind === "out" ? input.kind : null;
  if (!kind) throw new AppError("打卡類型不正確");
  const lat = num(input.lat, "定位", -90, 90), lng = num(input.lng, "定位", -180, 180);
  const acc = num(input.accuracy ?? 9999, "定位精準度", 0, 100000);
  const sql = db();
  if (!me.store_id) throw new AppError("你還沒有被指派到店面，請店長在後台設定", 400, "no_store");
  const [store] = await sql`select * from egson_stores where id = ${me.store_id} and active`;
  if (!store) throw new AppError("你所屬的店面已停用，請洽店長");
  if (store.lat == null || store.lng == null) throw new AppError("店面還沒設定位置，請店長在後台「店面」設定", 400, "store_no_location");
  if (acc > 200) throw new AppError(`手機定位不夠準（誤差約 ${Math.round(acc)} 公尺）。請開啟「精確位置」或靠近窗邊後再試一次`, 400, "low_accuracy");
  const dist = distanceM(lat, lng, store.lat, store.lng);
  const allowed = store.radius_m + Math.min(acc, 50);
  if (dist > allowed) throw new AppError(`你目前距離${store.name}約 ${Math.round(dist)} 公尺，需在店面 ${store.radius_m} 公尺內才能打卡`, 400, "too_far");

  const now = ctx.now;
  let workDate = localDate(now);
  let plan: Plan;
  let flag: "ok" | "late" | "early" = "ok";
  if (kind === "in") {
    const [dup] = await sql`select id, at from egson_attendance where employee_id = ${me.id} and work_date = ${workDate} and kind = 'in'`;
    if (dup) throw new AppError(`今天 ${localHM(dup.at)} 已經打過上班卡了`, 400, "dup_in");
    plan = await planFor(me, workDate);
    if (plan.start && now.getTime() > atLocal(workDate, plan.start).getTime() + plan.grace * 60e3) flag = "late";
  } else {
    const [lastIn] = await sql`select * from egson_attendance where employee_id = ${me.id} and kind = 'in'
      and at > ${new Date(now.getTime() - 20 * 3600e3).toISOString()}::timestamptz order by at desc limit 1`;
    if (!lastIn) throw new AppError("找不到今天的上班卡。請先打上班卡；如果忘了打，請店長幫你補登", 400, "no_in");
    const [dupOut] = await sql`select at from egson_attendance where employee_id = ${me.id} and kind = 'out' and at > ${lastIn.at}`;
    if (dupOut) throw new AppError(`已經在 ${localHM(dupOut.at)} 打過下班卡了`, 400, "dup_out");
    workDate = lastIn.work_date;
    plan = await planFor(me, workDate);
    if (plan.start && plan.end && now.getTime() < overnightEnd(workDate, plan.start, plan.end)) flag = "early";
  }
  const [rec] = await sql`insert into egson_attendance ${sql({
    employee_id: me.id, store_id: store.id, kind, at: now.toISOString(), work_date: workDate,
    lat, lng, accuracy_m: acc, distance_m: Math.round(dist), flag, created_by: me.id,
  })} returning *`;
  return { record: rec, time: localHM(now), storeName: store.name, distance: Math.round(dist), flag, plan };
}

async function today(me: Employee, now: Date) {
  const sql = db();
  const d = localDate(now);
  const rows = await sql`select kind, at, flag from egson_attendance where employee_id = ${me.id}
    and (work_date = ${d} or at > ${new Date(now.getTime() - 20 * 3600e3).toISOString()}::timestamptz) order by at`;
  const ins = rows.filter((r) => r.kind === "in");
  const lastIn = ins[ins.length - 1];
  const out = lastIn ? rows.find((r) => r.kind === "out" && r.at > lastIn.at) : undefined;
  return { date: d, in: lastIn ? { time: localHM(lastIn.at), flag: lastIn.flag } : null, out: out ? { time: localHM(out.at), flag: out.flag } : null };
}

async function myAttendance(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "active");
  const month = isMonth(input.month) ? input.month : localDate(ctx.now).slice(0, 7);
  const { first, last } = monthRange(month);
  const sql = db();
  const rows = await sql`select kind, at, work_date, flag, note from egson_attendance
    where employee_id = ${me.id} and work_date between ${first} and ${last} order by at`;
  const leaves = await sql`select l.start_date, l.end_date, l.start_time, l.end_time, t.name as type_name from egson_leaves l
    join egson_leave_types t on t.id = l.type_id
    where l.employee_id = ${me.id} and l.status = 'approved' and l.start_date <= ${last} and l.end_date >= ${first}`;
  // 每天的工時與異常（用固定班別算；排班表只在店長後台核對，不混進來）
  const [sh] = await sql`select sh.start_time, sh.end_time, e.schedule_emp_id from egson_employees e left join egson_shifts sh on sh.id = e.shift_id where e.id = ${me.id}`;
  const team = sh?.schedule_emp_id ? await loadTeam() : null;
  const shift = sh?.start_time ? { start_time: sh.start_time, end_time: sh.end_time } : null;
  const today = localDate(ctx.now);
  const bh = await getBizHours();
  const checks = await checkedDays(first, last, me.id);
  const dates = [...new Set(rows.map((r) => String(r.work_date)))].sort().reverse();
  const days = dates.map((d) => {
    const punches = rows.filter((r) => String(r.work_date) === d) as unknown as Punch[];
    const row = summarizeDay(d, punches, shift, today);
    const c = checks.get(`${me.id}|${d}`);
    return { date: d, in: row.in, out: row.out, out_next_day: row.out_next_day, in_flag: row.in_flag, out_flag: row.out_flag,
      worked_min: row.worked_min, working: row.working, missing: row.missing, anomalies: dayAnomalies(d, row, punches, bh, teamWindow(team, sh?.schedule_emp_id, d)), checked: !!c };
  });
  return { month, records: rows.map((r) => ({ ...r, time: localHM(r.at) })), leaves, days,
    total: { days: days.filter((d) => d.in).length, worked_min: days.reduce((n, d) => n + d.worked_min, 0), anomalies: days.filter((d) => d.anomalies.length && !d.checked).length } };
}

// ---------- 請假 ----------
type LeaveSpan = { schedule_emp_id: string | null; start_date: string; end_date: string; start_time: string | null; end_time: string | null };
/** 請假期間排班表上有排的班（需要找人代班） */
function conflictsIn(shifts: SchedShift[], l: LeaveSpan) {
  if (!l.schedule_emp_id) return [];
  return shifts
    .filter((s) => s.employeeId === l.schedule_emp_id && s.date >= l.start_date && s.date <= l.end_date)
    .filter((s) => !l.start_time || (s.startTime < l.end_time! && l.start_time < (s.endTime <= s.startTime ? "24:00" : s.endTime)))
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
    .map((s) => `${fmtDate(s.date)} ${s.startTime}–${s.endTime}`);
}
/** 排班表沒設定、這位夥伴沒對應、或讀不到時回傳 null */
async function leaveConflicts(l: LeaveSpan): Promise<string[] | null> {
  if (!l.schedule_emp_id || !scheduleConfigured()) return null;
  const r = await loadSchedule(l.start_date, l.end_date);
  return r.ok ? conflictsIn(r.shifts, l) : null;
}
function leaveInput(input: Record<string, unknown>) {
  const type_id = uuid(input.type_id, "假別");
  if (!isDate(input.start_date) || !isDate(input.end_date)) throw new AppError("請選擇請假日期");
  const start_date = input.start_date, end_date = input.end_date;
  if (end_date < start_date) throw new AppError("結束日期不能早於開始日期");
  if (daysBetween(start_date, end_date) > 30) throw new AppError("一次最多請 31 天；更長的假請分開申請或直接和店長討論");
  let start_time: string | null = null, end_time: string | null = null;
  if (input.start_time || input.end_time) {
    if (!isHM(input.start_time) || !isHM(input.end_time)) throw new AppError("請填寫完整的開始和結束時間");
    if (start_date !== end_date) throw new AppError("只請幾個小時的假，開始和結束要是同一天");
    if (input.end_time <= input.start_time) throw new AppError("結束時間要晚於開始時間");
    start_time = input.start_time; end_time = input.end_time;
  }
  return { type_id, start_date, end_date, start_time, end_time, reason: str(input.reason, "原因", 300) };
}

async function insertLeave(empId: string, v: ReturnType<typeof leaveInput>, extra: Record<string, unknown>) {
  const sql = db();
  const [t] = await sql`select id from egson_leave_types where id = ${v.type_id} and active`;
  if (!t) throw new AppError("這個假別目前不能使用");
  const [overlap] = await sql`select start_date, end_date from egson_leaves where employee_id = ${empId}
    and status in ('pending','approved') and start_date <= ${v.end_date} and end_date >= ${v.start_date} limit 1`;
  if (overlap) throw new AppError(`這段日期和已經申請的假（${fmtDate(overlap.start_date)}–${fmtDate(overlap.end_date)}）重疊了`);
  const [row] = await sql`insert into egson_leaves ${sql({ employee_id: empId, ...v, ...extra })} returning id`;
  const [full] = await sql<LeaveRow[]>`${leaveSelect()} where l.id = ${row.id}`;
  return full;
}

async function applyLeave(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "active");
  const v = leaveInput(input);
  const notice = Number(await setting("leave_notice_days", 7));
  const minDate = addDays(localDate(ctx.now), notice);
  const c = await getClosureSet();
  let allClosed = true;
  for (let d = v.start_date; d <= v.end_date; d = addDays(d, 1)) if (!closedOn(c, d)) { allClosed = false; break; }
  if (allClosed) throw new AppError(v.start_date === v.end_date ? `${fmtDate(v.start_date)} 是公休日，不用請假` : "這段期間都是公休日，不用請假", 400, "closed");
  if (v.start_date < minDate)
    throw new AppError(`請假要提前 ${notice} 天申請（最早可申請 ${fmtDate(minDate)} 以後的假）。臨時請假請親自向店長說明原因，由店長幫你登記`, 400, "too_late");
  const leave = await insertLeave(me.id, v, { created_by: me.id });
  const conflicts = await leaveConflicts(leave);
  const n = await notifyMany(await managersToNotify(), [leaveFlex(leave, conflicts)]);
  return { leave: { ...leave, conflicts }, notified: n };
}

async function createLeaveFor(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "manager");
  const empId = uuid(input.employee_id, "員工");
  const [emp] = await db()<Employee[]>`select * from egson_employees where id = ${empId}`;
  if (!emp) throw new AppError("找不到這位員工");
  const v = leaveInput(input);
  if (!v.reason) throw new AppError("店長代登記的假單請寫下原因");
  const notice = Number(await setting("leave_notice_days", 7));
  const urgent = v.start_date < addDays(localDate(ctx.now), notice);
  const leave = await insertLeave(emp.id, v, { urgent, status: "approved", reviewer_id: me.id, reviewed_at: ctx.now.toISOString(), created_by: me.id });
  const r = emp.status === "active"
    ? await push(emp.line_user_id, [{ type: "text", text: `${me.name}已幫你登記${urgent ? "臨時" : ""}${leave.type_name}：${leaveSpan(leave)}\n原因：${leave.reason}` }])
    : { ok: false };
  const schedule_sync = await syncLeave(leave.id);
  return { leave: { ...leave, schedule_sync, conflicts: await leaveConflicts(leave) }, notified: r.ok };
}

async function reviewLeave(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "manager");
  const id = uuid(input.id, "假單");
  const decision = input.decision === "approve" ? "approved" : input.decision === "reject" ? "rejected" : null;
  if (!decision) throw new AppError("審核結果不正確");
  const note = str(input.note, "備註", 200);
  const sql = db();
  const [upd] = await sql`update egson_leaves set status = ${decision}, reviewer_id = ${me.id}, reviewed_at = ${ctx.now.toISOString()}, review_note = ${note}
    where id = ${id} and status = 'pending' returning id`;
  if (!upd) {
    const [cur] = await sql<LeaveRow[]>`${leaveSelect()} where l.id = ${id}`;
    if (!cur) throw new AppError("找不到這張假單", 404);
    const st = { approved: "已核准", rejected: "已退回", cancelled: "已被員工取消", pending: "" }[cur.status];
    throw new AppError(`這張假單${st}${cur.reviewer_name ? `（${cur.reviewer_name}）` : ""}，不用再處理`, 409, "already");
  }
  if (decision === "approved") await syncLeave(id);
  const [leave] = await sql<LeaveRow[]>`${leaveSelect()} where l.id = ${id}`;
  const ok = decision === "approved";
  const r = await push(leave.line_user_id, [{ type: "text",
    text: `你的${leave.type_name}（${leaveSpan(leave)}）${ok ? "已核准 ✅" : "沒有核准"}\n審核：${me.name}${note ? `\n備註：${note}` : ""}` }]);
  // 其他店長也收到同一張假單通知，告訴他們已經處理好了，避免重複按
  const others = (await managersToNotify()).filter((m) => m.id !== me.id);
  if (others.length) await notifyMany(others, [{ type: "text", text: `${me.name} 已${ok ? "核准" : "退回"} ${leave.employee_name} 的${leave.type_name}（${leaveSpan(leave)}）` }]);
  return { leave, notified: r.ok };
}

async function cancelLeave(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "active");
  const id = uuid(input.id, "假單");
  const sql = db();
  const [l] = await sql<LeaveRow[]>`${leaveSelect()} where l.id = ${id} and l.employee_id = ${me.id}`;
  if (!l) throw new AppError("找不到這張假單", 404);
  if (l.status === "pending" || (l.status === "approved" && l.start_date > localDate(ctx.now))) {
    await sql`update egson_leaves set status = 'cancelled' where id = ${id}`;
    await syncLeave(id);
    if (l.status === "approved")
      await notifyMany(await managersToNotify(), [{ type: "text", text: `${me.name} 取消了已核准的${l.type_name}（${leaveSpan(l)}）` }]);
    return { ok: true };
  }
  throw new AppError("這張假單已經開始或已處理，不能取消；有問題請直接找店長");
}

/**
 * 請假行事曆：所有在職夥伴都看得到當月每天誰請假（已核准、待審核），方便評估自己能不能請。
 * 只給姓名與全天／時段，不給假別和原因（例如病假屬於個人隱私）。
 */
async function leaveCalendar(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "active");
  const month = isMonth(input.month) ? input.month : localDate(ctx.now).slice(0, 7);
  const { first, last } = monthRange(month);
  const rows = await db()<{ employee_id: string; name: string; start_date: string; end_date: string; start_time: string | null; end_time: string | null; status: string }[]>`
    select l.employee_id, e.name, l.start_date, l.end_date, l.start_time, l.end_time, l.status
    from egson_leaves l join egson_employees e on e.id = l.employee_id
    where l.status in ('approved','pending') and e.status = 'active' and l.start_date <= ${last} and l.end_date >= ${first}
    order by l.start_date, e.name`;
  const c = await getClosureSet();
  const days: { date: string; closed: string | null; items: { name: string; time: string | null; status: string; mine: boolean }[] }[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const closed = closedOn(c, d);
    const items = rows.filter((r) => r.start_date <= d && r.end_date >= d).map((r) => ({
      name: r.name, time: r.start_time ? `${r.start_time.slice(0, 5)}–${r.end_time!.slice(0, 5)}` : null, status: r.status, mine: r.employee_id === me.id,
    }));
    if (items.length || closed) days.push({ date: d, closed, items });
  }
  return { month, today: localDate(ctx.now), days };
}

async function myLeaves(ctx: Ctx) {
  const me = guard(ctx, "active");
  return db()<LeaveRow[]>`${leaveSelect()} where l.employee_id = ${me.id} order by l.start_date desc limit 60`;
}

async function listLeaves(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  const sql = db();
  let rows: LeaveRow[];
  if (input.status === "pending") rows = await sql<LeaveRow[]>`${leaveSelect()} where l.status = 'pending' order by l.start_date`;
  else if (input.status === "upcoming") rows = await sql<LeaveRow[]>`${leaveSelect()} where l.status = 'approved' and l.end_date >= ${localDate(ctx.now)} order by l.start_date limit 100`;
  else {
    const month = isMonth(input.month) ? input.month : localDate(ctx.now).slice(0, 7);
    const { first, last } = monthRange(month);
    rows = await sql<LeaveRow[]>`${leaveSelect()} where l.start_date <= ${last} and l.end_date >= ${first} order by l.start_date`;
  }
  // 附上請假期間的排班，店長才知道要不要找人代班
  const linked = rows.filter((l) => l.schedule_emp_id && (l.status === "pending" || l.status === "approved"));
  if (!linked.length || !scheduleConfigured()) return rows.map((l) => ({ ...l, conflicts: null }));
  const lo = linked.reduce((a, l) => (l.start_date < a ? l.start_date : a), linked[0].start_date);
  const hi = linked.reduce((a, l) => (l.end_date > a ? l.end_date : a), linked[0].end_date);
  const r = await loadSchedule(lo, hi);
  return rows.map((l) => ({ ...l, conflicts: r.ok && linked.includes(l) ? conflictsIn(r.shifts, l) : null }));
}

// ---------- 員工 ----------
async function register(ctx: Ctx, input: Record<string, unknown>) {
  if (ctx.emp) throw new AppError("你已經綁定過了");
  const name = str(input.name, "姓名", 30, true);
  const phone = str(input.phone, "電話", 20);
  const code = str(input.code, "設定碼", 100);
  const sql = db();
  let role: Role = "staff", status: Employee["status"] = "pending";
  if (code) {
    const setup = process.env.ADMIN_SETUP_CODE ?? "";
    const [owner] = await sql`select id from egson_employees where role = 'owner' limit 1`;
    if (setup.length < 6 || code !== setup || owner) throw new AppError("設定碼不正確或已經使用過");
    role = "owner"; status = "active";
  }
  const [emp] = await sql<Employee[]>`insert into egson_employees ${sql({ line_user_id: ctx.user.sub, line_name: ctx.user.name, name, phone, role, status })} returning *`;
  if (status === "pending") {
    await notifyMany(await managersToNotify(), [{ type: "text",
      text: `新員工 ${name} 申請加入小幫手，請到「店長後台 → 員工」開通並指派店面${liffUrl("/admin") ? `\n${liffUrl("/admin")}` : ""}` }]);
  }
  return { employee: emp };
}

async function listEmployees(ctx: Ctx) {
  guard(ctx, "manager");
  return db()`select e.*, s.name as store_name, sh.name as shift_name from egson_employees e
    left join egson_stores s on s.id = e.store_id left join egson_shifts sh on sh.id = e.shift_id
    order by case e.status when 'pending' then 0 when 'active' then 1 else 2 end, e.created_at`;
}

async function updateEmployee(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "manager");
  const id = uuid(input.id, "員工");
  const sql = db();
  const [cur] = await sql<Employee[]>`select * from egson_employees where id = ${id}`;
  if (!cur) throw new AppError("找不到這位員工", 404);
  if (me.role !== "owner" && cur.role !== "staff" && cur.id !== me.id) throw new AppError("店長不能修改其他店長或老闆的資料", 403);
  const name = str(input.name ?? cur.name, "姓名", 30, true);
  const phone = str(input.phone ?? cur.phone, "電話", 20);
  const status = (["pending", "active", "inactive"] as const).find((s) => s === input.status) ?? cur.status;
  let role = (["owner", "manager", "staff"] as const).find((r) => r === input.role) ?? cur.role;
  if (role !== cur.role && me.role !== "owner") throw new AppError("只有老闆可以設定店長權限", 403);
  if (cur.role === "owner" && (role !== "owner" || status !== "active")) {
    const [{ n }] = await sql`select count(*)::int as n from egson_employees where role = 'owner' and status = 'active'`;
    if (n <= 1) throw new AppError("至少要保留一位老闆帳號");
  }
  if (cur.id === me.id && status !== "active") throw new AppError("不能停用自己的帳號");
  const store_id = input.store_id === undefined ? cur.store_id : optUuid(input.store_id, "店面");
  let shift_id = input.shift_id === undefined ? cur.shift_id : optUuid(input.shift_id, "班別");
  if (shift_id) {
    const [sh] = await sql`select store_id from egson_shifts where id = ${shift_id}`;
    if (!sh || sh.store_id !== store_id) shift_id = null;
  }
  let schedule_emp_id = cur.schedule_emp_id;
  if (input.schedule_emp_id !== undefined) {
    const v = input.schedule_emp_id;
    if (v === null || v === "") schedule_emp_id = null;
    else if (typeof v === "string" && /^[\w-]{1,128}$/.test(v)) {
      const [other] = await sql`select name from egson_employees where schedule_emp_id = ${v} and id <> ${id}`;
      if (other) throw new AppError(`排班表的這位員工已經對應給「${other.name}」了`);
      schedule_emp_id = v;
    } else throw new AppError("排班表員工不正確");
  }
  const [emp] = await sql<Employee[]>`update egson_employees set ${sql({ name, phone, status, role, store_id, shift_id, schedule_emp_id })} where id = ${id} returning *`;
  let notified = false;
  if (cur.status === "pending" && status === "active") {
    const r = await push(emp.line_user_id, [{ type: "text", text: `${emp.name} 你好，你的艾格森小幫手帳號已開通 🎉\n點下方選單就能打卡、請假。` }]);
    notified = r.ok;
  }
  return { employee: emp, notified };
}

// ---------- 店面與班別 ----------
async function listStores(ctx: Ctx) {
  guard(ctx, "active");
  const sql = db();
  const stores = await sql`select * from egson_stores order by active desc, created_at`;
  const shifts = await sql`select * from egson_shifts order by start_time`;
  return stores.map((s) => ({ ...s, shifts: shifts.filter((h) => h.store_id === s.id) }));
}

async function saveStore(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  const v = {
    name: str(input.name, "店名", 40, true),
    address: str(input.address, "地址", 120),
    lat: input.lat == null || input.lat === "" ? null : num(input.lat, "緯度", -90, 90),
    lng: input.lng == null || input.lng === "" ? null : num(input.lng, "經度", -180, 180),
    radius_m: Math.round(num(input.radius_m ?? 100, "打卡範圍", 20, 1000)),
    active: input.active !== false,
  };
  const sql = db();
  if (input.id) {
    const [s] = await sql`update egson_stores set ${sql(v)} where id = ${uuid(input.id)} returning *`;
    if (!s) throw new AppError("找不到店面", 404);
    return s;
  }
  const [s] = await sql`insert into egson_stores ${sql(v)} returning *`;
  return s;
}

async function saveShift(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  if (!isHM(input.start_time) || !isHM(input.end_time)) throw new AppError("請填寫上下班時間");
  const v = {
    store_id: uuid(input.store_id, "店面"),
    name: str(input.name, "班別名稱", 20, true),
    start_time: input.start_time, end_time: input.end_time,
    grace_min: Math.round(num(input.grace_min ?? 5, "遲到寬限", 0, 120)),
    active: input.active !== false,
  };
  const sql = db();
  if (input.id) {
    const [s] = await sql`update egson_shifts set ${sql(v)} where id = ${uuid(input.id)} returning *`;
    if (!s) throw new AppError("找不到班別", 404);
    return s;
  }
  const [s] = await sql`insert into egson_shifts ${sql(v)} returning *`;
  return s;
}

// ---------- 出勤報表、補登 ----------
async function report(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  const month = isMonth(input.month) ? input.month : localDate(ctx.now).slice(0, 7);
  const { first, last } = monthRange(month);
  const sql = db();
  const employees = await sql`select e.id, e.name, e.status, e.role, e.schedule_emp_id, s.name as store_name, sh.name as shift_name, sh.start_time, sh.end_time, sh.grace_min
    from egson_employees e left join egson_stores s on s.id = e.store_id left join egson_shifts sh on sh.id = e.shift_id
    where e.status <> 'pending' order by e.created_at`;
  const records = await sql`select a.id, a.employee_id, a.kind, a.at, a.work_date, a.flag, a.note, a.distance_m, c.name as created_by_name
    from egson_attendance a left join egson_employees c on c.id = a.created_by
    where a.work_date between ${first} and ${last} order by a.at`;
  const leaves = await sql`select l.employee_id, l.start_date, l.end_date, l.start_time, l.end_time, l.urgent, t.name as type_name
    from egson_leaves l join egson_leave_types t on t.id = l.type_id
    where l.status = 'approved' and l.start_date <= ${last} and l.end_date >= ${first}`;
  // 每位夥伴每天的上下班時間、工時、加班。
  // 有對應排班表的夥伴：依當天排班判斷遲到、早退、加班，並找出「有排班沒打卡」；否則用固定班別。
  const today = localDate(ctx.now);
  const sched = scheduleConfigured() ? await loadSchedule(first, last) : null;
  const schedShifts = sched?.ok ? sched.shifts : [];
  const monthHasSchedule = schedShifts.length > 0;
  const bh = await getBizHours();
  const checks = await checkedDays(first, last);
  const team = await loadTeam();
  const leaveOn = (empId: string, d: string) => leaves.find((l) => l.employee_id === empId && l.start_date <= d && l.end_date >= d);
  const summary = employees.map((e) => {
    const mine = records.filter((r) => r.employee_id === e.id);
    const sid: string | null = monthHasSchedule ? e.schedule_emp_id : null;
    const fixed = e.start_time ? { start_time: e.start_time, end_time: e.end_time } : null;
    const schedDates = sid ? schedShifts.filter((s) => s.employeeId === sid && s.date <= today).map((s) => s.date) : [];
    const dates = [...new Set([...mine.map((r) => r.work_date as string), ...schedDates])].sort();
    let schedMin = 0;
    const days = dates.map((d) => {
      const ds = sid ? daySchedule(schedShifts, sid, d) : null;
      const punches = mine.filter((r) => r.work_date === d) as unknown as Punch[];
      const row = summarizeDay(d, punches, sid ? (ds ? { start_time: ds.start, end_time: ds.end } : null) : fixed, today);
      const lv = leaveOn(e.id, d);
      if (ds) {
        schedMin += ds.segments.reduce((n, g) => n + ((Date.parse(`2000-01-0${g.end <= g.start ? 2 : 1}T${g.end}:00Z`) - Date.parse(`2000-01-01T${g.start}:00Z`)) / 60000), 0);
        // 依排班重新判斷遲到、早退（補登的卡不判斷）
        const firstIn = punches.filter((p) => p.kind === "in").sort((a, b) => +new Date(a.at) - +new Date(b.at))[0];
        const lastOut = punches.filter((p) => p.kind === "out").sort((a, b) => +new Date(a.at) - +new Date(b.at)).pop();
        if (firstIn && firstIn.flag !== "manual") row.in_flag = +new Date(firstIn.at) > atLocal(d, ds.start).getTime() + (e.grace_min ?? 5) * 60e3 ? "late" : "ok";
        if (lastOut && lastOut.flag !== "manual") row.out_flag = +new Date(lastOut.at) < overnightEnd(d, ds.start, ds.end) ? "early" : "ok";
      }
      const c = checks.get(`${e.id}|${d}`);
      return {
        ...row,
        anomalies: dayAnomalies(d, row, punches, bh, teamWindow(team, e.schedule_emp_id, d)),
        team: teamWindow(team, e.schedule_emp_id, d),
        checked: c ? { by: c.by, note: c.note } : null,
        sched: ds ? segText(ds) : null,
        unscheduled: !!sid && !ds && punches.length > 0,
        leave: lv ? lv.type_name + (lv.start_time ? ` ${lv.start_time}–${lv.end_time}` : "") : null,
        absent: !!ds && punches.length === 0 && !lv && d < today,
      };
    });
    return {
      employee_id: e.id,
      linked: !!e.schedule_emp_id,
      days,
      total: {
        days: days.filter((d) => d.in).length,
        worked_min: days.reduce((n, d) => n + d.worked_min, 0),
        ot_hours: days.reduce((n, d) => n + d.ot_hours, 0),
        missing: days.filter((d) => d.missing).length,
        absent: days.filter((d) => d.absent).length,
        anomalies: days.filter((d) => d.anomalies.length && !d.checked).length,
        sched_min: sid ? Math.round(schedMin) : null,
      },
    };
  });
  const schedule = {
    configured: scheduleConfigured(),
    ok: sched ? sched.ok : false,
    error: sched && !sched.ok ? sched.error : "",
    month_has_data: monthHasSchedule,
  };
  return { month, first, last, today, employees, records: records.map((r) => ({ ...r, time: localHM(r.at) })), leaves, summary, schedule, rule: { ot_threshold_min: OT_THRESHOLD_MIN, ot_unit_min: OT_UNIT_MIN }, biz: bh, team_ok: !!team };
}

async function addManualAttendance(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "manager");
  const empId = uuid(input.employee_id, "員工");
  const kind = input.kind === "in" || input.kind === "out" ? input.kind : null;
  if (!kind) throw new AppError("請選擇上班或下班");
  if (!isDate(input.date) || !isHM(input.time)) throw new AppError("請填寫日期和時間");
  const note = str(input.note, "補登原因", 200, true);
  let at = atLocal(input.date, input.time);
  const sql = db();
  const [emp] = await sql`select id, store_id from egson_employees where id = ${empId}`;
  if (!emp) throw new AppError("找不到這位員工", 404);
  // 跨夜班：補登的下班時間早於當天上班卡，就是隔天凌晨下班
  if (kind === "out") {
    const [inRec] = await sql`select at from egson_attendance where employee_id = ${empId} and work_date = ${input.date} and kind = 'in' order by at limit 1`;
    if (inRec && at.getTime() <= new Date(inRec.at).getTime()) at = new Date(at.getTime() + 864e5);
  }
  if (at.getTime() > ctx.now.getTime()) throw new AppError("不能補登未來的時間");
  const [rec] = await sql`insert into egson_attendance ${sql({
    employee_id: emp.id, store_id: emp.store_id, kind, at: at.toISOString(), work_date: input.date, flag: "manual", note, created_by: me.id,
  })} returning *`;
  return rec;
}

/** 店長修正一筆打卡時間（原本的時間寫進備註，標示「補登」） */
async function correctAttendance(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "manager");
  const id = uuid(input.id, "打卡紀錄");
  if (!isHM(input.time)) throw new AppError("請填寫正確的時間");
  const reason = str(input.note, "修正原因", 150, true);
  const sql = db();
  const [rec] = await sql`select id, employee_id, kind, at, work_date::text as work_date, note from egson_attendance where id = ${id}`;
  if (!rec) throw new AppError("找不到這筆打卡", 404);
  let at = atLocal(rec.work_date, input.time);
  if (rec.kind === "out") {
    const [inRec] = await sql`select at from egson_attendance where employee_id = ${rec.employee_id} and work_date = ${rec.work_date} and kind = 'in' and id <> ${id} order by at limit 1`;
    if (inRec && at.getTime() <= new Date(inRec.at).getTime()) at = new Date(at.getTime() + 864e5); // 跨夜班
  }
  if (at.getTime() > ctx.now.getTime()) throw new AppError("不能改成未來的時間");
  const old = localHM(new Date(rec.at));
  const note = clipNote(`修正 ${old}→${input.time}：${reason}${rec.note ? `（原備註：${rec.note}）` : ""}`);
  const [u] = await sql`update egson_attendance set at = ${at.toISOString()}, flag = 'manual', note = ${note}, created_by = ${me.id} where id = ${id} returning id, at, flag, note`;
  return { ...u, time: localHM(new Date(u.at)) };
}
const clipNote = (t: string) => (t.length > 200 ? t.slice(0, 199) + "…" : t);

/** 店長確認「這天的打卡異常沒問題」（或取消確認） */
async function confirmAttendance(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "manager");
  const empId = uuid(input.employee_id, "員工");
  if (!isDate(input.date)) throw new AppError("日期不正確");
  const sql = db();
  if (input.undo) {
    await sql`delete from egson_attendance_checks where employee_id = ${empId} and work_date = ${input.date}`;
    return { checked: false };
  }
  const note = str(input.note ?? "", "說明", 150);
  await sql`insert into egson_attendance_checks (employee_id, work_date, checked_by, note) values (${empId}, ${input.date}, ${me.id}, ${note})
    on conflict (employee_id, work_date) do update set checked_by = excluded.checked_by, note = excluded.note, created_at = now()`;
  return { checked: true };
}

// ---------- 排班表連線（Firebase schedule-shift） ----------
async function scheduleStatus(ctx: Ctx) {
  guard(ctx, "manager");
  const links = await db()`select id, name, schedule_emp_id from egson_employees where status <> 'pending' order by created_at`;
  if (!scheduleConfigured()) return { configured: false, ok: false, error: "", employees: [], links };
  try {
    return { configured: true, ok: true, error: "", employees: await scheduleEmployees(), links };
  } catch (e) {
    return { configured: true, ok: false, error: (e as Error).message, employees: [], links };
  }
}

async function resyncLeave(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  if (!scheduleConfigured()) throw new AppError("還沒連接排班表");
  const state = await syncLeave(uuid(input.id, "假單"));
  if (state.startsWith("error:")) throw new AppError(`同步失敗：${state.slice(6)}`);
  return { schedule_sync: state };
}

/** 店長後台「排班表」：一週 7 天，每位夥伴每天的班（排班表或固定班別）和假 */
async function roster(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  const today = localDate(ctx.now);
  const start = isDate(input.start) ? (input.start as string) : today;
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const last = days[6];
  const sql = db();
  const emps = await sql<{ id: string; name: string; schedule_emp_id: string | null; start_time: string | null; end_time: string | null; shift_name: string | null }[]>`
    select e.id, e.name, e.schedule_emp_id, sh.start_time, sh.end_time, sh.name as shift_name
    from egson_employees e left join egson_shifts sh on sh.id = e.shift_id
    where e.status = 'active' order by e.created_at`;
  const leaves = await sql<LeaveRow[]>`${leaveSelect()} where l.status in ('approved','pending') and l.start_date <= ${last} and l.end_date >= ${start}`;
  let schedule = { configured: scheduleConfigured(), ok: false, error: "" };
  let shifts: SchedShift[] = [];
  let schedNames: { id: string; name: string }[] = [];
  if (schedule.configured) {
    const r = await loadSchedule(start, last);
    if (r.ok) {
      shifts = r.shifts; schedule.ok = true;
      try { schedNames = (await scheduleEmployees()).map((e) => ({ id: e.id, name: e.name })); } catch { /* 只是補名字，失敗就用班表上的名字 */ }
    } else schedule = { ...schedule, error: r.error };
  }
  const hasData = shifts.length > 0;
  const leaveOn = (empId: string, d: string) => {
    const l = leaves.find((x) => x.employee_id === empId && x.start_date <= d && x.end_date >= d);
    return l ? { id: l.id, type_name: l.type_name, status: l.status, time: l.start_time ? `${l.start_time}–${l.end_time}` : null } : null;
  };
  const rows = emps.map((e) => ({
    key: e.id, name: e.name, linked: !!e.schedule_emp_id,
    source: schedule.ok && hasData && e.schedule_emp_id ? "schedule" : e.start_time ? "fixed" : "none",
    days: days.map((d) => {
      const segs = schedule.ok && hasData && e.schedule_emp_id ? daySchedule(shifts, e.schedule_emp_id, d)?.segments ?? []
        : e.start_time && e.end_time ? [{ start: e.start_time.slice(0, 5), end: e.end_time.slice(0, 5) }] : [];
      return { date: d, segments: segs, leave: leaveOn(e.id, d) };
    }),
  }));
  // 排班表上有、但小幫手還沒對應的人，也列出來（沒有假單資料）
  const linkedIds = new Set(emps.map((e) => e.schedule_emp_id).filter(Boolean));
  const extra = [...new Set(shifts.map((s) => s.employeeId))].filter((id) => !linkedIds.has(id)).map((id) => ({
    key: `s:${id}`, name: schedNames.find((n) => n.id === id)?.name || shifts.find((s) => s.employeeId === id)?.employeeName || "（未命名）",
    linked: false, source: "unlinked",
    days: days.map((d) => ({ date: d, segments: daySchedule(shifts, id, d)?.segments ?? [], leave: null })),
  }));
  const c = await getClosureSet();
  return { days, closed: days.map((d) => closedOn(c, d)), today, schedule: { ...schedule, has_data: hasData }, rows: [...rows, ...extra] };
}

// ---------- 艾格森の小約定（rules）、獎勵活動（rewards） ----------
async function listArticles(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "active");
  const cat = input.category === "rewards" ? "rewards" : "rules";
  const all = input.all === true && isMgr(me);
  const sql = db();
  const list = all
    ? await sql`select * from egson_articles where category = ${cat} order by pinned desc, sort, created_at`
    : await sql`select * from egson_articles where category = ${cat} and published order by pinned desc, sort, created_at`;
  const ids = list.map((a) => a.id as string);
  const imgs = ids.length
    ? await sql`select id, article_id, width, height from egson_article_images where article_id in ${sql(ids)} order by sort, created_at`
    : [];
  return list.map((a) => ({
    ...a,
    images: imgs.filter((i) => i.article_id === a.id).map((i) => ({ id: i.id, w: i.width, h: i.height, url: imageUrl(i.id as string, ctx.now) })),
  }));
}

async function saveArticle(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  const v = {
    category: input.category === "rewards" ? "rewards" : "rules",
    title: str(input.title, "標題", 60, true),
    body: str(input.body, "備註", 5000),
    pinned: input.pinned === true,
    published: input.published !== false,
    updated_at: ctx.now.toISOString(),
  };
  const sql = db();
  if (input.id) {
    const [a] = await sql`update egson_articles set ${sql(v)} where id = ${uuid(input.id)} returning *`;
    if (!a) throw new AppError("找不到這篇文章", 404);
    // 圖片排序：依前端傳來的順序更新
    if (Array.isArray(input.image_order)) {
      const order = input.image_order.slice(0, MAX_IMAGES).map((x) => uuid(x, "圖片"));
      for (const [i, id] of order.entries()) await sql`update egson_article_images set sort = ${i} where id = ${id} and article_id = ${a.id}`;
    }
    return a;
  }
  const [{ mx }] = await sql`select coalesce(max(sort), -1)::int as mx from egson_articles where category = ${v.category}`;
  const [a] = await sql`insert into egson_articles ${sql({ ...v, sort: mx + 1 })} returning *`;
  return a;
}

/** 調整文章順序（多頁訊息卡片也照這個順序） */
async function reorderArticles(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  if (!Array.isArray(input.ids) || input.ids.length > 200) throw new AppError("順序資料不正確");
  const ids = input.ids.map((x) => uuid(x, "文章"));
  const sql = db();
  for (const [i, id] of ids.entries()) await sql`update egson_articles set sort = ${i} where id = ${id}`;
  return { ok: true };
}

const MAX_IMAGES = 20;
async function uploadArticleImage(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  const articleId = uuid(input.article_id, "文章");
  if (typeof input.data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(input.data)) throw new AppError("圖片資料不正確");
  const buf = Buffer.from(input.data, "base64");
  if (buf.length > 1024 * 1024) throw new AppError("圖片太大（壓縮後要小於 1 MB）", 413);
  const mime = sniffImage(buf);
  if (!mime) throw new AppError("只支援 JPG、PNG、WebP 圖片");
  const w = Math.round(num(input.w, "圖片寬度", 1, 10000)), h = Math.round(num(input.h, "圖片高度", 1, 20000));
  const sql = db();
  const [art] = await sql`select id from egson_articles where id = ${articleId}`;
  if (!art) throw new AppError("找不到這篇文章", 404);
  const [{ n, mx }] = await sql`select count(*)::int as n, coalesce(max(sort), -1)::int as mx from egson_article_images where article_id = ${articleId}`;
  if (n >= MAX_IMAGES) throw new AppError(`每篇最多 ${MAX_IMAGES} 張圖片`);
  const [img] = await sql`insert into egson_article_images ${sql({ article_id: articleId, sort: mx + 1, mime, data: buf, width: w, height: h })} returning id, width, height`;
  await sql`update egson_articles set updated_at = ${ctx.now.toISOString()} where id = ${articleId}`;
  return { id: img.id, w: img.width, h: img.height, url: imageUrl(img.id as string, ctx.now) };
}

async function deleteArticleImage(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  await db()`delete from egson_article_images where id = ${uuid(input.id, "圖片")}`;
  return { ok: true };
}

async function deleteArticle(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  await db()`delete from egson_articles where id = ${uuid(input.id)}`;
  return { ok: true };
}

// ---------- 假別、設定 ----------
async function saveLeaveType(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  const v = { name: str(input.name, "假別名稱", 20, true), sort: Math.round(num(input.sort ?? 50, "排序", 0, 999)), active: input.active !== false };
  const sql = db();
  try {
    if (input.id) return (await sql`update egson_leave_types set ${sql(v)} where id = ${uuid(input.id)} returning *`)[0];
    return (await sql`insert into egson_leave_types ${sql(v)} returning *`)[0];
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new AppError("已經有同名的假別");
    throw e;
  }
}

async function saveSettings(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "owner");
  const days = Math.round(num(input.leave_notice_days, "提前天數", 0, 60));
  await db()`insert into egson_settings (key, value) values ('leave_notice_days', ${JSON.stringify(days)}::jsonb)
    on conflict (key) do update set value = excluded.value`;
  return { leave_notice_days: days };
}

async function getClosures(ctx: Ctx) {
  guard(ctx, "active");
  return getClosureSet();
}

async function saveClosures(ctx: Ctx, input: Record<string, unknown>) {
  guard(ctx, "manager");
  const weekly = Array.isArray(input.weekly) ? input.weekly : [];
  const w = [...new Set(weekly.map((n) => Math.round(num(n, "星期", 0, 6))))].sort();
  if (w.length === 7) throw new AppError("不能每天都公休");
  const raw = Array.isArray(input.dates) ? input.dates : [];
  if (raw.length > 200) throw new AppError("臨時公休日最多 200 筆");
  const keep = addDays(localDate(ctx.now), -90); // 90 天前的舊紀錄自動清掉
  const map = new Map<string, string>();
  for (const x of raw as Record<string, unknown>[]) {
    if (!x || !isDate(x.date)) throw new AppError("臨時公休的日期不正確");
    if ((x.date as string) < keep) continue;
    map.set(x.date as string, str(x.note ?? "", "公休說明", 20));
  }
  const v: Closures = { weekly: w, dates: [...map].sort((a, b) => a[0].localeCompare(b[0])).map(([date, note]) => ({ date, note })) };
  const sql = db();
  await sql`insert into egson_settings (key, value) values ('closures', ${sql.json(v)})
    on conflict (key) do update set value = excluded.value`;
  return v;
}

// ---------- 新人培訓：學習進度與工作站認證（生手 → 熟手 → 教練） ----------
type TrainRow = { employee_id: string; station: string; checks: Record<string, number>; days: number; note: string; level: Level; updated_at: Date };
type TrainReview = { id: string; employee_id: string; employee_name: string; line_user_id: string; station: string; request_level: Level; snapshot: Record<string, number>;
  days: number; note: string; status: string; reviewer_name: string | null; review_note: string; reviewed_at: Date | null; created_at: Date };
const reviewSelect = () => db()`select r.*, e.name as employee_name, e.line_user_id, rv.name as reviewer_name
  from egson_training_reviews r join egson_employees e on e.id = r.employee_id left join egson_employees rv on rv.id = r.reviewer_id`;
const mustStation = (v: unknown) => {
  const st = typeof v === "string" ? stationByKey(v) : undefined;
  if (!st) throw new AppError("工作站不正確");
  return st;
};
/** 自評統計：會了幾項、練習中幾項 */
function tally(st: { items: string[] }, checks: Record<string, number>) {
  let done = 0, practicing = 0;
  st.items.forEach((_, i) => { const v = checks[i]; if (v === 2) done++; else if (v === 1) practicing++; });
  return { done, practicing, total: st.items.length };
}

/** 我的學習進度：每個工作站的自評、等級、最近一次申請 */
async function trainingMine(ctx: Ctx) {
  const me = guard(ctx, "active");
  const sql = db();
  const rows = await sql<TrainRow[]>`select * from egson_training where employee_id = ${me.id}`;
  const reviews = await sql<TrainReview[]>`${reviewSelect()} where r.employee_id = ${me.id} order by r.created_at desc limit 50`;
  return SOP.stations.map((st) => {
    const r = rows.find((x) => x.station === st.key);
    const last = reviews.find((x) => x.station === st.key) ?? null;
    return { station: st.key, checks: r?.checks ?? {}, days: r?.days ?? 0, note: r?.note ?? "", level: r?.level ?? "learner",
      last: last && { id: last.id, request_level: last.request_level, status: last.status, reviewer_name: last.reviewer_name, review_note: last.review_note, reviewed_at: last.reviewed_at, created_at: last.created_at } };
  });
}

/** 儲存自評（每點一下就存，換手機也還在） */
async function saveTraining(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "active");
  const st = mustStation(input.station);
  const raw = (input.checks && typeof input.checks === "object" ? input.checks : {}) as Record<string, unknown>;
  const checks: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || i >= st.items.length) continue;
    const n = Number(v);
    if (n === 1 || n === 2) checks[i] = n;
  }
  const days = Math.round(num(input.days ?? 0, "已實習天數", 0, 999));
  const note = str(input.note ?? "", "自我評語", 500);
  const sql = db();
  await sql`insert into egson_training (employee_id, station, checks, days, note) values (${me.id}, ${st.key}, ${sql.json(checks)}, ${days}, ${note})
    on conflict (employee_id, station) do update set checks = excluded.checks, days = excluded.days, note = excluded.note, updated_at = now()`;
  return { station: st.key, checks, days, note, ...tally(st, checks) };
}

/** 送出認證申請給店長（熟手＝可以獨立作業；教練＝可以教新人，要先是熟手） */
async function submitTraining(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "active");
  const st = mustStation(input.station);
  const want = input.level === "coach" ? "coach" : "skilled";
  const sql = db();
  const [row] = await sql<TrainRow[]>`select * from egson_training where employee_id = ${me.id} and station = ${st.key}`;
  const level: Level = row?.level ?? "learner";
  if (want === "skilled" && level !== "learner") throw new AppError(`你在${st.name}已經是${LEVELS[level]}了`);
  if (want === "coach" && level !== "skilled") throw new AppError(level === "coach" ? `你在${st.name}已經是教練了` : "要先通過熟手認證，才能申請教練");
  const checks = row?.checks ?? {};
  const t = tally(st, checks);
  if (t.done === 0) throw new AppError("請先在清單上勾選你已經會的項目，再送出");
  let rv: TrainReview;
  try {
    const [r] = await sql`insert into egson_training_reviews (employee_id, station, request_level, snapshot, days, note)
      values (${me.id}, ${st.key}, ${want}, ${sql.json(checks)}, ${row?.days ?? 0}, ${row?.note ?? ""}) returning id`;
    [rv] = await sql<TrainReview[]>`${reviewSelect()} where r.id = ${r.id}`;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new AppError("這個工作站已經有一筆申請在等店長審核");
    throw e;
  }
  const n = await notifyMany(await managersToNotify(), [{ type: "text",
    text: `📘 ${me.name} 申請「${st.name}」${LEVELS[want]}認證\n自評：會了 ${t.done}/${t.total} 項${t.practicing ? `、練習中 ${t.practicing} 項` : ""}・已實習 ${row?.days ?? 0} 天\n請到店長後台「培訓考核」審核：${liffUrl("/admin?tab=training")}` }]);
  return { review: rv, notified: n };
}

/** 取消還沒審核的申請 */
async function cancelTraining(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "active");
  const r = await db()`delete from egson_training_reviews where id = ${uuid(input.id)} and employee_id = ${me.id} and status = 'pending' returning id`;
  if (!r.length) throw new AppError("找不到可以取消的申請");
  return { ok: true };
}

/** 店長後台「培訓考核」：待審核申請＋每位夥伴各站等級與自評進度 */
async function trainingAdmin(ctx: Ctx) {
  guard(ctx, "manager");
  const sql = db();
  const pending = await sql<TrainReview[]>`${reviewSelect()} where r.status = 'pending' order by r.created_at`;
  const recent = await sql<TrainReview[]>`${reviewSelect()} where r.status <> 'pending' order by r.reviewed_at desc limit 20`;
  const emps = await sql<{ id: string; name: string }[]>`select id, name from egson_employees where status = 'active' order by created_at`;
  const rows = await sql<TrainRow[]>`select * from egson_training`;
  const withTally = (r: TrainReview) => {
    const st = stationByKey(r.station)!;
    return { ...r, station_name: st?.name ?? r.station, ...tally(st, r.snapshot), todo: st.items.filter((_, i) => r.snapshot[i] !== 2) };
  };
  return {
    stations: SOP.stations.map((s) => ({ key: s.key, no: s.no, name: s.name, total: s.items.length })),
    pending: pending.map(withTally),
    recent: recent.map(withTally),
    people: emps.map((e) => ({ id: e.id, name: e.name, stations: SOP.stations.map((st) => {
      const r = rows.find((x) => x.employee_id === e.id && x.station === st.key);
      return { station: st.key, level: r?.level ?? "learner", ...tally(st, r?.checks ?? {}), pending: pending.some((p) => p.employee_id === e.id && p.station === st.key) };
    }) })),
  };
}

/** 店長審核：核准＝升級，退回＝寫下需要加強的地方 */
async function reviewTraining(ctx: Ctx, input: Record<string, unknown>) {
  const me = guard(ctx, "manager");
  const ok = input.decision === "approve";
  const note = str(input.note ?? "", "考核回饋", 300);
  if (!ok && !note) throw new AppError("退回時請寫下需要加強的地方，讓夥伴知道怎麼改");
  const sql = db();
  const [r] = await sql<TrainReview[]>`${reviewSelect()} where r.id = ${uuid(input.id)}`;
  if (!r) throw new AppError("找不到這筆申請");
  if (r.status !== "pending") throw new AppError("這筆申請已經審核過了");
  await sql.begin(async (tx) => {
    await tx`update egson_training_reviews set status = ${ok ? "approved" : "returned"}, reviewer_id = ${me.id}, review_note = ${note}, reviewed_at = now() where id = ${r.id}`;
    if (ok) await tx`insert into egson_training (employee_id, station, level) values (${r.employee_id}, ${r.station}, ${r.request_level})
      on conflict (employee_id, station) do update set level = excluded.level, updated_at = now()`;
  });
  const st = stationByKey(r.station)!;
  const p = await push(r.line_user_id, [{ type: "text",
    text: ok ? `🎉 恭喜！你通過「${st.name}」${LEVELS[r.request_level]}認證\n審核：${me.name}${note ? `\n回饋：${note}` : ""}`
      : `「${st.name}」${LEVELS[r.request_level]}認證這次還沒通過，再加油！\n審核：${me.name}\n需要加強：${note}\n練習後可以再次送出：${liffUrl(`/sop?s=${st.no}`)}` }]);
  return { status: ok ? "approved" : "returned", notified: p.ok };
}

async function me(ctx: Ctx) {
  const sql = db();
  const notice = Number(await setting("leave_notice_days", 7));
  const leaveTypes = await sql`select id, name, sort, active from egson_leave_types order by sort, name`;
  const base = { lineName: ctx.user.name, notice, leaveTypes, today: localDate(ctx.now) };
  const e = ctx.emp;
  if (!e || e.status !== "active") return { ...base, employee: e ? { name: e.name, status: e.status, role: e.role } : null };
  const store = e.store_id ? (await sql`select id, name, address, lat, lng, radius_m from egson_stores where id = ${e.store_id}`)[0] ?? null : null;
  const shift = e.shift_id ? (await sql`select id, name, start_time, end_time, grace_min from egson_shifts where id = ${e.shift_id}`)[0] ?? null : null;
  const pending = isMgr(e)
    ? (await sql`select (select count(*) from egson_leaves where status = 'pending')::int as leaves,
        (select count(*) from egson_employees where status = 'pending')::int as employees,
        (select count(*) from egson_training_reviews where status = 'pending')::int as training`)[0]
    : null;
  const plan = await planFor(e, localDate(ctx.now));
  return { ...base, employee: { ...e, roleLabel: ROLE_LABEL[e.role] }, store, shift, plan, attendance: await today(e, ctx.now), pending };
}

export const actions: Record<string, (ctx: Ctx, input: Record<string, unknown>) => Promise<unknown>> = {
  me, register, checkIn, myAttendance, applyLeave, myLeaves, cancelLeave, listArticles, listStores,
  listLeaves, reviewLeave, createLeaveFor, listEmployees, updateEmployee, saveStore, saveShift,
  report, addManualAttendance, correctAttendance, confirmAttendance, saveBusinessHours, teamView, getBusinessHours: async (ctx) => (guard(ctx, "manager"), getBizHours()), scheduleStatus, roster, resyncLeave, leaveCalendar, saveArticle, deleteArticle, reorderArticles, uploadArticleImage, deleteArticleImage, saveLeaveType, saveSettings,
  getClosures, saveClosures,
  trainingMine, saveTraining, submitTraining, cancelTraining, trainingAdmin, reviewTraining,
};

export async function loadEmployee(lineUserId: string) {
  const [e] = await db()<Employee[]>`select * from egson_employees where line_user_id = ${lineUserId}`;
  return e ?? null;
}

export { reviewLeave as reviewLeaveAction, isMgr };

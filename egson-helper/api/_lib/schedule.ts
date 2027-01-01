import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";

/**
 * 讀取 Firebase 排班系統（schedule-shift / ShiftCanvas）的班表；唯一會寫入的是「請假事件」：
 * 假單核准後在 users/{uid}/events 新增當天的事件（例如「柯榆諠 事假」），假單取消時刪掉。
 * 事件 id 一律以 egson-leave- 開頭，只會動自己建立的事件，不會修改或刪除班表、員工或其他事件。
 *
 * 排班系統的資料放在 Firestore：
 *   users/{uid}/employees/{id}   員工（name、position…）
 *   users/{uid}/schedules/{id}   班表（date "yyyy-MM-dd"、employeeId、startTime "HH:mm"、endTime "HH:mm"、notes）
 *
 * 環境變數（只放在 Vercel，不進前端）：
 *   FIREBASE_SERVICE_ACCOUNT  服務帳戶金鑰 JSON（要同步請假事件需「Cloud Datastore 使用者」；只給「檢視者」時只能讀，請假同步會顯示失敗）
 *   FIREBASE_UID              選填。排班系統登入帳號的 uid；沒填會自動找（只有一個帳號時）
 *   FIREBASE_DATABASE_ID      選填，預設 (default)
 * 測試：FIREBASE_SERVICE_ACCOUNT=mock 時改讀 mockSchedule（或 SCHEDULE_MOCK_FILE 指定的 JSON）。
 */

/** 團隊管理的夥伴。weekday／weekend 是「06:00-14:00」或「不排班」（假日＝週六、週日） */
export type SchedEmployee = { id: string; name: string; position: string; weekday?: string; weekend?: string; preferences?: string; color?: string; shape?: string; symbol?: string };
export type SchedShift = { id: string; employeeId: string; employeeName: string; date: string; startTime: string; endTime: string; notes: string };

export type SchedEvent = { id: string; date: string; title: string; description: string };
export const mockSchedule: { employees: SchedEmployee[]; shifts: SchedShift[]; fail?: string; events: Map<string, SchedEvent>; writeFail?: string } = { employees: [], shifts: [], events: new Map() };

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIMEOUT = 4000;
const CACHE_MS = 60_000;

export function scheduleConfigured() {
  return !!process.env.FIREBASE_SERVICE_ACCOUNT;
}

type SA = { project_id: string; client_email: string; private_key: string };
let saCache: { raw: string; sa: SA } | null = null;
function serviceAccount(): SA {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT ?? "";
  if (saCache?.raw === raw) return saCache.sa;
  let sa: SA;
  try {
    sa = JSON.parse(raw);
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT 不是正確的 JSON，請把下載的金鑰檔內容整份貼上");
  }
  if (!sa.project_id || !sa.client_email || !sa.private_key) throw new Error("FIREBASE_SERVICE_ACCOUNT 缺少 project_id / client_email / private_key");
  saCache = { raw, sa };
  return sa;
}

const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64url");

let token: { email: string; value: string; exp: number } | null = null;
async function accessToken(sa: SA): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (token && token.email === sa.client_email && token.exp - 60 > now) return token.value;
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }));
  const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign(sa.private_key.replace(/\\n/g, "\n")).toString("base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${body}.${sig}` }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`Firebase 金鑰驗證失敗（${r.status}）${j.error_description ?? j.error ?? ""}`);
  token = { email: sa.client_email, value: j.access_token, exp: now + (Number(j.expires_in) || 3600) };
  return token.value;
}

async function fs(path: string, init?: { method?: string; body?: unknown }) {
  const sa = serviceAccount();
  const dbId = process.env.FIREBASE_DATABASE_ID || "(default)";
  const url = `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/${dbId}/documents${path}`;
  const r = await fetch(url, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${await accessToken(sa)}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (Array.isArray(j) ? j[0]?.error?.message : j?.error?.message) ?? "";
    const write = init?.method === "PATCH" || init?.method === "DELETE";
    if (r.status === 403) throw new Error(write ? "Firebase 金鑰沒有寫入權限，請把服務帳戶的角色改成「Cloud Datastore 使用者」" : "Firebase 金鑰沒有讀取 Firestore 的權限，請給這個服務帳戶「Cloud Datastore 檢視者」角色");
    throw new Error(`${write ? "寫入" : "讀取"}排班表失敗（${r.status}）${msg}`.slice(0, 200));
  }
  return j;
}

type FsValue = { stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean; nullValue?: null };
type FsDoc = { name: string; fields?: Record<string, FsValue> };
const val = (f: Record<string, FsValue> | undefined, k: string) => {
  const v = f?.[k];
  if (!v) return "";
  return String(v.stringValue ?? v.integerValue ?? v.doubleValue ?? v.booleanValue ?? "");
};
const docId = (name: string) => name.slice(name.lastIndexOf("/") + 1);

let uidCache: string | null = null;
async function ownerUid(): Promise<string> {
  const fixed = process.env.FIREBASE_UID?.trim();
  if (fixed) return fixed;
  if (uidCache) return uidCache;
  // users/{uid} 本身通常沒有欄位，只有子集合；showMissing 才列得出來
  const j = await fs(`/users?pageSize=20&showMissing=true&mask.fieldPaths=__none__`);
  const ids = ((j.documents ?? []) as FsDoc[]).map((d) => docId(d.name));
  if (ids.length === 0) throw new Error("排班系統裡找不到任何帳號的資料");
  if (ids.length > 1) throw new Error(`排班系統裡有 ${ids.length} 個帳號，請在 Vercel 設定 FIREBASE_UID 指定要用哪一個`);
  uidCache = ids[0];
  return uidCache;
}

const cache = new Map<string, { at: number; data: unknown }>();
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data as T;
  const data = await load();
  cache.set(key, { at: Date.now(), data });
  return data;
}
export function clearScheduleCache() {
  cache.clear();
  uidCache = null;
  token = null;
}

function mockData() {
  const file = process.env.SCHEDULE_MOCK_FILE;
  if (file) return JSON.parse(readFileSync(file, "utf8")) as typeof mockSchedule;
  return mockSchedule;
}
const isMock = () => process.env.FIREBASE_SERVICE_ACCOUNT === "mock";

export async function scheduleEmployees(): Promise<SchedEmployee[]> {
  if (isMock()) {
    const m = mockData();
    if (m.fail) throw new Error(m.fail);
    return m.employees.map((e) => ({ weekday: "", weekend: "", preferences: "", color: "", shape: "", symbol: "", ...e }));
  }
  return cached("emps", async () => {
    const uid = await ownerUid();
    const out: SchedEmployee[] = [];
    let page = "";
    for (let i = 0; i < 5; i++) {
      const j = await fs(`/users/${encodeURIComponent(uid)}/employees?pageSize=300${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`);
      for (const d of (j.documents ?? []) as FsDoc[]) out.push({
        id: docId(d.name), name: val(d.fields, "name") || "（未命名）", position: val(d.fields, "position"),
        // 只讀排班用得到的欄位；時薪、生日不讀進小幫手
        weekday: val(d.fields, "weekdayAvailability"), weekend: val(d.fields, "weekendAvailability"),
        preferences: val(d.fields, "preferences").slice(0, 200), color: val(d.fields, "color"), shape: val(d.fields, "shape"), symbol: val(d.fields, "symbol").slice(0, 4),
      });
      if (!j.nextPageToken) break;
      page = j.nextPageToken;
    }
    return out.sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
  });
}

/** 某段日期（含頭尾）所有人的班。格式不對的資料會略過。 */
export async function scheduleShifts(first: string, last: string): Promise<SchedShift[]> {
  let rows: SchedShift[];
  if (isMock()) {
    const m = mockData();
    if (m.fail) throw new Error(m.fail);
    rows = m.shifts.filter((s) => s.date >= first && s.date <= last);
  } else {
    rows = await cached(`shifts:${first}:${last}`, async () => {
      const uid = await ownerUid();
      const j = await fs(`/users/${encodeURIComponent(uid)}:runQuery`, {
        method: "POST",
        body: { structuredQuery: {
          from: [{ collectionId: "schedules" }],
          where: { compositeFilter: { op: "AND", filters: [
            { fieldFilter: { field: { fieldPath: "date" }, op: "GREATER_THAN_OR_EQUAL", value: { stringValue: first } } },
            { fieldFilter: { field: { fieldPath: "date" }, op: "LESS_THAN_OR_EQUAL", value: { stringValue: last } } },
          ] } },
          limit: 5000,
        } },
      });
      return ((j as { document?: FsDoc }[]).filter((x) => x.document).map((x) => {
        const f = x.document!.fields;
        return { id: docId(x.document!.name), employeeId: val(f, "employeeId"), employeeName: val(f, "employeeName"), date: val(f, "date"), startTime: val(f, "startTime"), endTime: val(f, "endTime"), notes: val(f, "notes") };
      }));
    });
  }
  return rows.filter((s) => s.employeeId && DATE.test(s.date) && HM.test(s.startTime) && HM.test(s.endTime) && s.startTime !== s.endTime);
}

// ---------- 給打卡、報表、請假用的整理 ----------

export type DaySchedule = { start: string; end: string; overnight: boolean; segments: { start: string; end: string }[] };

/** 一個人一天的班（一天兩段班：上班看最早那段的開始、下班看最晚那段的結束） */
export function daySchedule(shifts: SchedShift[], schedEmpId: string, date: string): DaySchedule | null {
  const segs = shifts.filter((s) => s.employeeId === schedEmpId && s.date === date)
    .map((s) => ({ start: s.startTime, end: s.endTime }))
    .sort((a, b) => a.start.localeCompare(b.start));
  if (!segs.length) return null;
  const endKey = (s: { start: string; end: string }) => (s.end <= s.start ? "1" : "0") + s.end; // 跨夜的結束排最後
  const lastSeg = segs.reduce((a, b) => (endKey(b) > endKey(a) ? b : a));
  return { start: segs[0].start, end: lastSeg.end, overnight: lastSeg.end <= lastSeg.start, segments: segs };
}

export const segText = (d: DaySchedule) => d.segments.map((s) => `${s.start}–${s.end}`).join("、");

/** 讀一段日期的班表；排班表沒設定或讀取失敗時回傳 ok:false（打卡照常，改用固定班別）。 */
export async function loadSchedule(first: string, last: string): Promise<{ ok: true; shifts: SchedShift[] } | { ok: false; error: string }> {
  if (!scheduleConfigured()) return { ok: false, error: "" };
  try {
    return { ok: true, shifts: await scheduleShifts(first, last) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

// ---------- 請假同步：寫入／刪除排班系統的「事件」 ----------

export const LEAVE_EVENT_PREFIX = "egson-leave-";
export const leaveEventId = (leaveId: string, date: string) => `${LEAVE_EVENT_PREFIX}${leaveId}-${date.replace(/-/g, "")}`;

/** 新增或覆蓋事件（同一個 id 重複寫不會變成兩筆） */
export async function putEvents(events: SchedEvent[]) {
  if (events.some((e) => !e.id.startsWith(LEAVE_EVENT_PREFIX))) throw new Error("只能寫入小幫手自己的請假事件");
  if (isMock()) {
    const m = mockData();
    if (m.writeFail ?? mockSchedule.writeFail) throw new Error(m.writeFail ?? mockSchedule.writeFail);
    for (const e of events) mockSchedule.events.set(e.id, e);
    return;
  }
  const uid = await ownerUid();
  await Promise.all(events.map((e) => fs(`/users/${encodeURIComponent(uid)}/events/${encodeURIComponent(e.id)}`, {
    method: "PATCH",
    body: { fields: { id: { stringValue: e.id }, date: { stringValue: e.date }, title: { stringValue: e.title }, description: { stringValue: e.description } } },
  })));
}

/** 刪除事件（不存在也算成功） */
export async function deleteEvents(ids: string[]) {
  if (ids.some((id) => !id.startsWith(LEAVE_EVENT_PREFIX))) throw new Error("只能刪除小幫手自己的請假事件");
  if (isMock()) {
    const m = mockData();
    if (m.writeFail ?? mockSchedule.writeFail) throw new Error(m.writeFail ?? mockSchedule.writeFail);
    for (const id of ids) mockSchedule.events.delete(id);
    return;
  }
  const uid = await ownerUid();
  await Promise.all(ids.map((id) => fs(`/users/${encodeURIComponent(uid)}/events/${encodeURIComponent(id)}`, { method: "DELETE" })));
}

/** 「06:00-14:00」→ {start,end}；「不排班」→ "off"；看不懂 → null */
export function parseAvailability(v: string | undefined): { start: string; end: string } | "off" | null {
  const t = (v ?? "").trim();
  if (t === "不排班") return "off";
  const m = /^([01]\d|2[0-3]):([0-5]\d)\s*[-–~]\s*([01]\d|2[0-3]):([0-5]\d)$/.exec(t);
  return m ? { start: `${m[1]}:${m[2]}`, end: `${m[3]}:${m[4]}` } : null;
}
/** 排班系統的假日＝週六、週日 */
export const isWeekendDate = (date: string) => [0, 6].includes(new Date(date + "T00:00:00Z").getUTCDay());

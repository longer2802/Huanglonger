/** Firestore REST 讀取：用假的 fetch 驗證金鑰簽章、查詢內容與資料解析（不連網路）。 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { generateKeyPairSync, createVerify } from "node:crypto";
import { scheduleEmployees, scheduleShifts, clearScheduleCache, daySchedule, putEvents, deleteEvents } from "../api/_lib/schedule";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const SA = { project_id: "studio-test", client_email: "reader@studio-test.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString() };
const doc = (path: string, fields: Record<string, string>) => ({ name: `projects/studio-test/databases/(default)/documents/${path}`, fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { stringValue: v }])) });
let calls: { url: string; init: any }[] = [];

beforeEach(() => {
  calls = [];
  clearScheduleCache();
  process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify(SA);
  delete process.env.FIREBASE_UID;
  vi.stubGlobal("fetch", async (url: string, init: any) => {
    calls.push({ url, init });
    const ok = (j: unknown) => new Response(JSON.stringify(j), { status: 200 });
    if (url === "https://oauth2.googleapis.com/token") return ok({ access_token: "tok-1", expires_in: 3600 });
    if (url.includes("/documents/users?")) return ok({ documents: [{ name: "projects/studio-test/databases/(default)/documents/users/UID9" }] });
    if (url.includes("/users/UID9/employees")) return ok({ documents: [doc("users/UID9/employees/e2", { name: "佩妤", position: "店長" }), doc("users/UID9/employees/e1", { name: "王小明", position: "煎台" })] });
    if (url.endsWith("/users/UID9:runQuery")) return ok([
      { document: doc("users/UID9/schedules/s1", { employeeId: "e1", employeeName: "王小明", date: "2027-03-01", startTime: "06:00", endTime: "14:00" }) },
      { document: doc("users/UID9/schedules/s2", { employeeId: "e1", date: "2027-03-02", startTime: "壞掉", endTime: "14:00" }) },
      { readTime: "2027-03-01T00:00:00Z" },
    ]);
    if (url.includes("/users/UID9/events/")) return ok({});
    return new Response("{}", { status: 404 });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.FIREBASE_SERVICE_ACCOUNT;
});

describe("Firestore 讀取", () => {
  it("用服務帳戶簽 JWT 換 token（唯讀 datastore 範圍），自動找到排班帳號 uid", async () => {
    const emps = await scheduleEmployees();
    expect(emps.map(({ id, name, position }) => ({ id, name, position }))).toEqual([{ id: "e2", name: "佩妤", position: "店長" }, { id: "e1", name: "王小明", position: "煎台" }].sort((a, b) => a.name.localeCompare(b.name, "zh-Hant")));
    const tok = calls[0];
    const jwt = new URLSearchParams(tok.init.body).get("assertion")!;
    const [h, b, sig] = jwt.split(".");
    expect(createVerify("RSA-SHA256").update(`${h}.${b}`).verify(publicKey, Buffer.from(sig, "base64url"))).toBe(true);
    const claims = JSON.parse(Buffer.from(b, "base64url").toString());
    expect(claims).toMatchObject({ iss: SA.client_email, scope: "https://www.googleapis.com/auth/datastore", aud: "https://oauth2.googleapis.com/token" });
    expect(calls[2].init.headers.Authorization).toBe("Bearer tok-1");
    expect(calls.every((c) => (c.init.method ?? "GET") === "GET" || c.url.endsWith(":runQuery") || c.url.endsWith("/token"))).toBe(true); // 只讀
  });
  it("用日期範圍查班表，略過格式不對的資料；60 秒內重複查詢用快取", async () => {
    const rows = await scheduleShifts("2027-03-01", "2027-03-31");
    expect(rows).toEqual([{ id: "s1", employeeId: "e1", employeeName: "王小明", date: "2027-03-01", startTime: "06:00", endTime: "14:00", notes: "" }]);
    const q = JSON.parse(calls.find((c) => c.url.endsWith(":runQuery"))!.init.body);
    expect(q.structuredQuery.from).toEqual([{ collectionId: "schedules" }]);
    expect(q.structuredQuery.where.compositeFilter.filters.map((f: any) => [f.fieldFilter.op, f.fieldFilter.value.stringValue])).toEqual([["GREATER_THAN_OR_EQUAL", "2027-03-01"], ["LESS_THAN_OR_EQUAL", "2027-03-31"]]);
    const n = calls.length;
    await scheduleShifts("2027-03-01", "2027-03-31");
    expect(calls.length).toBe(n);
  });
  it("有指定 FIREBASE_UID 就直接用；權限不足時給看得懂的錯誤", async () => {
    process.env.FIREBASE_UID = "OTHER";
    vi.stubGlobal("fetch", async (url: string) => url.endsWith("/token") ? new Response(JSON.stringify({ access_token: "t" })) : new Response(JSON.stringify({ error: { message: "denied" } }), { status: 403 }));
    await expect(scheduleEmployees()).rejects.toThrow(/Cloud Datastore 檢視者/);
  });
  it("金鑰格式錯誤時說明要怎麼貼", async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT = "{not json";
    await expect(scheduleEmployees()).rejects.toThrow(/整份貼上/);
  });
});

describe("一天的班", () => {
  const s = (date: string, startTime: string, endTime: string) => ({ id: "x", employeeId: "e1", employeeName: "", date, startTime, endTime, notes: "" });
  it("兩段班取最早開始、最晚結束；跨夜的那段算最晚", () => {
    expect(daySchedule([s("2027-03-02", "16:00", "20:00"), s("2027-03-02", "06:00", "10:00")], "e1", "2027-03-02")).toMatchObject({ start: "06:00", end: "20:00", overnight: false });
    expect(daySchedule([s("2027-03-02", "18:00", "02:00"), s("2027-03-02", "06:00", "10:00")], "e1", "2027-03-02")).toMatchObject({ start: "06:00", end: "02:00", overnight: true });
    expect(daySchedule([s("2027-03-02", "06:00", "10:00")], "e1", "2027-03-03")).toBeNull();
  });
});

describe("Firestore 寫入請假事件", () => {
  it("用固定 id PATCH 到 users/{uid}/events（重複寫是覆蓋），刪除用 DELETE", async () => {
    await putEvents([{ id: "egson-leave-L1-20270315", date: "2027-03-15", title: "王小明 事假", description: "x" }]);
    const w = calls.find((c) => c.init?.method === "PATCH")!;
    expect(w.url).toBe("https://firestore.googleapis.com/v1/projects/studio-test/databases/(default)/documents/users/UID9/events/egson-leave-L1-20270315");
    expect(JSON.parse(w.init.body).fields).toEqual({ id: { stringValue: "egson-leave-L1-20270315" }, date: { stringValue: "2027-03-15" }, title: { stringValue: "王小明 事假" }, description: { stringValue: "x" } });
    await deleteEvents(["egson-leave-L1-20270315"]);
    expect(calls.find((c) => c.init?.method === "DELETE")!.url).toContain("/users/UID9/events/egson-leave-L1-20270315");
  });
  it("只能動小幫手自己的事件；沒有寫入權限時說明要改成「Cloud Datastore 使用者」", async () => {
    await expect(deleteEvents(["holiday-123"])).rejects.toThrow(/只能刪除/);
    await expect(putEvents([{ id: "abc", date: "2027-03-15", title: "", description: "" }])).rejects.toThrow(/只能寫入/);
    process.env.FIREBASE_UID = "UID9";
    vi.stubGlobal("fetch", async (url: string) => url.endsWith("/token") ? new Response(JSON.stringify({ access_token: "t" })) : new Response(JSON.stringify({ error: { message: "denied" } }), { status: 403 }));
    await expect(putEvents([{ id: "egson-leave-L1-20270315", date: "2027-03-15", title: "", description: "" }])).rejects.toThrow(/Cloud Datastore 使用者/);
  });
});

/**
 * 整合測試：跑在本機 Postgres（與 Supabase 相同的資料表與 egson_app 權限）。
 * 需要環境變數 TEST_DATABASE_URL（egson_app 帳號）與 TEST_ADMIN_DATABASE_URL（重設資料用）。
 */
import { describe, it, expect, beforeAll } from "vitest";
import { createHmac } from "node:crypto";
import postgres from "postgres";

const ADMIN = process.env.TEST_ADMIN_DATABASE_URL!;
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.LINE_CHANNEL_ACCESS_TOKEN = "mock";
process.env.LINE_CHANNEL_SECRET = "test-secret";
process.env.EGSON_DEV_AUTH = "1";
process.env.ADMIN_SETUP_CODE = "egson-setup-123";
process.env.VITE_LIFF_ID = "2000000000-abcdefgh";
delete process.env.VERCEL;

const { handleApp, handleWebhook } = await import("../api/_lib/handlers");
const { actions, loadEmployee } = await import("../api/_lib/core");
const { outbox } = await import("../api/_lib/line");

const STORE = { lat: 25.0418, lng: 121.5437 };
async function call(user: string, action: string, input: Record<string, unknown> = {}) {
  const r = await handleApp(new Request("http://localhost/api/app", {
    method: "POST", headers: { Authorization: `Bearer dev:${user}:${user}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action, input }),
  }));
  return (await r.json()) as { ok: boolean; data: any; error?: string; code?: string };
}
async function at(user: string, iso: string, action: string, input: Record<string, unknown>) {
  const emp = await loadEmployee(user);
  return actions[action]({ user: { sub: user, name: user }, emp, now: new Date(iso), origin: "" }, input) as Promise<any>;
}
function webhook(events: unknown[], secret = "test-secret") {
  const body = JSON.stringify({ events });
  const sig = createHmac("sha256", secret).update(body).digest("base64");
  return handleWebhook(new Request("http://localhost/api/webhook", { method: "POST", headers: { "x-line-signature": sig }, body }));
}

let storeId = "", shiftId = "", staffId = "", mgrId = "", typeId = "";

beforeAll(async () => {
  const a = postgres(ADMIN, { max: 1 });
  await a`truncate egson_attendance, egson_leaves, egson_employees, egson_shifts, egson_stores, egson_articles cascade`;
  await a.end();
});

describe("綁定與權限", () => {
  it("老闆用設定碼綁定；設定碼只能用一次", async () => {
    expect((await call("Uowner", "register", { name: "黃老闆", code: "wrong" })).ok).toBe(false);
    const r = await call("Uowner", "register", { name: "黃老闆", code: "egson-setup-123" });
    expect(r.ok).toBe(true);
    expect(r.data.employee.role).toBe("owner");
    expect(r.data.employee.status).toBe("active");
    const r2 = await call("Uhack", "register", { name: "駭客", code: "egson-setup-123" });
    expect(r2.ok).toBe(false);
  });
  it("員工綁定後要等開通，不能打卡；未綁定不能用後台", async () => {
    const r = await call("Ustaff", "register", { name: "王小明", phone: "0912345678" });
    expect(r.data.employee.status).toBe("pending");
    staffId = r.data.employee.id;
    expect((await call("Ustaff", "checkIn", { kind: "in", ...STORE, accuracy: 10 })).code).toBe("pending");
    expect((await call("Unobody", "listEmployees")).code).toBe("not_registered");
    expect((await call("Ustaff", "listEmployees")).ok).toBe(false);
    expect((await call("Ustaff", "register", { name: "再一次" })).ok).toBe(false);
  });
  it("沒有 token 或 token 錯誤會被擋", async () => {
    const r = await handleApp(new Request("http://localhost/api/app", { method: "POST", body: "{}" }));
    expect(r.status).toBe(401);
    const r2 = await handleApp(new Request("http://localhost/api/app", { method: "POST", headers: { Authorization: "Bearer fake" }, body: "{}" }));
    expect(r2.status).toBe(401);
  });
});

describe("店面、班別、開通", () => {
  it("老闆建立店面與固定班別，開通員工並通知", async () => {
    const s = await call("Uowner", "saveStore", { name: "艾格森總店", address: "台北市", ...STORE, radius_m: 80 });
    expect(s.ok).toBe(true);
    storeId = s.data.id;
    const h = await call("Uowner", "saveShift", { store_id: storeId, name: "早班", start_time: "10:00", end_time: "19:00", grace_min: 5 });
    expect(h.ok).toBe(true);
    shiftId = h.data.id;
    outbox.length = 0;
    const u = await call("Uowner", "updateEmployee", { id: staffId, status: "active", store_id: storeId, shift_id: shiftId });
    expect(u.ok).toBe(true);
    expect(u.data.notified).toBe(true);
    expect(outbox[0].to).toBe("Ustaff");
  });
  it("小妤綁定後由老闆設為店長；店長不能改權限", async () => {
    const r = await call("Umgr", "register", { name: "小妤" });
    mgrId = r.data.employee.id;
    await call("Uowner", "updateEmployee", { id: mgrId, status: "active", role: "manager", store_id: storeId });
    expect((await loadEmployee("Umgr"))!.role).toBe("manager");
    const bad = await call("Umgr", "updateEmployee", { id: staffId, role: "manager" });
    expect(bad.ok).toBe(false);
    const own = await call("Umgr", "updateEmployee", { id: (await loadEmployee("Uowner"))!.id, status: "inactive" });
    expect(own.ok).toBe(false);
  });
});

describe("打卡", () => {
  it("離店太遠、定位不準都不能打卡", async () => {
    const far = await call("Ustaff", "checkIn", { kind: "in", lat: STORE.lat + 0.01, lng: STORE.lng, accuracy: 10 });
    expect(far.code).toBe("too_far");
    const blur = await call("Ustaff", "checkIn", { kind: "in", ...STORE, accuracy: 500 });
    expect(blur.code).toBe("low_accuracy");
    const noIn = await call("Ustaff", "checkIn", { kind: "out", ...STORE, accuracy: 10 });
    expect(noIn.code).toBe("no_in");
  });
  it("上班遲到判定、重複打卡、下班早退判定（台灣時間）", async () => {
    // 2027-01-04 10:07 台灣時間 = 02:07Z，寬限 5 分鐘 → 遲到
    const a = await at("Ustaff", "2027-01-04T02:07:00Z", "checkIn", { kind: "in", lat: STORE.lat + 0.0005, lng: STORE.lng, accuracy: 15 });
    expect(a.flag).toBe("late");
    expect(a.time).toBe("10:07");
    expect(a.record.work_date).toBe("2027-01-04");
    await expect(at("Ustaff", "2027-01-04T03:00:00Z", "checkIn", { kind: "in", ...STORE, accuracy: 10 })).rejects.toThrow(/已經打過上班卡/);
    const b = await at("Ustaff", "2027-01-04T10:30:00Z", "checkIn", { kind: "out", ...STORE, accuracy: 10 }); // 18:30
    expect(b.flag).toBe("early");
    await expect(at("Ustaff", "2027-01-04T11:30:00Z", "checkIn", { kind: "out", ...STORE, accuracy: 10 })).rejects.toThrow(/已經在 18:30 打過下班卡/);
    const c = await at("Ustaff", "2027-01-05T01:58:00Z", "checkIn", { kind: "in", ...STORE, accuracy: 10 }); // 9:58
    expect(c.flag).toBe("ok");
    const d = await at("Ustaff", "2027-01-05T11:05:00Z", "checkIn", { kind: "out", ...STORE, accuracy: 10 }); // 19:05
    expect(d.flag).toBe("ok");
  });
  it("台灣時間午夜前後算對日期", async () => {
    const r = await at("Umgr", "2027-01-06T16:30:00Z", "checkIn", { kind: "in", ...STORE, accuracy: 10 }); // 1/7 00:30
    expect(r.record.work_date).toBe("2027-01-07");
  });
  it("店長補登要寫原因", async () => {
    expect((await call("Umgr", "addManualAttendance", { employee_id: staffId, kind: "in", date: "2026-12-28", time: "10:00" })).ok).toBe(false);
    expect((await call("Umgr", "addManualAttendance", { employee_id: staffId, kind: "in", date: "2030-01-01", time: "10:00", note: "x" })).error).toMatch(/未來/);
    const r = await call("Umgr", "addManualAttendance", { employee_id: staffId, kind: "in", date: "2026-12-28", time: "10:00", note: "手機沒電" });
    expect(r.ok).toBe(true);
    expect(r.data.flag).toBe("manual");
  });
});

describe("請假", () => {
  it("不足 7 天不能自己申請，要找店長", async () => {
    const me = await call("Ustaff", "me");
    typeId = me.data.leaveTypes.find((t: any) => t.name === "事假").id;
    const r = await at("Ustaff", "2027-01-04T02:00:00Z", "applyLeave", { type_id: typeId, start_date: "2027-01-10", end_date: "2027-01-10", reason: "家裡有事" })
      .catch((e) => e);
    expect(r.code).toBe("too_late");
    expect(r.message).toMatch(/提前 7 天/);
  });
  it("提前 7 天申請成功，通知店長（含核准按鈕）", async () => {
    outbox.length = 0;
    const r = await at("Ustaff", "2027-01-04T02:00:00Z", "applyLeave", { type_id: typeId, start_date: "2027-01-11", end_date: "2027-01-12", reason: "回老家" });
    expect(r.leave.status).toBe("pending");
    expect(r.notified.sent).toBe(1);
    expect(outbox[0].to).toBe("Umgr");
    expect(JSON.stringify(outbox[0].messages)).toContain(`leave=approve&id=${r.leave.id}`);
    const dup = await at("Ustaff", "2027-01-04T02:00:00Z", "applyLeave", { type_id: typeId, start_date: "2027-01-12", end_date: "2027-01-13", reason: "" }).catch((e) => e);
    expect(dup.message).toMatch(/重疊/);
  });
  it("webhook：簽章錯誤擋下；員工按核准無效；店長按核准成功並通知員工；重複按會提示", async () => {
    const [pending] = (await call("Umgr", "listLeaves", { status: "pending" })).data;
    const pb = (uid: string, d: string) => ({ type: "postback", replyToken: "rt-" + uid, source: { userId: uid }, postback: { data: `leave=${d}&id=${pending.id}` } });
    expect((await webhook([pb("Umgr", "approve")], "wrong-secret")).status).toBe(401);
    outbox.length = 0;
    await webhook([pb("Ustaff", "approve")]);
    expect(JSON.stringify(outbox)).toContain("只有店長或老闆");
    outbox.length = 0;
    expect((await webhook([pb("Umgr", "approve")])).status).toBe(200);
    expect(outbox.find((o) => o.kind === "push")!.to).toBe("Ustaff");
    expect(JSON.stringify(outbox)).toContain("已核准");
    outbox.length = 0;
    await webhook([pb("Uowner", "reject")]);
    expect(JSON.stringify(outbox)).toContain("已核准（小妤）");
  });
  it("店長代登記臨時假（標記臨時、直接核准）", async () => {
    const sick = (await call("Umgr", "me")).data.leaveTypes.find((t: any) => t.name === "病假").id;
    const noReason = await at("Umgr", "2027-01-04T02:00:00Z", "createLeaveFor", { employee_id: staffId, type_id: sick, start_date: "2027-01-05", end_date: "2027-01-05" }).catch((e) => e);
    expect(noReason.message).toMatch(/原因/);
    const r = await at("Umgr", "2027-01-04T02:00:00Z", "createLeaveFor", { employee_id: staffId, type_id: sick, start_date: "2027-01-06", end_date: "2027-01-06", start_time: "10:00", end_time: "14:00", reason: "發燒看醫生" });
    expect(r.leave.urgent).toBe(true);
    expect(r.leave.status).toBe("approved");
  });
  it("員工可取消還沒開始的假", async () => {
    const r = await at("Ustaff", "2027-01-04T02:00:00Z", "applyLeave", { type_id: typeId, start_date: "2027-02-01", end_date: "2027-02-01", reason: "" });
    expect((await call("Ustaff", "cancelLeave", { id: r.leave.id })).ok).toBe(true);
    const mine = (await call("Ustaff", "myLeaves")).data;
    expect(mine.find((l: any) => l.id === r.leave.id).status).toBe("cancelled");
    expect((await call("Umgr", "cancelLeave", { id: r.leave.id })).ok).toBe(false);
  });
});

describe("報表、制度文章、webhook 其他事件", () => {
  it("月報表含打卡與核准的假", async () => {
    const r = await call("Umgr", "report", { month: "2027-01" });
    expect(r.ok).toBe(true);
    expect(r.data.records.filter((x: any) => x.employee_id === staffId).length).toBe(4);
    expect(r.data.leaves.length).toBe(2);
    expect((await call("Ustaff", "report", { month: "2027-01" })).ok).toBe(false);
  });
  it("制度文章：店長發布，員工只看到已發布的", async () => {
    await call("Umgr", "saveArticle", { category: "rules", title: "請假規定", body: "請假需提前 7 天。\n<script>alert(1)</script>", published: true });
    await call("Umgr", "saveArticle", { category: "rules", title: "草稿", body: "", published: false });
    const list = (await call("Ustaff", "listArticles", { category: "rules" })).data;
    expect(list.map((a: any) => a.title)).toEqual(["請假規定"]);
    expect((await call("Ustaff", "saveArticle", { category: "rules", title: "x" })).ok).toBe(false);
  });
  it("follow 事件回歡迎訊息；一般聊天不自動回覆", async () => {
    outbox.length = 0;
    await webhook([{ type: "follow", replyToken: "r1", source: { userId: "Unew" } }]);
    expect(JSON.stringify(outbox[0].messages)).toContain("員工綁定");
    outbox.length = 0;
    await webhook([{ type: "message", replyToken: "r2", source: { userId: "Ustaff" }, message: { type: "text", text: "店長今天幾點到？" } }]);
    expect(outbox.length).toBe(0);
    await webhook([{ type: "message", replyToken: "r3", source: { userId: "Ustaff" }, message: { type: "text", text: "打卡" } }]);
    expect(JSON.stringify(outbox)).toContain("https://liff.line.me/2000000000-abcdefgh/checkin");
  });
});

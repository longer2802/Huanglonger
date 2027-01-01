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
const { mockSchedule, clearScheduleCache } = await import("../api/_lib/schedule");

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
  await a`delete from egson_settings where key in ('closures', 'business_hours')`;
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
  it("月報表：每位夥伴每天的工時、加班、缺卡與合計；補登跨夜下班卡會算到隔天", async () => {
    // 1/8 10:00 上班、19:50 下班（晚走 50 分 → 加班 1 小時）；1/11 只有上班卡（缺下班卡）
    await at("Ustaff", "2027-01-08T02:00:00Z", "checkIn", { kind: "in", ...STORE, accuracy: 10 });
    await at("Ustaff", "2027-01-08T11:50:00Z", "checkIn", { kind: "out", ...STORE, accuracy: 10 });
    await at("Ustaff", "2027-01-11T02:00:00Z", "checkIn", { kind: "in", ...STORE, accuracy: 10 });
    const r = await at("Umgr", "2027-02-01T04:00:00Z", "report", { month: "2027-01" });
    const sm = r.summary.find((x: any) => x.employee_id === staffId);
    const day = (d: string) => sm.days.find((x: any) => x.date === d);
    expect(day("2027-01-04")).toMatchObject({ in: "10:07", out: "18:30", worked_min: 503, ot_hours: 0, in_flag: "late", out_flag: "early" });
    expect(day("2027-01-05")).toMatchObject({ worked_min: 547, ot_min: 5, ot_hours: 0 });
    expect(day("2027-01-08")).toMatchObject({ worked_min: 590, ot_min: 50, ot_hours: 1 });
    expect(day("2027-01-11")).toMatchObject({ missing: "out", worked_min: 0 });
    expect(sm.total).toMatchObject({ days: 4, worked_min: 503 + 547 + 590, ot_hours: 1, missing: 1 });
    expect(r.rule).toEqual({ ot_threshold_min: 20, ot_unit_min: 30 });
    // 店長補登 1/11 的下班卡 19:30 → 工時 9:30、加班 0.5 小時（晚走 30 分）
    await at("Umgr", "2027-02-01T04:00:00Z", "addManualAttendance", { employee_id: staffId, kind: "out", date: "2027-01-11", time: "19:30", note: "忘記打卡，店長確認" });
    const r2 = await at("Umgr", "2027-02-01T04:00:00Z", "report", { month: "2027-01" });
    const d11 = r2.summary.find((x: any) => x.employee_id === staffId).days.find((x: any) => x.date === "2027-01-11");
    expect(d11).toMatchObject({ missing: null, worked_min: 570, ot_hours: 0.5, out_flag: "manual" });
    expect(d11.notes[0]).toContain("忘記打卡，店長確認");
  });
  it("打卡異常：依營業時間判斷太早、太晚、工時過長；店長修正時間或確認沒問題；員工看得到每天時數與總時數", async () => {
    expect((await call("Ustaff", "saveBusinessHours", { open: "09:00", close: "20:00" })).ok).toBe(false); // 員工不能設
    expect((await call("Umgr", "saveBusinessHours", { open: "09:00", close: "09:00" })).error).toMatch(/不能一樣/);
    expect((await call("Umgr", "saveBusinessHours", { open: "09:00", close: "20:00", margin_min: 60, max_work_min: 720 })).data).toEqual({ open: "09:00", close: "20:00", margin_min: 60, max_work_min: 720 });
    // 11/3 07:30 上班（開店前 90 分，太早）、23:10 下班（打烊後 190 分，太晚；工時 15:40 超過 12 小時）
    // 11/4 正常 09:30–18:00（直接寫進資料庫，模擬當天實際打卡）
    const adm = postgres(ADMIN, { max: 1 });
    for (const [kind, iso, wd] of [["in", "2026-11-02T23:30:00Z", "2026-11-03"], ["out", "2026-11-03T15:10:00Z", "2026-11-03"], ["in", "2026-11-04T01:30:00Z", "2026-11-04"], ["out", "2026-11-04T10:00:00Z", "2026-11-04"]])
      await adm`insert into egson_attendance (employee_id, store_id, kind, at, work_date, flag, created_by) values (${staffId}, ${storeId}, ${kind}, ${iso}, ${wd}, 'ok', ${staffId})`;
    await adm.end();
    const rep1 = await at("Umgr", "2026-12-01T04:00:00Z", "report", { month: "2026-11" });
    expect(rep1.biz).toMatchObject({ open: "09:00", close: "20:00" });
    const sm = rep1.summary.find((x: any) => x.employee_id === staffId);
    const d3 = sm.days.find((x: any) => x.date === "2026-11-03");
    expect(d3.anomalies).toEqual([
      "上班卡 07:30 太早（營業 09:00–20:00，開店前 60 分內才正常）",
      "下班卡 23:10 太晚（營業 09:00–20:00，打烊後 60 分內才正常）",
      "單日工時 15:40 超過 12 小時",
    ]);
    expect(sm.days.find((x: any) => x.date === "2026-11-04").anomalies).toEqual([]);
    expect(sm.total.anomalies).toBe(1);
    // 店長把下班卡改成 19:10（要寫原因；員工不能改）
    expect((await call("Ustaff", "correctAttendance", { id: d3.out_id, time: "19:10", note: "x" })).ok).toBe(false);
    expect((await call("Umgr", "correctAttendance", { id: d3.out_id, time: "19:10" })).ok).toBe(false);
    const fx = await at("Umgr", "2026-12-01T04:00:00Z", "correctAttendance", { id: d3.out_id, time: "19:10", note: "忘了打卡，實際 19:10 下班" });
    expect(fx).toMatchObject({ time: "19:10", flag: "manual", note: "修正 23:10→19:10：忘了打卡，實際 19:10 下班" });
    const rep2 = await at("Umgr", "2026-12-01T04:00:00Z", "report", { month: "2026-11" });
    const d3b = rep2.summary.find((x: any) => x.employee_id === staffId).days.find((x: any) => x.date === "2026-11-03");
    expect(d3b).toMatchObject({ out: "19:10", worked_min: 700, anomalies: ["上班卡 07:30 太早（營業 09:00–20:00，開店前 60 分內才正常）"], checked: null });
    // 上班太早其實是來備料 → 店長確認沒問題
    expect((await call("Ustaff", "confirmAttendance", { employee_id: staffId, date: "2026-11-03" })).ok).toBe(false);
    await at("Umgr", "2026-12-01T04:00:00Z", "confirmAttendance", { employee_id: staffId, date: "2026-11-03", note: "提早來備料" });
    const rep3 = await at("Umgr", "2026-12-01T04:00:00Z", "report", { month: "2026-11" });
    const sm3 = rep3.summary.find((x: any) => x.employee_id === staffId);
    expect(sm3.days.find((x: any) => x.date === "2026-11-03").checked).toEqual({ by: "小妤", note: "提早來備料" });
    expect(sm3.total.anomalies).toBe(0);
    // 員工自己的紀錄：每天時數、本月總時數、異常
    const mine = await at("Ustaff", "2026-12-01T04:00:00Z", "myAttendance", { month: "2026-11" });
    expect(mine.total).toEqual({ days: 2, worked_min: 700 + 510, anomalies: 0 });
    expect(mine.days.map((x: any) => [x.date, x.worked_min, x.checked])).toEqual([["2026-11-04", 510, false], ["2026-11-03", 700, true]]);
    await at("Umgr", "2026-12-01T04:00:00Z", "confirmAttendance", { employee_id: staffId, date: "2026-11-03", undo: true });
    expect((await at("Ustaff", "2026-12-01T04:00:00Z", "myAttendance", { month: "2026-11" })).total.anomalies).toBe(1);
    // 清除營業時間 → 只判斷缺卡和工時上限
    await call("Umgr", "saveBusinessHours", { open: "" });
    const rep4 = await at("Umgr", "2026-12-01T04:00:00Z", "report", { month: "2026-11" });
    expect(rep4.summary.find((x: any) => x.employee_id === staffId).total.anomalies).toBe(0);
  });
  it("制度文章：店長發布，員工只看到已發布的", async () => {
    await call("Umgr", "saveArticle", { category: "rules", title: "請假規定", body: "請假需提前 7 天。\n<script>alert(1)</script>", published: true });
    await call("Umgr", "saveArticle", { category: "rules", title: "草稿", body: "", published: false });
    const list = (await call("Ustaff", "listArticles", { category: "rules" })).data;
    expect(list.map((a: any) => a.title)).toEqual(["請假規定"]);
    expect((await call("Ustaff", "saveArticle", { category: "rules", title: "x" })).ok).toBe(false);
  });
  it("文章圖片：店長上傳、排序、刪除；員工用限時簽名網址看圖；擋假圖與超大檔", async () => {
    const { handleImg } = await import("../api/_lib/img");
    const art = (await call("Umgr", "saveArticle", { category: "rewards", title: "本月獎金", body: "", published: true })).data;
    // 最小的合法 JPEG 開頭（伺服器只檢查檔頭格式）
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7), Buffer.from([0xff, 0xd9])]);
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50, 1)]);
    const up = (user: string, data: Buffer | string, extra = {}) =>
      call(user, "uploadArticleImage", { article_id: art.id, data: typeof data === "string" ? data : data.toString("base64"), w: 1440, h: 2000, ...extra });
    expect((await up("Ustaff", jpg)).ok).toBe(false); // 員工不能上傳
    expect((await up("Umgr", Buffer.from("<html><script>alert(1)</script></html>"))).error).toContain("只支援");
    expect((await up("Umgr", "不是base64")).ok).toBe(false);
    expect((await up("Umgr", Buffer.concat([jpg, Buffer.alloc(1024 * 1024)]))).ok).toBe(false); // 超過 1 MB
    const i1 = (await up("Umgr", jpg)).data, i2 = (await up("Umgr", png, { w: 800, h: 600 })).data;
    expect(i1.url).toMatch(/^\/api\/img\?id=.+&e=\d+&s=.{32}$/);
    // 員工看到的順序 = 上傳順序；店長調換後順序跟著變
    let list = (await call("Ustaff", "listArticles", { category: "rewards" })).data;
    expect(list[0].images.map((i: any) => i.id)).toEqual([i1.id, i2.id]);
    await call("Umgr", "saveArticle", { id: art.id, category: "rewards", title: "本月獎金", body: "備註文字", published: true, image_order: [i2.id, i1.id] });
    list = (await call("Ustaff", "listArticles", { category: "rewards" })).data;
    expect(list[0].images.map((i: any) => i.id)).toEqual([i2.id, i1.id]);
    expect(list[0].images[0]).toMatchObject({ w: 800, h: 600 });
    expect(list[0].body).toBe("備註文字");
    // 簽名網址：正確可讀、格式由伺服器判斷；竄改或過期會被擋
    const ok = await handleImg(new Request("http://localhost" + list[0].images[1].url));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await ok.arrayBuffer()).equals(jpg)).toBe(true);
    const forged = list[0].images[1].url.replace(/s=.{4}/, "s=AAAA");
    expect((await handleImg(new Request("http://localhost" + forged))).status).toBe(403);
    const other = list[0].images[1].url.replace(i1.id, i2.id);
    expect((await handleImg(new Request("http://localhost" + other))).status).toBe(403);
    const expired = `/api/img?id=${i1.id}&e=1000&s=${"A".repeat(32)}`;
    expect((await handleImg(new Request("http://localhost" + expired))).status).toBe(403);
    // 一般操作仍限制 64 KB，上傳圖片才放寬
    expect((await call("Umgr", "saveArticle", { category: "rules", title: "x", body: "x".repeat(70000) })).ok).toBe(false);
    // 刪圖片、刪文章會連圖片一起刪
    expect((await call("Umgr", "deleteArticleImage", { id: i2.id })).ok).toBe(true);
    list = (await call("Ustaff", "listArticles", { category: "rewards" })).data;
    expect(list[0].images.length).toBe(1);
    await call("Umgr", "deleteArticle", { id: art.id });
    expect((await handleImg(new Request("http://localhost" + list[0].images[0].url))).status).toBe(404);
  });
  it("艾格森の小約定：選單回多頁訊息（每篇一頁、第一張圖當封面），只給已開通的夥伴；可調整順序", async () => {
    const { richMenuBody } = await import("../api/_lib/richmenu");
    const cell = richMenuBody().areas.find((a: any) => a.action.label === "艾格森の小約定")!;
    expect(cell.action).toMatchObject({ type: "postback", data: "menu=rules", displayText: "艾格森の小約定" });
    const sop = (await call("Umgr", "saveArticle", { category: "rules", title: "產品 SOP", body: "\n蛋餅煎法與出餐順序\n第二行", published: true })).data;
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100, 3)]);
    const img = (await call("Umgr", "uploadArticleImage", { article_id: sop.id, data: jpg.toString("base64"), w: 1440, h: 1080 })).data;
    const list0 = (await call("Umgr", "listArticles", { category: "rules", all: true })).data;
    // 把 SOP 移到第一個
    const ids = [sop.id, ...list0.filter((a: any) => a.id !== sop.id).map((a: any) => a.id)];
    expect((await call("Ustaff", "reorderArticles", { ids })).ok).toBe(false);
    expect((await call("Umgr", "reorderArticles", { ids })).ok).toBe(true);
    outbox.length = 0;
    await webhook([{ type: "postback", replyToken: "rp", source: { userId: "Ustaff" }, postback: { data: "menu=rules" } }]);
    const msg = outbox[0].messages[0] as any;
    expect(msg.type).toBe("flex");
    const all = msg.contents.contents;
    // 第 1、2 頁固定是文化、規範圖，接著文章，最後 7 個工作站
    expect(all[0].hero.url).toBe("http://localhost/rules/culture.jpg?v=2");
    expect(all[1].hero.url).toBe("http://localhost/rules/norms.jpg?v=2");
    expect(all[1].footer.contents[0].action.label).toBe("我們的規範・看大圖");
    const pages = all.slice(2, -7), sopPages = all.slice(-7);
    expect(sopPages[0].hero.url).toContain("/sop/s1.jpg");
    expect(sopPages[0].hero.action.uri).toBe("https://liff.line.me/2000000000-abcdefgh/sop?s=1");
    expect(pages.map((b: any) => b.body.contents[1].text)).toEqual(["產品 SOP", "請假規定"]); // 草稿不出現
    expect(pages[0].hero.url).toContain(`/api/img?id=${img.id}`);
    expect(pages[0].body.contents[2].text).toBe("蛋餅煎法與出餐順序"); // 備註第一行當說明
    expect(pages[0].footer.contents[0].action.uri).toBe(`https://liff.line.me/2000000000-abcdefgh/rules?id=${sop.id}`);
    expect(pages[1].hero.type).toBe("box"); // 沒圖的用品牌色封面
    // 封面網址 LINE 抓得到（簽名有效）
    const { handleImg } = await import("../api/_lib/img");
    expect((await handleImg(new Request(pages[0].hero.url))).status).toBe(200);
    // 打字也可以；沒開通的人只會收到綁定提示
    outbox.length = 0;
    await webhook([{ type: "message", replyToken: "rq", source: { userId: "Ustaff" }, message: { type: "text", text: "小約定" } }]);
    expect((outbox[0].messages[0] as any).type).toBe("flex");
    outbox.length = 0;
    await webhook([{ type: "postback", replyToken: "rr", source: { userId: "Ustranger" }, postback: { data: "menu=rules" } }]);
    expect(JSON.stringify(outbox[0].messages)).toContain("夥伴專屬");
    expect(JSON.stringify(outbox[0].messages)).not.toContain("產品 SOP");
  });
  it("工作站 SOP：打字回 7 個工作站重點圖（由簡單到困難），點了進學習進度；只給已開通的夥伴", async () => {
    outbox.length = 0;
    await webhook([{ type: "message", replyToken: "s1", source: { userId: "Ustaff" }, message: { type: "text", text: "sop" } }]);
    const msg = outbox[0].messages[0] as any;
    const st = msg.contents.contents;
    expect(st.length).toBe(7);
    expect(msg.altText).toBe("工作站 SOP：飲料調製區、吐司及厚片區、蛋餅備料區、分單及包裝區、櫃檯區、副煎台區、主煎台區");
    expect(st[0].hero.url).toBe("http://localhost/sop/s1.jpg?v=3");
    expect(st[6].footer.contents[0].action).toMatchObject({ label: "第七站・進入學習進度", uri: "https://liff.line.me/2000000000-abcdefgh/sop?s=7" });
    outbox.length = 0;
    await webhook([{ type: "postback", replyToken: "s2", source: { userId: "Ustaff" }, postback: { data: "menu=sop" } }]);
    expect((outbox[0].messages[0] as any).contents.contents.length).toBe(7);
    outbox.length = 0;
    await webhook([{ type: "postback", replyToken: "s3", source: { userId: "Ustranger" }, postback: { data: "menu=sop" } }]);
    expect(JSON.stringify(outbox[0].messages)).toContain("夥伴專屬");
    expect(JSON.stringify(outbox[0].messages)).not.toContain("櫃檯區");
  });
  it("學習進度：夥伴自評並送出認證，店長核准升熟手、退回要寫原因，熟手才能申請教練", async () => {
    // 自評（不合法的序號、值會被丟掉）
    const sv = (await call("Ustaff", "saveTraining", { station: "drink", checks: { 0: 2, 1: 2, 2: 1, 99: 2, 3: 7 }, days: 3, note: "封口還不熟" })).data;
    expect(sv).toMatchObject({ checks: { 0: 2, 1: 2, 2: 1 }, done: 2, practicing: 1, total: 24 });
    expect((await call("Ustaff", "saveTraining", { station: "nope", checks: {} })).error).toMatch(/工作站不正確/);
    expect((await call("Ustaff", "submitTraining", { station: "toast", level: "skilled" })).error).toMatch(/先在清單上勾選/);
    expect((await call("Ustaff", "submitTraining", { station: "drink", level: "coach" })).error).toMatch(/要先通過熟手/);
    outbox.length = 0;
    const sub = (await call("Ustaff", "submitTraining", { station: "drink", level: "skilled" })).data;
    expect(sub.review.status).toBe("pending");
    expect(JSON.stringify(outbox)).toContain("申請「飲料調製區」熟手認證");
    expect(JSON.stringify(outbox)).toContain("會了 2/24 項、練習中 1 項・已實習 3 天");
    expect((await call("Ustaff", "submitTraining", { station: "drink", level: "skilled" })).error).toMatch(/已經有一筆申請/);
    expect((await call("Ustaff", "trainingAdmin")).ok).toBe(false); // 員工看不到後台
    const adm = (await call("Umgr", "trainingAdmin")).data;
    const p = adm.pending.find((x: any) => x.id === sub.review.id);
    expect(p).toMatchObject({ station_name: "飲料調製區", done: 2, total: 24, days: 3, note: "封口還不熟" });
    expect(p.todo.length).toBe(22);
    expect((await call("Umgr", "me")).data.pending.training).toBe(1);
    // 退回要寫原因
    expect((await call("Umgr", "reviewTraining", { id: sub.review.id, decision: "return" })).error).toMatch(/需要加強/);
    outbox.length = 0;
    expect((await call("Umgr", "reviewTraining", { id: sub.review.id, decision: "return", note: "封口要再練" })).data.status).toBe("returned");
    expect(JSON.stringify(outbox)).toContain("需要加強：封口要再練");
    let mine = (await call("Ustaff", "trainingMine")).data;
    expect(mine.map((x: any) => x.station)).toEqual(["drink", "toast", "egg", "pack", "counter", "sub", "main"]);
    expect(mine[0]).toMatchObject({ level: "learner", days: 3, last: { status: "returned", review_note: "封口要再練" } });
    // 再送一次 → 核准 → 熟手；之後可以申請教練
    const sub2 = (await call("Ustaff", "submitTraining", { station: "drink", level: "skilled" })).data;
    outbox.length = 0;
    await call("Umgr", "reviewTraining", { id: sub2.review.id, decision: "approve", note: "做得很好" });
    expect(JSON.stringify(outbox)).toContain("恭喜！你通過「飲料調製區」熟手認證");
    expect((await call("Umgr", "reviewTraining", { id: sub2.review.id, decision: "approve" })).error).toMatch(/已經審核過/);
    mine = (await call("Ustaff", "trainingMine")).data;
    expect(mine[0].level).toBe("skilled");
    expect((await call("Ustaff", "submitTraining", { station: "drink", level: "skilled" })).error).toMatch(/已經是熟手/);
    const sub3 = (await call("Ustaff", "submitTraining", { station: "drink", level: "coach" })).data;
    // 取消申請
    expect((await call("Umgr", "cancelTraining", { id: sub3.review.id })).ok).toBe(false); // 只能取消自己的
    expect((await call("Ustaff", "cancelTraining", { id: sub3.review.id })).ok).toBe(true);
    const ov = (await call("Umgr", "trainingAdmin")).data;
    const row = ov.people.find((x: any) => x.name === "王小明");
    expect(row.stations[0]).toMatchObject({ station: "drink", level: "skilled", done: 2, pending: false });
    expect(ov.recent.length).toBe(2);
  });
  it("獎勵活動：選單也回多頁訊息，卡片連到獎勵活動頁；沒內容時回提示", async () => {
    const { richMenuBody } = await import("../api/_lib/richmenu");
    const cell = richMenuBody().areas.find((a: any) => a.action.label === "獎勵活動")!;
    expect(cell.action).toMatchObject({ type: "postback", data: "menu=rewards", displayText: "獎勵活動" });
    outbox.length = 0;
    await webhook([{ type: "postback", replyToken: "rw0", source: { userId: "Ustaff" }, postback: { data: "menu=rewards" } }]);
    expect(JSON.stringify(outbox[0].messages)).toContain("還沒有發布「獎勵活動」");
    const bonus = (await call("Umgr", "saveArticle", { category: "rewards", title: "一月業績獎金", body: "達標每人 1000 元", published: true })).data;
    outbox.length = 0;
    await webhook([{ type: "message", replyToken: "rw1", source: { userId: "Ustaff" }, message: { type: "text", text: "獎勵活動" } }]);
    const msg = outbox[0].messages[0] as any;
    expect(msg.type).toBe("flex");
    const pages = msg.contents.contents;
    expect(pages.map((b: any) => b.body.contents[1].text)).toEqual(["一月業績獎金"]);
    expect(pages[0].body.contents[0].text).toBe("獎勵活動・1");
    expect(pages[0].footer.contents[0].action.uri).toBe(`https://liff.line.me/2000000000-abcdefgh/rewards?id=${bonus.id}`);
    expect(JSON.stringify(pages)).not.toContain("產品 SOP"); // 不會混到小約定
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

describe("排班表（Firebase schedule-shift）", () => {
  // 2027 年 3 月：小明在排班表的 id 是 fb-ming
  const sh = (id: string, employeeId: string, date: string, startTime: string, endTime: string) => ({ id, employeeId, employeeName: "", date, startTime, endTime, notes: "" });
  beforeAll(() => {
    process.env.FIREBASE_SERVICE_ACCOUNT = "mock";
    mockSchedule.employees = [{ id: "fb-ming", name: "王小明", position: "煎台" }, { id: "fb-yu", name: "佩妤", position: "店長" }];
    mockSchedule.shifts = [
      sh("a", "fb-ming", "2027-03-01", "06:00", "14:00"),
      sh("b1", "fb-ming", "2027-03-02", "06:00", "10:00"), sh("b2", "fb-ming", "2027-03-02", "16:00", "20:00"),
      sh("c", "fb-ming", "2027-03-03", "06:00", "14:00"),
      sh("d", "fb-ming", "2027-03-05", "06:00", "14:00"),
      sh("e1", "fb-ming", "2027-03-15", "06:00", "14:00"), sh("e2", "fb-ming", "2027-03-16", "06:00", "14:00"),
      sh("y", "fb-yu", "2027-03-04", "06:00", "14:00"),
      sh("bad", "fb-ming", "2027-03-20", "6點", "14:00"),
    ];
  });
  it("店長看得到排班表員工，把夥伴對應過去；同一位不能對應兩個人", async () => {
    const st = await call("Umgr", "scheduleStatus");
    expect(st.data).toMatchObject({ configured: true, ok: true });
    expect(st.data.employees.map((x: any) => x.id)).toEqual(["fb-ming", "fb-yu"]);
    expect((await call("Umgr", "updateEmployee", { id: staffId, schedule_emp_id: "fb-ming" })).ok).toBe(true);
    const dup = await call("Uowner", "updateEmployee", { id: mgrId, schedule_emp_id: "fb-ming" });
    expect(dup.error).toMatch(/已經對應給「王小明」/);
    expect((await call("Ustaff", "scheduleStatus")).ok).toBe(false);
  });
  it("團隊管理：店長只讀看到排班系統夥伴的平日／假日時間；打卡異常依個人工作時間判斷", async () => {
    mockSchedule.employees = [
      { id: "fb-ming", name: "王小明", position: "煎台", weekday: "06:00-14:00", weekend: "不排班", preferences: "週三要接小孩", color: "#2EA8CC", shape: "circle" },
      { id: "fb-yu", name: "佩妤", position: "店長", weekday: "6點到2點", weekend: "06:00-13:00" },
    ];
    expect((await call("Ustaff", "teamView")).ok).toBe(false); // 員工看不到
    const tv = (await call("Umgr", "teamView")).data;
    expect(tv).toMatchObject({ configured: true, ok: true });
    expect(tv.members[0]).toMatchObject({ name: "王小明", weekday: "06:00-14:00", weekend: "不排班", weekday_ok: true, weekend_ok: true, linked: "王小明", preferences: "週三要接小孩" });
    expect(tv.members[1]).toMatchObject({ name: "佩妤", weekday_ok: false, linked: null });
    expect(JSON.stringify(tv)).not.toMatch(/hourlyWage|birth/);
    // 10/5（一）04:30 上班太早；10/10（六）團隊管理假日不排班卻有打卡
    const adm = postgres(ADMIN, { max: 1 });
    for (const [kind, iso, wd] of [["in", "2026-10-04T20:30:00Z", "2026-10-05"], ["out", "2026-10-05T05:50:00Z", "2026-10-05"], ["in", "2026-10-09T23:00:00Z", "2026-10-10"], ["out", "2026-10-10T04:00:00Z", "2026-10-10"], ["in", "2026-10-11T22:10:00Z", "2026-10-12"], ["out", "2026-10-12T06:00:00Z", "2026-10-12"]])
      await adm`insert into egson_attendance (employee_id, store_id, kind, at, work_date, flag, created_by) values (${staffId}, ${storeId}, ${kind}, ${iso}, ${wd}, 'ok', ${staffId})`;
    await adm.end();
    const r = await at("Umgr", "2026-11-01T04:00:00Z", "report", { month: "2026-10" });
    const day = (d: string) => r.summary.find((x: any) => x.employee_id === staffId).days.find((x: any) => x.date === d);
    expect(day("2026-10-05").anomalies).toEqual(["上班卡 04:30 太早（團隊管理平日 06:00–14:00，上班前 60 分內才正常）"]);
    expect(day("2026-10-05").team).toEqual({ label: "平日", window: { start: "06:00", end: "14:00" } });
    expect(day("2026-10-10").anomalies).toEqual(["團隊管理設定假日不排班，但這天有打卡"]);
    expect(day("2026-10-12").anomalies).toEqual([]); // 06:10–14:00 正常
    expect(r.team_ok).toBe(true);
    const mine = await at("Ustaff", "2026-11-01T04:00:00Z", "myAttendance", { month: "2026-10" });
    expect(mine.total.anomalies).toBe(2);
    mockSchedule.employees = [{ id: "fb-ming", name: "王小明", position: "煎台" }, { id: "fb-yu", name: "佩妤", position: "店長" }];
  });
  it("打卡依當天排班判斷遲到、早退（固定班別 10:00–19:00 不再用）", async () => {
    const a = await at("Ustaff", "2027-02-28T22:08:00Z", "checkIn", { kind: "in", ...STORE, accuracy: 10 }); // 3/1 06:08
    expect(a.flag).toBe("late");
    expect(a.plan).toMatchObject({ source: "schedule", text: "06:00–14:00" });
    expect((await at("Ustaff", "2027-03-01T06:30:00Z", "checkIn", { kind: "out", ...STORE, accuracy: 10 })).flag).toBe("ok"); // 14:30
    // 一天兩段班：上班看第一段開始、下班看最後一段結束
    const b = await at("Ustaff", "2027-03-01T21:59:00Z", "checkIn", { kind: "in", ...STORE, accuracy: 10 }); // 3/2 05:59
    expect(b.flag).toBe("ok");
    expect(b.plan.text).toBe("06:00–10:00、16:00–20:00");
    expect((await at("Ustaff", "2027-03-02T11:50:00Z", "checkIn", { kind: "out", ...STORE, accuracy: 10 })).flag).toBe("early"); // 19:50
    // 3/4 排班表上沒有他的班：照常記錄，不算遲到
    const c = await at("Ustaff", "2027-03-04T02:30:00Z", "checkIn", { kind: "in", ...STORE, accuracy: 10 }); // 10:30
    expect(c.flag).toBe("ok");
    expect(c.plan.unscheduled).toBe(true);
    await at("Ustaff", "2027-03-04T10:00:00Z", "checkIn", { kind: "out", ...STORE, accuracy: 10 });
  });
  it("請假時通知店長這段期間的排班（要找人代班）；假單列表也看得到", async () => {
    outbox.length = 0;
    const r = await at("Ustaff", "2027-03-01T02:00:00Z", "applyLeave", { type_id: typeId, start_date: "2027-03-15", end_date: "2027-03-17", reason: "旅遊" });
    expect(r.leave.conflicts).toEqual(["3/15 06:00–14:00", "3/16 06:00–14:00"]);
    expect(JSON.stringify(outbox[0].messages)).toContain("需要找人代班");
    const half = await at("Ustaff", "2027-03-01T02:00:00Z", "applyLeave", { type_id: typeId, start_date: "2027-03-22", end_date: "2027-03-22", reason: "" });
    expect(half.leave.conflicts).toEqual([]);
    expect(JSON.stringify(outbox[1].messages)).toContain("這段期間沒有排班");
    const list = (await call("Umgr", "listLeaves", { status: "pending" })).data;
    expect(list.find((l: any) => l.id === r.leave.id).conflicts).toHaveLength(2);
  });
  it("月報表：依排班算加班、標出有排班沒打卡（曠職）與沒排班卻上班；請假的日子不算曠職", async () => {
    const sick = (await call("Umgr", "me")).data.leaveTypes.find((t: any) => t.name === "病假").id;
    await at("Umgr", "2027-03-05T00:00:00Z", "createLeaveFor", { employee_id: staffId, type_id: sick, start_date: "2027-03-05", end_date: "2027-03-05", reason: "發燒" });
    const r = await at("Umgr", "2027-03-06T04:00:00Z", "report", { month: "2027-03" });
    expect(r.schedule).toMatchObject({ configured: true, ok: true, month_has_data: true });
    const sm = r.summary.find((x: any) => x.employee_id === staffId);
    const day = (d: string) => sm.days.find((x: any) => x.date === d);
    expect(day("2027-03-01")).toMatchObject({ sched: "06:00–14:00", in_flag: "late", ot_min: 30, ot_hours: 0.5, absent: false });
    expect(day("2027-03-02")).toMatchObject({ sched: "06:00–10:00、16:00–20:00", out_flag: "early", ot_hours: 0 });
    expect(day("2027-03-03")).toMatchObject({ absent: true, in: null });
    expect(day("2027-03-04")).toMatchObject({ unscheduled: true, sched: null, ot_hours: 0 });
    expect(day("2027-03-05")).toMatchObject({ leave: "病假", absent: false });
    expect(day("2027-03-15")).toBeUndefined(); // 還沒到的班不列
    expect(sm.total).toMatchObject({ absent: 1, sched_min: 480 + 480 + 480 + 480, ot_hours: 0.5 });
  });
  it("店長後台排班表：一週每天的班與假；排班表上未對應的人也列出", async () => {
    const r = await at("Umgr", "2027-03-01T02:00:00Z", "roster", { start: "2027-03-01" });
    expect(r.days).toHaveLength(7);
    expect(r.schedule).toMatchObject({ configured: true, ok: true, has_data: true });
    const ming = r.rows.find((x: any) => x.key === staffId);
    expect(ming.source).toBe("schedule");
    expect(ming.days[1].segments).toEqual([{ start: "06:00", end: "10:00" }, { start: "16:00", end: "20:00" }]);
    expect(ming.days[3].segments).toEqual([]);
    expect(ming.days[4]).toMatchObject({ segments: [{ start: "06:00", end: "14:00" }], leave: { type_name: "病假", status: "approved" } });
    const yu = r.rows.find((x: any) => x.key === "s:fb-yu");
    expect(yu).toMatchObject({ name: "佩妤", source: "unlinked" });
    expect(yu.days[3].segments).toEqual([{ start: "06:00", end: "14:00" }]);
    const next = await at("Umgr", "2027-03-01T02:00:00Z", "roster", { start: "2027-03-15" });
    expect(next.rows.find((x: any) => x.key === staffId).days[0].leave).toMatchObject({ status: "pending" });
    expect((await call("Ustaff", "roster", {})).ok).toBe(false);
  });
  it("已核准、還沒放完的假單列表", async () => {
    const up = await at("Umgr", "2027-03-05T02:00:00Z", "listLeaves", { status: "upcoming" });
    expect(up.map((l: any) => l.start_date)).toContain("2027-03-05");
    expect(up.every((l: any) => l.status === "approved")).toBe(true);
    const later = await at("Umgr", "2027-03-06T02:00:00Z", "listLeaves", { status: "upcoming" });
    expect(later.map((l: any) => l.start_date)).not.toContain("2027-03-05");
  });
  it("假單核准 → 寫進排班系統的事件；取消 → 刪除；寫入失敗可重新同步", async () => {
    const [p] = (await at("Umgr", "2027-03-06T02:00:00Z", "listLeaves", { status: "pending" })).filter((l: any) => l.start_date === "2027-03-15");
    mockSchedule.events.clear();
    await at("Umgr", "2027-03-06T02:00:00Z", "reviewLeave", { id: p.id, decision: "approve" });
    const evs = [...mockSchedule.events.values()].sort((a, b) => a.date.localeCompare(b.date));
    expect(evs.map((e) => e.date)).toEqual(["2027-03-15", "2027-03-16", "2027-03-17"]);
    expect(evs[0]).toMatchObject({ title: "王小明 事假（第 1/3 天）", id: `egson-leave-${p.id}-20270315` });
    expect(evs[0].description).toContain("旅遊");
    const up = await at("Umgr", "2027-03-06T02:00:00Z", "listLeaves", { status: "upcoming" });
    expect(up.find((l: any) => l.id === p.id).schedule_sync).toBe("ok");
    // 重複核准不會多寫
    await at("Umgr", "2027-03-06T02:00:00Z", "resyncLeave", { id: p.id });
    expect(mockSchedule.events.size).toBe(3);
    // 寫入失敗：假單照樣核准，記下原因；修好後重新同步
    mockSchedule.writeFail = "Firebase 金鑰沒有寫入權限，請把服務帳戶的角色改成「Cloud Datastore 使用者」";
    const half = await at("Umgr", "2027-03-06T02:00:00Z", "createLeaveFor", { employee_id: staffId, type_id: typeId, start_date: "2027-03-08", end_date: "2027-03-08", start_time: "10:00", end_time: "14:00", reason: "看牙醫" });
    expect(half.leave.status).toBe("approved");
    expect(half.leave.schedule_sync).toMatch(/^error:.*Cloud Datastore 使用者/);
    expect((await call("Umgr", "resyncLeave", { id: half.leave.id })).error).toMatch(/同步失敗/);
    mockSchedule.writeFail = undefined;
    expect((await call("Umgr", "resyncLeave", { id: half.leave.id })).data.schedule_sync).toBe("ok");
    expect(mockSchedule.events.get(`egson-leave-${half.leave.id}-20270308`)!.title).toBe("王小明 事假（10:00–14:00）");
    // 員工取消已核准的假 → 事件刪掉，其他事件不動
    await at("Ustaff", "2027-03-06T02:00:00Z", "cancelLeave", { id: p.id });
    expect([...mockSchedule.events.keys()]).toEqual([`egson-leave-${half.leave.id}-20270308`]);
  });
  it("請假行事曆：所有夥伴看得到當月誰請假（只有姓名、時段，不給假別和原因）", async () => {
    const c = await at("Ustaff", "2027-03-06T02:00:00Z", "leaveCalendar", { month: "2027-03" });
    expect(c.days.find((d: any) => d.date === "2027-03-05").items).toEqual([{ name: "王小明", time: null, status: "approved", mine: true }]);
    expect(c.days.find((d: any) => d.date === "2027-03-08").items[0]).toMatchObject({ time: "10:00–14:00" });
    expect(c.days.find((d: any) => d.date === "2027-03-15")).toBeUndefined(); // 已取消的不列
    expect(JSON.stringify(c)).not.toMatch(/病假|事假|看牙醫|reason/);
    const other = await at("Umgr", "2027-03-06T02:00:00Z", "leaveCalendar", { month: "2027-03" });
    expect(other.days.find((d: any) => d.date === "2027-03-05").items[0].mine).toBe(false);
  });
  it("公休日：店長設定固定＋臨時公休，排班表與請假行事曆顯示，公休日不能請假", async () => {
    const denied = await call("Ustaff", "saveClosures", { weekly: [1], dates: [] });
    expect(denied.ok).toBe(false);
    const bad = await at("Umgr", "2027-03-06T02:00:00Z", "saveClosures", { weekly: [0, 1, 2, 3, 4, 5, 6], dates: [] }).catch((e) => e);
    expect(bad.message).toMatch(/不能每天都公休/);
    const v = await at("Umgr", "2027-03-06T02:00:00Z", "saveClosures", {
      weekly: [2, 2], dates: [{ date: "2027-03-20", note: "員工旅遊" }, { date: "2026-10-01", note: "太舊" }],
    });
    expect(v).toEqual({ weekly: [2], dates: [{ date: "2027-03-20", note: "員工旅遊" }] }); // 90 天前的自動清掉、重複星期合併
    expect((await call("Ustaff", "getClosures")).data).toEqual(v);
    const c = await at("Ustaff", "2027-03-06T02:00:00Z", "leaveCalendar", { month: "2027-03" });
    expect(c.days.find((d: any) => d.date === "2027-03-09").closed).toBe("固定公休（每週二）");
    expect(c.days.find((d: any) => d.date === "2027-03-20").closed).toBe("臨時公休・員工旅遊");
    expect(c.days.find((d: any) => d.date === "2027-03-05").closed).toBeNull();
    const r = await at("Umgr", "2027-03-06T02:00:00Z", "roster", { start: "2027-03-15" });
    expect(r.closed).toEqual([null, "固定公休（每週二）", null, null, null, "臨時公休・員工旅遊", null]);
    const no = await at("Ustaff", "2027-03-06T02:00:00Z", "applyLeave", { type_id: typeId, start_date: "2027-03-23", end_date: "2027-03-23", reason: "" }).catch((e) => e);
    expect(no.message).toMatch(/公休日，不用請假/);
    // 跨到非公休日的假照常可以請
    const ok = await at("Ustaff", "2027-03-06T02:00:00Z", "applyLeave", { type_id: typeId, start_date: "2027-03-30", end_date: "2027-03-31", reason: "" });
    expect(ok.leave.status).toBe("pending");
    await at("Ustaff", "2027-03-06T02:00:00Z", "cancelLeave", { id: ok.leave.id });
    await at("Umgr", "2027-03-06T02:00:00Z", "saveClosures", { weekly: [], dates: [] });
  });
  it("排班表讀不到時：打卡照常，改用固定班別判斷；報表提示讀取失敗", async () => {
    mockSchedule.fail = "讀取排班表失敗（503）";
    clearScheduleCache();
    const a = await at("Ustaff", "2027-03-08T02:20:00Z", "checkIn", { kind: "in", ...STORE, accuracy: 10 }); // 10:20，固定班 10:00 + 寬限 5 → 遲到
    expect(a.flag).toBe("late");
    expect(a.plan).toMatchObject({ source: "fixed", error: "讀取排班表失敗（503）" });
    const r = await at("Umgr", "2027-03-09T04:00:00Z", "report", { month: "2027-03" });
    expect(r.schedule).toMatchObject({ ok: false, error: "讀取排班表失敗（503）" });
    delete mockSchedule.fail;
  });
  it("沒有設定排班表時，一切照舊", async () => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT;
    const me = await call("Ustaff", "me");
    expect(me.data.plan.source).toBe("fixed");
    expect((await call("Umgr", "scheduleStatus")).data.configured).toBe(false);
  });
});

// CRM 2.0 語音秘書：規格第二十六節 15 個驗收情境（皆使用匿名虛構資料）。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { setTodayForTest } from "../lib/dates";
import { LOCAL_USER, MAIN_WS, get, list, resetDbForTest, setUserForTest, setWorkspace } from "../lib/db";
import { blankCustomer, ensureDefaultTags, getSettings, saveAppointment, saveContactLog, saveCustomer, saveProduct, blankProduct, saveServiceCase } from "../lib/store";
import { deriveTasks } from "../lib/tasks";
import { addUtterance, chooseTarget, emptyDraft, nameCheckNeeded, setOverride, targetKey, type Draft, type VoiceData } from "../voice/draft";
import { executeDraft as realExecute, undoLastVoiceOp } from "../voice/executor";

import { respond, startConversation } from "../voice/conversation";
import { dailyPlan } from "../voice/scheduler";
import { parseProductText } from "../voice/product";

// 2026-12 起：語音說出的客戶姓名要先確認才能儲存。這些既有案例模擬使用者已按「是這位／姓名正確」；
// 「不確認就不能儲存」另外在 voice-namecheck.test.ts 測試。
const executeDraft = (d: Draft) => realExecute(nameCheckNeeded(d) ? { ...d, nameOk: targetKey(d.target) } : d);

const TODAY = "2026-12-05"; // 星期六

beforeEach(async () => {
  await resetDbForTest();
  globalThis.indexedDB = new IDBFactory();
  setTodayForTest(TODAY);
  setUserForTest(LOCAL_USER);
  setWorkspace(MAIN_WS);
  await getSettings();
  await ensureDefaultTags();
});

async function data(): Promise<VoiceData> {
  const [customers, tags, products, cases, opportunities, appointments, customTasks, states, logs, settings] = await Promise.all([
    list("customers"), list("tags"), list("products"), list("serviceCases"), list("salesOpportunities"), list("appointments"), list("tasks"), list("taskStates"), list("contactLogs"), getSettings(),
  ]);
  return { customers, tags, products, cases, opportunities, appointments, customTasks, states, logs, settings };
}

async function say(text: string, draft: Draft = emptyDraft(TODAY, "10:00"), ctx = {}) {
  return addUtterance(draft, text, await data(), ctx);
}

const act = (d: Draft, type: string) => d.actions.find((a) => a.type === type);
const tagName = async (id: string) => (await get("tags", id))?.name;

async function mkCustomer(name: string, extra: Record<string, unknown> = {}) {
  return saveCustomer({ ...blankCustomer(), name, ...extra } as never);
}

describe("案例 1–3：語音建檔、上下文、金額修正", () => {
  it("案例1：新增王志明，45歲，企業主，朋友介紹，想規劃退休", async () => {
    const d = await say("新增王志明，45歲，企業主，朋友介紹，想規劃退休。");
    expect(d.target).toMatchObject({ kind: "new", name: "王志明" });
    const c = act(d, "createCustomer")!;
    expect(c.lines.join()).toContain("年齡：45");
    expect(c.lines.join()).toContain("職業：企業主");
    expect(c.lines.join()).toContain("來源：朋友介紹");
    expect(c.lines.join()).toContain("族群：企業主");
    expect(c.lines.join()).toContain("需求：退休規劃");
    const r = await executeDraft(d);
    const saved = await get("customers", r.customerId!);
    expect(saved?.name).toBe("王志明");
    expect(saved?.ageKnown).toBe(45);
    expect(saved?.occupation).toBe("企業主");
    expect(await tagName(saved!.segmentTagIds[0])).toBe("企業主");
    expect(await tagName(saved!.needTagIds[0])).toBe("退休規劃");
    expect(saved?.phone ?? "").toBe(""); // 沒說的不捏造
    expect(saved?.birthday ?? "").toBe("");
  });

  it("案例2＋3：接著說預算與約訪，再修正金額", async () => {
    let d = await say("新增王志明，45歲，企業主，朋友介紹，想規劃退休。");
    d = await say("他每個月預算兩萬元，下週三要見面。", d);
    expect(d.target).toMatchObject({ kind: "new", name: "王志明" });
    expect(act(d, "createCustomer")!.lines.join()).toContain("預算：每月 20,000 元");
    const appt = act(d, "createAppointment")!;
    expect(appt.data.date).toBe("2026-12-09");
    expect(appt.warnings.join()).toContain("時間待確認");
    const g = act(d, "setGrade")!;
    expect(g.data.grade).toBe("A");
    expect(g.lines[0]).toContain("近期約訪");
    d = await say("不是兩萬，是一萬五。", d);
    expect(act(d, "createCustomer")!.lines.join()).toContain("每月 15,000 元");
    expect(act(d, "createCustomer")!.lines.join()).not.toContain("20,000");
    const r = await executeDraft(d);
    const c = await get("customers", r.customerId!);
    expect([c?.budgetMax, c?.budgetPeriod, c?.grade, c?.gradeStatus]).toEqual([15000, "month", "A", "suggested"]);
    const appts = await list("appointments");
    expect(appts.map((a) => [a.date, a.customerId, a.timeTbd])).toEqual([["2026-12-09", c!.id, true]]);
  });
});

describe("案例 4–8：定聯、服務、否定、待安排", () => {
  it("案例4：未接電話 → 有聯繫紀錄，但不重置有效定聯日", async () => {
    const c = await mkCustomer("王大同", { gender: "男", grade: "A", lastEffectiveContactAt: "2026-12-01" });
    const before = (await get("customers", c.id))!.nextContactDate;
    const d = await say("今天打給王先生，但他沒有接。");
    expect(d.target).toMatchObject({ kind: "existing", id: c.id });
    expect(act(d, "logContact")!.data).toMatchObject({ result: "未接電話", effective: false, channel: "電話" });
    await executeDraft(d);
    const after = await get("customers", c.id);
    expect(after?.nextContactDate).toBe(before);
    expect(after?.lastEffectiveContactAt).toBe("2026-12-01");
    expect((await list("contactLogs")).length).toBe(1);
  });

  it("案例5：討論退休方案、下週再看建議書 → 階段分類＋待安排任務", async () => {
    await mkCustomer("王大同", { gender: "男" });
    const d = await say("今天跟王先生討論退休方案，他希望下週再看建議書。");
    const log = act(d, "logContact")!;
    expect(log.data.stage).toBe(5); // 解決方案（不是遞解成交）
    expect(log.data.effective).toBe(true);
    const t = act(d, "createTask")!;
    expect(t.data).toMatchObject({ unscheduled: true, windowStart: "2026-12-07", dueDate: "2026-12-13" });
    expect(t.title).toContain("準備建議書");
    await executeDraft(d);
    const c = (await list("customers"))[0];
    expect(c.lastEffectiveContactAt).toBe(TODAY);
  });

  it("案例6：陳小姐理賠資料明天下午三點處理 → 服務案件＋行程", async () => {
    await mkCustomer("陳美玲", { gender: "女" });
    const d = await say("陳小姐的理賠資料明天下午三點要處理。");
    const s = act(d, "createService")!;
    expect(s.data).toMatchObject({ title: "理賠協助", stage: 4 });
    const a = act(d, "createAppointment")!;
    expect([a.data.date, a.data.time]).toEqual(["2026-12-06", "15:00"]);
    expect(act(d, "logContact")).toBeUndefined();
    await executeDraft(d);
    expect((await list("serviceCases"))[0]).toMatchObject({ title: "理賠協助", status: "待處理", dueDate: "2026-12-06" });
    expect((await list("appointments"))[0].time).toBe("15:00");
  });

  it("住院＋比較急 → P1 緊急，不推測病情", async () => {
    await mkCustomer("陳美玲", { gender: "女" });
    const d = await say("陳小姐今天住院，需要協助她了解理賠資料，明天下午三點去找她，這件事情比較急。");
    const s = act(d, "createService")!;
    expect(s.data.priority).toBe("P1");
    expect(s.warnings.join()).toContain("不會推測病情");
    expect(act(d, "createTask")!.title).toContain("確認理賠所需資料");
    expect(act(d, "createAppointment")!.data.time).toBe("15:00");
  });

  it("案例7：沒有成交、還在考慮 → 不會記成交", async () => {
    await mkCustomer("王大同", { gender: "男" });
    const d = await say("王先生沒有成交，他還在考慮。");
    expect(act(d, "recordDeal")).toBeUndefined();
    expect(act(d, "logContact")!.lines.join()).toContain("尚未成交");
    for (const s of ["準備簽約", "客戶不考慮", "尚未成交"]) {
      const x = await say(`王先生${s}`);
      expect(act(x, "recordDeal")).toBeUndefined();
    }
  });

  it("案例8：下週找時間聯繫李小姐 → 待安排任務，不指定日期", async () => {
    await mkCustomer("李小美", { gender: "女" });
    const d = await say("下週找時間聯繫李小姐。");
    const t = act(d, "createTask")!;
    expect(t.data).toMatchObject({ unscheduled: true, windowStart: "2026-12-07", dueDate: "2026-12-13" });
    expect(act(d, "createAppointment")).toBeUndefined();
    await executeDraft(d);
    const tasks = deriveTasks({ ...(await data()), opportunities: [], cases: [], appointments: [], states: [] } as never, TODAY);
    expect(tasks.find((x) => x.source === "custom")?.detail).toContain("待安排");
  });
});

describe("案例 9–15", () => {
  it("案例9：兩位王先生 → 先詢問，選定後才建立", async () => {
    const a = await mkCustomer("王志明", { gender: "男", occupation: "企業主" });
    await mkCustomer("王建明", { gender: "男", city: "高雄" });
    const d = await say("今天跟王先生見面聊退休規劃。");
    expect(d.target.kind).toBe("ambiguous");
    expect(d.question).toBe("請問是開公司的王志明，還是住在高雄的王建明？");
    await expect(executeDraft(d)).rejects.toThrow("請先選擇");
    const d2 = await say("開公司的那位", d);
    expect(d2.target).toMatchObject({ kind: "existing", id: a.id });
    const d3 = chooseTarget(d, a.id, await data());
    expect(d3.target).toMatchObject({ kind: "existing", id: a.id });
  });

  it("案例10：今天有哪些 A 級客戶需要聯繫 → 只依實際資料回答", async () => {
    await mkCustomer("甲客戶", { grade: "A", lastEffectiveContactAt: "2026-11-20" }); // 已逾期
    await mkCustomer("乙客戶", { grade: "A", lastEffectiveContactAt: "2026-12-04" }); // 未到期
    await mkCustomer("丙客戶", { grade: "B", lastEffectiveContactAt: "2026-11-01" }); // B 級不列
    const d = await say("幫我看看今天有哪些A級客戶需要聯繫。");
    expect(d.answer?.title).toBe("今天需要聯繫的 A 級客戶：1 位");
    expect(d.answer?.lines.map((l) => l.text.split("（")[0])).toEqual(["甲客戶"]);
    expect(d.actions).toEqual([]);
  });

  it("案例12：重複確認同一份草稿不會重複建立", async () => {
    const d = await say("新增林小華，朋友介紹，想存教育基金。");
    const [r1, r2] = await Promise.all([executeDraft(d), executeDraft(d)]);
    expect([r1.already, r2.already].sort()).toEqual([false, true]);
    const r3 = await executeDraft(d);
    expect(r3.already).toBe(true);
    expect((await list("customers")).length).toBe(1);
  });

  it("案例13：客戶拒絕行銷 → 停止行銷定聯任務，服務照常", async () => {
    const c = await mkCustomer("王大同", { gender: "男", grade: "A" });
    await saveServiceCase({ customerId: c.id, title: "保單變更", stage: 1, priority: "P3", status: "待處理", openedAt: TODAY, gifts: [], attachmentIds: [] });
    const d = await say("王先生說不要再推銷了。");
    expect(act(d, "updateCustomer")!.lines.join()).toContain("停止產生行銷定聯任務");
    await executeDraft(d);
    const dd = await data();
    const tasks = deriveTasks({ ...dd, opportunities: [], cases: dd.cases } as never, TODAY, 60);
    expect(tasks.some((t) => t.source === "contact")).toBe(false);
    expect(tasks.some((t) => t.source === "service")).toBe(true);
    // 之後再用語音聊天也不會重新啟用行銷
    await executeDraft(await say("今天跟王先生聊天，問候近況。"));
    expect((await get("customers", c.id))?.marketingConsent).toBe(false);
  });

  it("案例14：A 級已有 10 天後預約 → 7 天定聯截止日不變，並提醒", async () => {
    const c = await mkCustomer("王大同", { gender: "男", grade: "A", lastEffectiveContactAt: TODAY });
    const due = (await get("customers", c.id))!.nextContactDate;
    expect(due).toBe("2026-12-12");
    const d = await say("王先生 12月15號下午兩點見面。");
    const a = act(d, "createAppointment")!;
    expect(a.data.date).toBe("2026-12-15");
    expect(a.warnings.join()).toContain("截止前仍需先聯繫一次");
    await executeDraft(d);
    expect((await get("customers", c.id))?.nextContactDate).toBe("2026-12-12");
    const dd = await data();
    const plan = dailyPlan({ ...dd, opportunities: [], states: [] } as never, dd.settings, "2026-12-10");
    expect(plan.deadlineWarnings[0]?.text).toContain("截止前請先聯繫一次");
  });

  it("案例15：口述與原資料衝突 → 先提示，預設不覆蓋", async () => {
    const c = await mkCustomer("王大同", { gender: "男", occupation: "工程師" });
    const d = await say("今天跟王先生見面，他是老師。");
    const cf = d.actions.find((x) => x.type === "conflict")!;
    expect(cf.enabled).toBe(false);
    expect(cf.lines).toEqual(["原本：工程師", "這次：老師"]);
    await executeDraft(d);
    expect((await get("customers", c.id))?.occupation).toBe("工程師");
    const d2 = setOverride(await say("今天跟王先生見面，他是老師。"), "conflict:occupation", { enabled: true }, await data());
    await executeDraft(d2);
    const after = await get("customers", c.id);
    expect(after?.occupation).toBe("老師");
    expect(after?.profileHistory?.at(-1)).toMatchObject({ field: "occupation", from: "工程師", to: "老師", confirmed: true });
  });

  it("預算口述修改（改成）視為明確更新", async () => {
    await mkCustomer("王大同", { gender: "男", budgetMax: 20000, budgetPeriod: "month" });
    const d = await say("今天跟王先生見面，他想把預算改成一萬，下週三再約他，記得先幫他準備建議書。");
    const types = d.actions.map((a) => a.type);
    expect(types).toEqual(expect.arrayContaining(["logContact", "conflict", "createAppointment", "createTask"]));
    const cf = d.actions.find((a) => a.key === "conflict:budgetMax")!;
    expect(cf.enabled).toBe(true);
    expect(cf.lines[1]).toContain("每月 10,000 元");
    const t = act(d, "createTask")!;
    expect(t.data.dueDate).toBe("2026-12-08"); // 約訪前一天
  });
});

describe("撤銷、多意圖、引導式對話、排程、商品", () => {
  it("撤銷最近一次語音操作：刪除新增的資料並復原定聯日期", async () => {
    const c = await mkCustomer("王大同", { gender: "男", grade: "A", lastEffectiveContactAt: "2026-12-01" });
    await executeDraft(await say("今天跟王先生見面，聊退休規劃，下週三下午兩點再約他。"));
    expect((await get("customers", c.id))?.lastEffectiveContactAt).toBe(TODAY);
    expect((await list("appointments")).length).toBe(1);
    await undoLastVoiceOp();
    expect((await list("appointments")).length).toBe(0);
    expect((await list("contactLogs")).length).toBe(0);
    const back = await get("customers", c.id);
    expect(back?.lastEffectiveContactAt).toBe("2026-12-01");
    expect(back?.needTagIds).toEqual([]);
  });

  it("服務完成：多筆同類案件要先選", async () => {
    const c = await mkCustomer("陳美玲", { gender: "女" });
    await saveServiceCase({ customerId: c.id, title: "理賠協助", stage: 2, priority: "P3", status: "處理中", openedAt: TODAY, gifts: [], attachmentIds: [] });
    let d = await say("陳小姐的理賠資料已經處理完成。");
    expect(act(d, "updateService")!.enabled).toBe(true);
    await saveServiceCase({ customerId: c.id, title: "理賠協助（第二件）", stage: 2, priority: "P3", status: "處理中", openedAt: TODAY, gifts: [], attachmentIds: [] });
    d = await say("陳小姐的理賠資料已經處理完成。");
    const u = act(d, "updateService")!;
    expect(u.enabled).toBe(false);
    expect(u.choices?.length).toBe(2);
  });

  it("成交只在明確說成交時才建立", async () => {
    await mkCustomer("林小華", { gender: "女" });
    const d = await say("今天跟林小姐簽約了，成交十二萬");
    expect(act(d, "recordDeal")!.lines.join()).toContain("120,000");
    await executeDraft(d);
    expect((await list("transactions"))[0].amount).toBe(120000);
  });

  it("引導式建檔：姓名確認、跳過、修改上一個、確認建立", async () => {
    const dd = await data();
    let c = startConversation("customer");
    expect(c.prompt).toContain("全名");
    c = respond(c, "跳過", dd);
    expect(c.prompt).toContain("不能跳過");
    c = respond(c, "王志明，朋友介紹的", dd);
    expect(c.intake?.nameCheck?.name).toBe("王志明");
    c = respond(c, "對", dd);
    expect(c.prompt).toContain("先生還是小姐");
    c = respond(c, "先生", dd);
    expect(c.prompt).toContain("手機");
    c = respond(c, "不知道", dd);
    expect(c.prompt).toContain("LINE");
    c = respond(c, "修改上一個", dd);
    expect(c.prompt).toContain("手機");
    c = respond(c, "跳過", dd);
    c = respond(c, "跳過", dd);
    expect(c.prompt).toContain("生日或年齡");
    c = respond(c, "45歲", dd);
    expect(c.prompt).toContain("職業");
    c = respond(c, "工程師", dd);
    c = respond(c, "台中", dd);
    c = respond(c, "已婚，有兩個小孩", dd);
    expect(c.prompt).toContain("需求"); // 來源已在第一題說過，不重複問
    c = respond(c, "想存小孩教育基金", dd);
    c = respond(c, "先這樣", dd);
    expect(c.phase).toBe("review");
    const lines = act(c.draft, "createCustomer")!.lines.join();
    expect(lines).toContain("年齡：45");
    expect(lines).toContain("需求：教育基金");
    expect(lines).toContain("城市：台中");
    const r = await executeDraft(c.draft);
    const saved = await get("customers", r.customerId!);
    expect(saved?.source).toBe("朋友介紹");
    expect(saved?.gender).toBe("男");
    expect(saved?.occupation).toBe("工程師");
    expect(saved?.children).toBe("2 個小孩");
  });

  it("引導式：只有稱呼也能建立暫存客戶，分級為待分級", async () => {
    const dd = await data();
    let c = startConversation("customer");
    c = respond(c, "張先生", dd);
    expect(c.prompt).toContain("全名");
    c = respond(c, "跳過", dd);
    expect(c.intake?.nameCheck?.name).toBe("張先生");
    c = respond(c, "確認建立", dd);
    expect(c.phase).toBe("review");
    const r = await executeDraft(c.draft);
    const saved = await get("customers", r.customerId!);
    expect(saved?.name).toBe("張先生");
    expect(saved?.gender).toBe("男");
    expect(saved?.gradeStatus).toBe("pending");
  });

  it("容量提醒：排不完不偷偷延後", async () => {
    for (let i = 0; i < 3; i++) await mkCustomer(`客戶${i}`, { grade: "A", lastEffectiveContactAt: "2026-11-28" });
    const dd = await data();
    const plan = dailyPlan({ ...dd, opportunities: [], states: [] } as never, { ...dd.settings, dailyCapacity: 2 }, TODAY);
    expect(plan.mustToday.length).toBe(3);
    expect(plan.capacityWarnings[0]).toContain("截止日不會自動延後");
  });

  it("已確認的預約不會被取消以外的方式移動；取消行程要找到那一筆", async () => {
    await saveAppointment({ title: "約訪甲", date: TODAY, time: "14:00" });
    await saveAppointment({ title: "約訪乙", date: TODAY, time: "09:00" });
    const d = await say("今天下午的約訪取消。");
    const c = act(d, "cancelAppointment")!;
    expect(c.lines[0]).toContain("約訪甲");
    await executeDraft(d);
    expect((await list("appointments")).filter((a) => a.cancelled).map((a) => a.title)).toEqual(["約訪甲"]);
  });

  it("商品媒合：退休＋現金流＋預算 → 推薦最多三個，不自動成交", async () => {
    const tags = await list("tags");
    const id = (n: string) => tags.find((t) => t.name === n)!.id;
    await saveProduct({ ...blankProduct(), name: "穩健年金", category: "保險", needTagIds: [id("退休規劃"), id("現金流需求")], price: 10000, pricePeriod: "month" });
    await saveProduct({ ...blankProduct(), name: "汽車貸款", category: "金融商品", needTagIds: [id("汽車換購")] });
    await mkCustomer("王大同", { gender: "男" });
    const d = await say("王先生想要退休規劃，每月預算一萬元，希望未來有穩定現金流。");
    expect(d.recs.length).toBeGreaterThan(0);
    expect(d.recs.length).toBeLessThanOrEqual(3);
    expect(d.recs[0].productId).toBe((await list("products")).find((p) => p.name === "穩健年金")!.id);
    expect(act(d, "recordDeal")).toBeUndefined();
    expect(act(d, "createOpportunity")).toBeUndefined();
  });

  it("商品語音建檔：只填明確說到的欄位", async () => {
    const tags = await list("tags");
    const p = parseProductText("商品名稱是安心醫療險，類別保險，每月保費一千五百元，優點是住院有日額，缺點是有等待期，適合新手父母，可以解決醫療保障", "", tags, ["保險", "房屋"]);
    expect(p).toMatchObject({ name: "安心醫療險", category: "保險", price: 1500, pricePeriod: "month", pros: "住院有日額", cons: "有等待期" });
    expect(p.needs.map((m) => m.name)).toContain("醫療保障");
    expect(p.segments.map((m) => m.name)).toContain("新手父母");
    const empty = parseProductText("這個不錯", "", tags, ["保險"]);
    expect(empty.missing).toEqual(["商品名稱", "商品類別", "價格", "可解決的需求"]);
  });

  it("舊資料相容：沒有 2.0 欄位的客戶照常計算定聯並可被語音更新", async () => {
    const c = await mkCustomer("舊客戶");
    const raw = await get("customers", c.id);
    expect(raw?.gradeStatus).toBeUndefined();
    await saveContactLog({ customerId: c.id, at: `${TODAY}T04:00:00.000Z`, channel: "電話", result: "聯繫成功", effective: true, attachmentIds: [] });
    const d = await say("今天跟舊客戶聊，他住在台中。");
    await executeDraft(d);
    expect((await get("customers", c.id))?.city).toBe("台中");
  });
});

describe("同名客戶判斷", () => {
  it("談話主題（需求）相符不會自動選人，仍要詢問；身分線索（城市）可以縮小", async () => {
    const tags = await list("tags");
    const retire = tags.find((t) => t.name === "退休規劃")!.id;
    await mkCustomer("王志明", { gender: "男", needTagIds: [retire] });
    const b = await mkCustomer("王建明", { gender: "男", city: "高雄" });
    const d = await say("今天跟王先生見面聊退休規劃");
    expect(d.target.kind).toBe("ambiguous");
    const d2 = await say("今天跟高雄的王先生見面聊退休規劃");
    expect(d2.target).toMatchObject({ kind: "existing", id: b.id });
  });
});

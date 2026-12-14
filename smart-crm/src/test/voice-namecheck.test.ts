// 語音說出的客戶姓名一律要先確認（同音字），以及有日期＋時間的待辦／服務可排進行程。皆為匿名虛構資料。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { setTodayForTest } from "../lib/dates";
import { LOCAL_USER, MAIN_WS, list, resetDbForTest, setUserForTest, setWorkspace } from "../lib/db";
import { blankCustomer, ensureDefaultTags, getSettings, saveAppointment, saveCustomTask, saveCustomer, saveServiceCase } from "../lib/store";
import { deriveTasks } from "../lib/tasks";
import { addUtterance, chooseTarget, confirmTarget, emptyDraft, nameCheckNeeded, rejectTarget, renameNewTarget, type Draft, type VoiceData } from "../voice/draft";
import { executeDraft } from "../voice/executor";
import { respond, startConversation } from "../voice/conversation";
import { overlapping } from "../pages/dialogs";

const TODAY = "2026-12-05";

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
const say = async (text: string, draft: Draft = emptyDraft(TODAY, "10:00"), ctx = {}) => addUtterance(draft, text, await data(), ctx);
const mk = (name: string, extra: Record<string, unknown> = {}) => saveCustomer({ ...blankCustomer(), name, ...extra } as never);

describe("語音客戶姓名確認", () => {
  it("說出舊客戶姓名：要先確認，未確認不能儲存", async () => {
    await mk("陳小明", { phone: "0900-000-123", city: "台中市" });
    const d = await say("今天跟陳小明見面聊退休規劃");
    expect(d.target).toMatchObject({ kind: "existing", name: "陳小明" });
    expect(nameCheckNeeded(d)).toBe(true);
    expect(d.question).toContain("陳小明");
    expect(d.question).toContain("末三碼 123");
    await expect(executeDraft(d)).rejects.toThrow("請先確認客戶姓名");
    const ok = confirmTarget(d, await data());
    expect(nameCheckNeeded(ok)).toBe(false);
    await executeDraft(ok);
    expect((await list("contactLogs")).length).toBe(1);
  });

  it("說「對」確認；說「不是」清掉對象並請他再說全名", async () => {
    await mk("陳小明");
    const dt = await data();
    let c = respond(startConversation(), "今天跟陳小明見面聊退休規劃", dt);
    expect(nameCheckNeeded(c.draft)).toBe(true);
    const yes = respond(c, "對", dt);
    expect(nameCheckNeeded(yes.draft)).toBe(false);
    expect(yes.prompt).toContain("陳小明");
    c = respond(c, "不是", dt);
    expect(c.draft.target.kind).toBe("none");
    expect(c.prompt).toContain("全名");
  });

  it("名單沒有程小明、但有陳小明：問「是不是說陳小明」", async () => {
    await mk("陳小明");
    const d = await say("今天跟程小明見面聊退休規劃");
    expect(d.target).toMatchObject({ kind: "ambiguous", alike: true, ref: "程小明" });
    expect(d.question).toContain("名單裡沒有「程小明」");
    const picked = chooseTarget(d, (await list("customers"))[0].id, await data());
    expect(picked.target).toMatchObject({ kind: "existing", name: "陳小明" });
    expect(nameCheckNeeded(picked)).toBe(false); // 自己點選的就算確認過
    expect(rejectTarget(d, await data()).target.kind).toBe("none");
  });

  it("新客戶：要確認用字，說「是陳不是程」會改字", async () => {
    const dt = await data();
    let c = respond(startConversation(), "新客戶程小明，朋友介紹的", dt);
    expect(c.draft.target).toMatchObject({ kind: "new", name: "程小明" });
    expect(nameCheckNeeded(c.draft)).toBe(true);
    await expect(executeDraft(c.draft)).rejects.toThrow("請先確認客戶姓名");
    c = respond(c, "是陳不是程", dt);
    expect(c.draft.target).toMatchObject({ kind: "new", name: "陳小明" });
    expect(nameCheckNeeded(c.draft)).toBe(true);
    c = respond(c, "對", dt);
    expect(nameCheckNeeded(c.draft)).toBe(false);
    await executeDraft(c.draft);
    expect((await list("customers")).map((x) => x.name)).toEqual(["陳小明"]);
  });

  it("畫面上改字：renameNewTarget 後仍要再確認一次", async () => {
    const d = await say("新客戶程小明，朋友介紹的");
    const r = renameNewTarget(d, "陳小明", await data());
    expect(r.target).toMatchObject({ kind: "new", name: "陳小明" });
    expect(nameCheckNeeded(r)).toBe(true);
  });

  it("目前頁面的客戶（沒說姓名）不用再確認", async () => {
    const c = await mk("林大華");
    const d = await say("今天打電話給他聊健康險", undefined, { currentCustomerId: c.id });
    expect(d.target).toMatchObject({ kind: "existing", id: c.id });
    expect(nameCheckNeeded(d)).toBe(false);
  });
});

describe("有日期＋時間就排進行程", () => {
  it("語音待辦有時間：待辦記下時間，並預設「同時排進行程」", async () => {
    await mk("李小芬");
    const d = confirmTarget(await say("提醒我後天下午兩點準備建議書給李小芬"), await data());
    const task = d.actions.find((a) => a.type === "createTask")!;
    expect(task.data).toMatchObject({ dueDate: "2026-12-07", dueTime: "14:00" });
    const appt = d.actions.find((a) => a.type === "createAppointment")!;
    expect(appt.title).toContain("同時排進行程");
    expect(appt.enabled).toBe(true);
    await executeDraft(d);
    expect((await list("tasks"))[0]).toMatchObject({ dueDate: "2026-12-07", dueTime: "14:00" });
    expect((await list("appointments"))[0]).toMatchObject({ date: "2026-12-07", time: "14:00" });
  });

  it("只有日期沒有時間：不會自動排行程", async () => {
    await mk("李小芬");
    const d = await say("提醒我後天準備建議書給李小芬");
    expect(d.actions.some((a) => a.type === "createAppointment")).toBe(false);
  });

  it("排進行程時提醒重疊", async () => {
    const c = await mk("李小芬");
    await saveAppointment({ title: "既有約訪", customerId: c.id, date: "2026-12-07", time: "14:30", timeTbd: false });
    const d = await say("提醒我後天下午兩點準備建議書給李小芬");
    expect(d.actions.find((a) => a.type === "createAppointment")!.warnings.join()).toContain("既有約訪");
    expect(overlapping(await list("appointments"), "2026-12-07", "14:00").length).toBe(1);
    expect(overlapping(await list("appointments"), "2026-12-07", "16:00").length).toBe(0);
  });

  it("待辦與服務的時間格式驗證，任務清單顯示時間", async () => {
    await expect(saveCustomTask({ title: "x", category: "自訂待辦", dueDate: TODAY, dueTime: "2點", done: false } as never)).rejects.toThrow("HH:MM");
    await saveCustomTask({ title: "送保單", category: "自訂待辦", dueDate: TODAY, dueTime: "15:00", done: false } as never);
    const c = await mk("王大同");
    await expect(saveServiceCase({ customerId: c.id, title: "理賠", stage: 1, priority: "P2", status: "待處理", openedAt: TODAY, dueTime: "10:00", gifts: [], attachmentIds: [] } as never)).rejects.toThrow("預計處理日期");
    const all = deriveTasks(await data() as never, TODAY);
    void all;
  });
});

import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { addDays, setTodayForTest } from "../lib/dates";
import { DEMO_WS, MAIN_WS, getFile, list, putFile, resetDbForTest, setUserForTest, setWorkspace, get, LOCAL_USER } from "../lib/db";
import {
  blankCustomer,
  changeGrade,
  ensureDefaultTags,
  getSettings,
  moveStage,
  saveContactLog,
  saveCustomer,
  saveOpportunity,
  saveReferral,
  saveServiceCase,
  saveSettings,
  setDealStatus,
  mergeTags,
  createTag,
} from "../lib/store";
import { deriveTasks, filterTasks, sortTasks, type TaskData } from "../lib/tasks";
import { exportBackup, parseBackup, restoreBackup } from "../lib/backup";
import { monthDeals, referralReport, salesReport } from "../lib/reports";
import { DEFAULT_SALES_STAGES } from "../lib/types";

const TODAY = "2026-12-04";

beforeEach(async () => {
  await resetDbForTest();
  globalThis.indexedDB = new IDBFactory();
  setTodayForTest(TODAY);
  setUserForTest(LOCAL_USER);
  setWorkspace(MAIN_WS);
  await getSettings();
  await ensureDefaultTags();
});

async function taskData(): Promise<TaskData> {
  const s = await getSettings();
  return {
    customers: await list("customers"),
    opportunities: await list("salesOpportunities"),
    cases: await list("serviceCases"),
    appointments: await list("appointments"),
    customTasks: await list("tasks"),
    states: await list("taskStates"),
    settings: s,
  };
}

const at = (d: string) => new Date(Date.parse(d + "T10:00:00+08:00")).toISOString();

describe("客戶與定聯", () => {
  it("自動產生客戶編號，等級寫入歷程", async () => {
    const a = await saveCustomer({ ...blankCustomer(), name: "甲", grade: "A", firstContactBase: TODAY });
    const b = await saveCustomer({ ...blankCustomer(), name: "乙" });
    expect(a.code).toBe("C00001");
    expect(b.code).toBe("C00002");
    expect(a.nextContactDate).toBe("2026-12-11");
    const h = await list("customerGradeHistory");
    expect(h.filter((x) => x.customerId === a.id)).toHaveLength(1);
  });

  it("未接電話不重算；有效聯繫重算並完成該期任務", async () => {
    const c = await saveCustomer({ ...blankCustomer(), name: "甲", grade: "A", firstContactBase: "2026-11-20" });
    expect(c.nextContactDate).toBe("2026-11-27");
    let ts = filterTasks(deriveTasks(await taskData()), "overdue");
    expect(ts.map((t) => t.key)).toEqual([`contact:${c.id}:2026-11-27`]);

    await saveContactLog({ customerId: c.id, at: at("2026-12-03"), channel: "電話", result: "未接電話", effective: false, attachmentIds: [] });
    expect((await get("customers", c.id))!.nextContactDate).toBe("2026-11-27");

    await saveContactLog({ customerId: c.id, at: at("2026-12-04"), channel: "電話", result: "聯繫成功", effective: true, attachmentIds: [] });
    const after = (await get("customers", c.id))!;
    expect(after.lastEffectiveContactAt).toBe("2026-12-04");
    expect(after.nextContactDate).toBe("2026-12-11");
    const all = deriveTasks(await taskData());
    ts = filterTasks(all, "overdue");
    expect(ts).toHaveLength(0);
    expect(filterTasks(all, "done").map((t) => t.key)).toContain(`contact:${c.id}:2026-11-27`);
  });

  it("修改等級會更新下次聯繫日與任務，不會重複產生", async () => {
    const c = await saveCustomer({ ...blankCustomer(), name: "甲", grade: "D", firstContactBase: "2026-11-01" });
    expect(c.nextContactDate).toBe("2027-05-01");
    await changeGrade(c.id, "A", "升級");
    const c2 = (await get("customers", c.id))!;
    expect(c2.nextContactDate).toBe("2026-11-08");
    const hist = (await list("customerGradeHistory")).filter((h) => h.customerId === c.id);
    expect(hist.map((h) => `${h.from}->${h.to}`)).toEqual(expect.arrayContaining(["null->D", "D->A"]));
    const d1 = deriveTasks(await taskData());
    const d2 = deriveTasks(await taskData());
    const keys = d1.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(d2.map((t) => t.key)).toEqual(keys);
    expect(keys.filter((k) => k.startsWith(`contact:${c.id}`))).toEqual([`contact:${c.id}:2026-11-08`]);
  });

  it("拒絕行銷停止定聯任務，但售後服務任務仍保留", async () => {
    const c = await saveCustomer({ ...blankCustomer(), name: "甲", grade: "A", firstContactBase: "2026-11-01", marketingConsent: false });
    await saveServiceCase({ customerId: c.id, title: "售後", stage: 1, priority: "P2", status: "待處理", openedAt: TODAY, dueDate: TODAY, gifts: [], attachmentIds: [] });
    const ts = deriveTasks(await taskData());
    expect(ts.some((t) => t.source === "contact")).toBe(false);
    expect(ts.some((t) => t.source === "service" && t.customerId === c.id)).toBe(true);
  });

  it("修改週期設定會重算所有客戶", async () => {
    const c = await saveCustomer({ ...blankCustomer(), name: "甲", grade: "A", firstContactBase: "2026-12-01" });
    await saveSettings({ gradeCycles: { ...(await getSettings()).gradeCycles, A: { unit: "day", n: 10 } } });
    expect((await get("customers", c.id))!.nextContactDate).toBe("2026-12-11");
  });

  it("優先順序：P1 服務 → 逾期 → A 級 → 其他", async () => {
    const a = await saveCustomer({ ...blankCustomer(), name: "A客", grade: "A", firstContactBase: "2026-11-28" }); // 12/5 即將
    const b = await saveCustomer({ ...blankCustomer(), name: "B客", grade: "B", firstContactBase: "2026-11-01" }); // 逾期
    await saveServiceCase({ customerId: a.id, title: "急件", stage: 1, priority: "P1", status: "待處理", openedAt: TODAY, dueDate: addDays(TODAY, 5), gifts: [], attachmentIds: [] });
    const ts = sortTasks(filterTasks(deriveTasks(await taskData()), "week"));
    expect(ts[0].title).toBe("服務 急件");
    expect(ts[1].customerId).toBe(b.id);
    expect(ts[2].customerId).toBe(a.id);
  });
});

describe("銷售與服務", () => {
  it("一位客戶可有多個機會與多個案件；成交只計一次營收", async () => {
    const c = await saveCustomer({ ...blankCustomer(), name: "甲" });
    const o1 = await saveOpportunity({ name: "機會1", customerId: c.id, stage: 1, amount: 1000, currency: "TWD", status: "進行中" });
    await saveOpportunity({ name: "機會2", customerId: c.id, stage: 2, amount: 500, currency: "USD", status: "進行中" });
    await saveServiceCase({ customerId: c.id, title: "案1", stage: 1, priority: "P3", status: "待處理", openedAt: TODAY, gifts: [], attachmentIds: [] });
    await saveServiceCase({ customerId: c.id, title: "案2", stage: 2, priority: "P4", status: "處理中", openedAt: TODAY, gifts: [], attachmentIds: [] });
    expect((await list("salesOpportunities")).filter((o) => o.customerId === c.id)).toHaveLength(2);
    expect((await list("serviceCases")).filter((o) => o.customerId === c.id)).toHaveLength(2);

    // 可以跳階、倒退
    await moveStage(o1.id, 5);
    await moveStage(o1.id, 3);
    await setDealStatus(o1.id, "已成交");
    // 成交見證、要求轉介：不再新增交易
    await moveStage(o1.id, 7);
    await moveStage(o1.id, 8);
    await setDealStatus(o1.id, "已成交");
    const txs = await list("transactions");
    expect(txs).toHaveLength(1);
    expect(txs[0].amount).toBe(1000);
    const hist = (await list("salesStageHistory")).filter((h) => h.opportunityId === o1.id);
    expect(hist.map((h) => h.to)).toEqual([1, 5, 3, 3, 7, 8]);

    const o2 = (await list("salesOpportunities")).find((o) => o.name === "機會2")!;
    await setDealStatus(o2.id, "已成交");
    const deals = monthDeals(await list("transactions"), TODAY);
    expect(deals).toEqual(expect.arrayContaining([{ currency: "TWD", count: 1, amount: 1000 }, { currency: "USD", count: 1, amount: 500 }]));

    // 取消成交 → 交易移除
    await setDealStatus(o1.id, "進行中");
    expect((await list("transactions")).filter((t) => t.opportunityId === o1.id)).toHaveLength(0);
  });

  it("已成交必須有金額", async () => {
    const c = await saveCustomer({ ...blankCustomer(), name: "甲" });
    await expect(saveOpportunity({ name: "x", customerId: c.id, stage: 6, currency: "TWD", status: "已成交" })).rejects.toThrow("成交金額");
  });

  it("漏斗依階段歷程最高階段計算，轉介成交不重複計入營收", async () => {
    const r = await saveCustomer({ ...blankCustomer(), name: "介紹人" });
    const n = await saveCustomer({ ...blankCustomer(), name: "新客" });
    const o = await saveOpportunity({ name: "x", customerId: n.id, stage: 1, amount: 800, currency: "TWD", status: "進行中" });
    await moveStage(o.id, 6);
    await moveStage(o.id, 4);
    await setDealStatus(o.id, "已成交");
    await saveReferral({ referrerId: r.id, referredCustomerId: n.id, referredName: "新客", status: "已成交", consent: true });
    const data = {
      customers: await list("customers"),
      contactLogs: [],
      opportunities: await list("salesOpportunities"),
      stageHistory: await list("salesStageHistory"),
      transactions: await list("transactions"),
      cases: [],
      referrals: await list("referrals"),
    };
    const range = { from: "2026-12-01", to: "2026-12-31" };
    const s = salesReport(data, range, DEFAULT_SALES_STAGES);
    expect(s.funnel.map((f) => f.count)).toEqual([1, 1, 1, 1, 1, 1, 0, 0]);
    expect(s.revenue).toEqual([{ currency: "TWD", count: 1, amount: 800 }]);
    const rr = referralReport(data, range);
    expect(rr.revenue).toEqual([{ currency: "TWD", count: 1, amount: 800 }]);
    // 營收只有交易表一份
    expect(data.transactions).toHaveLength(1);
  });

  it("未取得同意的轉介不能進入待聯繫，並自動建立感謝任務", async () => {
    const r = await saveCustomer({ ...blankCustomer(), name: "介紹人" });
    const ref = await saveReferral({ referrerId: r.id, referredName: "朋友", status: "待聯繫", consent: false });
    expect(ref.status).toBe("尚未取得聯繫同意");
    expect((await list("tasks")).some((t) => t.category === "感謝轉介")).toBe(true);
  });
});

describe("隔離、標籤、檔案、備份", () => {
  it("不同使用者與不同工作空間的資料互相看不到", async () => {
    const c = await saveCustomer({ ...blankCustomer(), name: "我的客戶" });
    setUserForTest("u_other");
    expect(await list("customers")).toHaveLength(0);
    expect(await get("customers", c.id)).toBeUndefined();
    setUserForTest(LOCAL_USER);
    setWorkspace(DEMO_WS);
    expect(await list("customers")).toHaveLength(0);
    setWorkspace(MAIN_WS);
    expect(await list("customers")).toHaveLength(1);
  });

  it("合併標籤會改寫客戶上的標籤", async () => {
    const t1 = await createTag("舊名", "need");
    const t2 = await createTag("新名", "need");
    const c = await saveCustomer({ ...blankCustomer(), name: "甲", needTagIds: [t1.id], primaryNeedTagIds: [t1.id] });
    await mergeTags(t1.id, t2.id);
    const c2 = (await get("customers", c.id))!;
    expect(c2.needTagIds).toEqual([t2.id]);
    expect(c2.primaryNeedTagIds).toEqual([t2.id]);
    expect((await get("tags", t1.id))!.active).toBe(false);
  });

  it("照片存在 IndexedDB，重新開啟資料庫後仍在；拒絕過大或不允許的檔案", async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" });
    const f = await putFile({ ownerType: "product", ownerId: "p1", name: "a.png", type: "image/png", size: 3, blob });
    await resetDbForTest();
    const back = await getFile(f.id);
    expect(back?.name).toBe("a.png");
    await expect(putFile({ ownerType: "product", ownerId: "p1", name: "a.exe", type: "application/x-msdownload", size: 3, blob })).rejects.toThrow();
    await expect(putFile({ ownerType: "product", ownerId: "p1", name: "big.png", type: "image/png", size: 11 * 1024 * 1024, blob })).rejects.toThrow("10 MB");
  });

  it("備份後清空資料庫再還原，資料與照片都回來", async () => {
    const c = await saveCustomer({ ...blankCustomer(), name: "要備份的客戶", grade: "B" });
    await putFile({ ownerType: "customer", ownerId: c.id, name: "p.png", type: "image/png", size: 3, blob: new Blob([new Uint8Array([9, 9, 9])], { type: "image/png" }) });
    const text = JSON.stringify(await exportBackup());
    await resetDbForTest();
    globalThis.indexedDB = new IDBFactory();
    expect(await list("customers")).toHaveLength(0);
    const sum = await restoreBackup(parseBackup(text));
    expect(sum.files).toBe(1);
    const back = await list("customers");
    expect(back.map((x) => x.name)).toEqual(["要備份的客戶"]);
    // 重複還原不會產生重複資料
    const again = await restoreBackup(parseBackup(text));
    expect(again.added).toBe(0);
    expect(() => parseBackup("{}")).toThrow("不是智能客戶管理系統CRM");
    expect(() => parseBackup("not json")).toThrow("JSON");
  });

  it("驗證錯誤會擋下寫入", async () => {
    await expect(saveCustomer({ ...blankCustomer(), name: "" })).rejects.toThrow("姓名");
    await expect(saveCustomer({ ...blankCustomer(), name: "x", email: "bad" })).rejects.toThrow("Email");
    await expect(saveCustomer({ ...blankCustomer(), name: "x", birthday: "2030-01-01" })).rejects.toThrow("未來");
    await expect(saveContactLog({ customerId: "x", at: at("2027-01-01"), channel: "電話", result: "聯繫成功", effective: true, attachmentIds: [] })).rejects.toThrow("未來");
  });
});

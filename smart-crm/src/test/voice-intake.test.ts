// 引導式語音建檔：姓名同音字、數字不明確再問一次（皆使用匿名虛構資料）。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { setTodayForTest } from "../lib/dates";
import { LOCAL_USER, MAIN_WS, get, list, resetDbForTest, setUserForTest, setWorkspace } from "../lib/db";
import { blankCustomer, ensureDefaultTags, getSettings, saveCustomer } from "../lib/store";
import type { VoiceData } from "../voice/draft";
import { executeDraft } from "../voice/executor";
import { respond, startConversation, type Conversation } from "../voice/conversation";
import { applyNameHint, homophones, soundsAlike } from "../voice/homophones";
import { parseBirth, parseName, parsePhone, pickNameChar } from "../voice/intake";

const TODAY = "2026-12-06";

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

function run(c: Conversation, dd: VoiceData, ...texts: string[]) {
  for (const t of texts) c = respond(c, t, dd);
  return c;
}

describe("同音字", () => {
  it("姓氏：陳會列出程、成等近音字；名字：偉會列出瑋、維", () => {
    expect(homophones("陳", "surname")).toContain("程");
    expect(homophones("程", "surname")).toContain("陳");
    expect(homophones("張", "surname")).toContain("章");
    expect(homophones("林", "surname")).toContain("凌");
    expect(homophones("偉", "given")).toEqual(expect.arrayContaining(["瑋", "緯"]));
    expect(homophones("婷", "given")).toEqual(expect.arrayContaining(["庭", "廷"]));
    expect(homophones("偉", "given")).not.toContain("偉");
    // 同音同調排在前面
    expect(homophones("偉", "given").indexOf("瑋")).toBeLessThan(homophones("偉", "given").indexOf("薇"));
  });
  it("口語修正姓名", () => {
    expect(applyNameHint("程志偉", "是陳不是程")).toBe("陳志偉");
    expect(applyNameHint("程志偉", "耳東陳")).toBe("陳志偉");
    expect(applyNameHint("陳志偉", "偉改成瑋")).toBe("陳志瑋");
    expect(applyNameHint("王小梅", "美麗的美")).toBe("王小美");
    expect(applyNameHint("林雅婷", "第三個字是庭院的庭")).toBe("林雅庭");
    expect(applyNameHint("林雅婷", "姓凌")).toBe("凌雅婷");
    expect(soundsAlike("陳", "程")).toBe(true); // 台灣口音ㄣㄥ不分
  });
  it("從回答取出姓名", () => {
    expect(parseName("他叫張大千")).toEqual({ full: "張大千" });
    expect(parseName("陳美玲，今年35歲")).toEqual({ full: "陳美玲" });
    expect(parseName("姓王，叫小明")).toEqual({ full: "王小明" });
    expect(parseName("歐陽小華")).toEqual({ full: "歐陽小華" });
    expect(parseName("林小姐")).toMatchObject({ surname: "林", title: "小姐", gender: "女" });
  });
});

describe("數字不明確就再問", () => {
  it("電話", () => {
    expect(parsePhone("零九零零 零零零 一二三")).toEqual({ ok: true, phone: "0900-000-123" });
    expect(parsePhone("0900-000-12")).toMatchObject({ ok: false });
    expect((parsePhone("0900-000-12") as { reason: string }).reason).toContain("9 碼");
    expect(parsePhone("九零零零零零一二三")).toMatchObject({ ok: true, phone: "0900-000-123", fixed: true });
    expect(parsePhone("零九百多")).toMatchObject({ ok: false });
  });
  it("生日與年齡", () => {
    expect(parseBirth("民國75年3月5日", TODAY)).toEqual({ kind: "date", date: "1986-03-05", rocGuess: false });
    expect(parseBirth("75年3月5號", TODAY)).toMatchObject({ kind: "date", date: "1986-03-05", rocGuess: true });
    expect(parseBirth("一九八六年三月五日", TODAY)).toMatchObject({ date: "1986-03-05" });
    expect(parseBirth("三月五號", TODAY)).toEqual({ kind: "md", month: 3, day: 5 });
    expect(parseBirth("三十幾歲", TODAY)).toEqual({ kind: "vague" });
    expect(parseBirth("2月30日", TODAY)).toEqual({ kind: "vague" });
    expect(parseBirth("45歲", TODAY)).toEqual({ kind: "age", age: 45, approx: false });
    expect(parseBirth("大概四十", TODAY)).toEqual({ kind: "age", age: 40, approx: true });
  });
});

describe("引導式建檔流程", () => {
  it("姓名點選同音字、電話唸回確認、碼數不對再問、生日缺年份再問、預算範圍再問", async () => {
    const dd = await data();
    let c = startConversation("customer");
    c = run(c, dd, "程志偉");
    expect(c.intake?.nameCheck?.name).toBe("程志偉");
    expect(c.prompt).toContain("同音字");
    // 畫面點選：第 1 個字改成陳、第 3 個字改成瑋
    c = { ...c, intake: pickNameChar(pickNameChar(c.intake!, 0, "陳"), 2, "瑋") };
    c = run(c, dd, "對");
    expect(c.prompt).toContain("陳志瑋");
    c = run(c, dd, "先生", "零九零零零零零一二");
    expect(c.prompt).toContain("9 碼");
    c = run(c, dd, "零九零零零零零一二三");
    expect(c.prompt).toContain("0900-000-123");
    expect(c.prompt).toContain("對嗎");
    c = run(c, dd, "對");
    expect(c.prompt).toContain("LINE");
    c = run(c, dd, "跟電話一樣", "三月五號");
    expect(c.prompt).toContain("哪一年");
    c = run(c, dd, "民國75年");
    expect(c.prompt).toContain("1986 年 3 月 5 日");
    c = run(c, dd, "對", "業務", "新北", "未婚", "活動認識", "想規劃退休");
    expect(c.prompt).toContain("預算");
    c = run(c, dd, "兩三萬");
    expect(c.prompt).toContain("範圍");
    c = run(c, dd, "每月兩萬", "跳過");
    expect(c.phase).toBe("review");
    const r = await executeDraft(c.draft);
    const s = await get("customers", r.customerId!);
    expect(s).toMatchObject({ name: "陳志瑋", gender: "男", phone: "0900-000-123", line: "0900000123", birthday: "1986-03-05", occupation: "業務", city: "新北", family: "未婚", source: "活動認識", budgetMax: 20000, budgetPeriod: "month" });
    expect(s?.needSummary).toContain("退休");
  });

  it("語音說「是陳不是程」也能改字；同名客戶會提醒", async () => {
    await saveCustomer({ ...blankCustomer(), name: "陳志偉" } as never);
    const dd = await data();
    let c = run(startConversation("customer"), dd, "我的客戶叫程志偉");
    c = run(c, dd, "是陳不是程");
    expect(c.intake?.nameCheck?.name).toBe("陳志偉");
    expect(c.prompt).toContain("同名客戶");
  });

  it("金額沒有說每月或每年會再問；確認建立時會一起保存待確認的值", async () => {
    const dd = await data();
    let c = run(startConversation("customer"), dd, "林小姐", "跳過", "對");
    // 跳到預算
    while (c.intake?.field !== "budget") c = run(c, dd, "跳過");
    c = run(c, dd, "三萬");
    expect(c.prompt).toContain("每月、每年");
    c = run(c, dd, "一年");
    expect(c.prompt).toContain("下一次");
    c = run(c, dd, "確認建立");
    const r = await executeDraft(c.draft);
    expect(await get("customers", r.customerId!)).toMatchObject({ name: "林小姐", gender: "女", budgetMax: 30000, budgetPeriod: "year" });
  });
});

// 匿名示範資料：只寫入「示範資料」工作空間，和正式資料完全分開。
// 姓名、電話、Email 都是虛構（電話 0900-000-xxx、Email 使用 example.com 保留網域）。
import { addDays, addMonths, today } from "./dates";
import { DEMO_WS, clearWorkspace, getSession, list, setWorkspace } from "./db";
import {
  ensureDefaultTags,
  getSettings,
  saveAppointment,
  saveContactLog,
  saveCustomer,
  saveCustomTask,
  saveOpportunity,
  saveProduct,
  saveReferral,
  saveRelationship,
  saveServiceCase,
  blankCustomer,
  blankProduct,
  createTag,
  moveStage,
  setDealStatus,
} from "./store";
import type { Grade, ID } from "./types";

export async function loadDemoData() {
  if (getSession().workspaceId !== DEMO_WS) setWorkspace(DEMO_WS);
  await clearWorkspace(DEMO_WS);
  await getSettings();
  await ensureDefaultTags();
  const tags = await list("tags");
  const T = (name: string) => {
    const t = tags.find((x) => x.name === name);
    if (!t) throw new Error("缺少標籤 " + name);
    return t.id;
  };
  const scenarioCommute = (await createTag("通勤", "scenario")).id;
  const scenarioFamily = (await createTag("家庭出遊", "scenario")).id;
  const hasCar = (await createTag("已有駕照", "custom")).id;
  const smoker = (await createTag("吸菸者", "custom")).id;

  const t = today();
  const people: [string, Grade, string, string[], string[], string[], string, number | null][] = [
    ["陳示範", "A", "1988-03-12", ["上班族", "家庭族群"], ["教育基金", "醫療保障"], ["教育基金"], "育兒期", 5000],
    ["林範例", "A", "1975-11-30", ["企業主"], ["資產累積", "稅務規劃", "資產傳承"], ["資產傳承"], "子女成長期", 50000],
    ["黃測試", "B", "1996-07-08", ["社會新鮮人", "單身族群"], ["資產累積", "意外保障"], ["資產累積"], "社會新鮮人", 3000],
    ["張樣本", "B", "1960-01-31", ["退休族群"], ["健康管理", "醫療保障"], ["健康管理"], "退休期", 8000],
    ["李虛構", "C", "1992-02-29", ["上班族"], ["首次購屋"], ["首次購屋"], "新婚期", null],
    ["王匿名", "C", "1983-12-31", ["上班族", "單身族群"], ["退休規劃", "資產累積"], ["退休規劃"], "單身工作期", 20000],
    ["吳假名", "D", "2003-05-20", ["學生"], ["學習成長"], [], "求學期", 1000],
    ["周代號", "D", "1970-08-15", ["自營商"], ["創業需求", "現金流需求"], ["創業需求"], "空巢期", 15000],
    ["趙示例", "A", "1991-09-09", ["上班族", "新婚夫妻"], ["汽車換購", "意外保障"], ["汽車換購"], "新婚期", 1200000],
    ["孫測資", "B", "1985-04-04", ["家庭族群", "新手父母"], ["醫療保障", "教育基金"], ["醫療保障"], "育兒期", 4000],
  ];
  const ids: ID[] = [];
  for (const [i, [name, grade, birthday, segs, needs, primary, lifeStage, budget]] of people.entries()) {
    const created = addDays(t, -60 - i * 3);
    const c = await saveCustomer({
      ...blankCustomer(),
      name,
      grade,
      birthday,
      phone: `0900-000-${String(101 + i).padStart(3, "0")}`,
      email: `demo${i + 1}@example.com`,
      city: ["台北市", "新北市", "台中市", "高雄市", "桃園市"][i % 5],
      occupation: ["工程師", "企業負責人", "行政助理", "退休教師", "設計師", "會計師", "大學生", "餐飲業", "業務", "護理師"][i],
      source: ["朋友介紹", "社群", "講座", "舊客戶轉介", "陌生開發"][i % 5],
      segmentTagIds: segs.map(T),
      needTagIds: needs.map(T),
      primaryNeedTagIds: primary.map(T),
      scenarioTagIds: i === 8 ? [scenarioCommute, scenarioFamily] : i === 0 ? [scenarioFamily] : [],
      interestTagIds: i === 8 ? [hasCar] : i === 5 ? [smoker] : [],
      lifeStage,
      budgetMax: budget,
      budgetPeriod: i === 8 ? "once" : "month",
      budgetCurrency: "TWD",
      marketingConsent: i !== 7,
      doNotContact: false,
      contactPaused: i === 6,
      firstContactBase: created,
      note: "（示範資料）",
    });
    ids.push(c.id);
  }

  // 聯繫紀錄：有效與無效混合，讓定聯狀態有逾期、今日、即將到期
  const logs: [number, number, string, boolean][] = [
    [0, -9, "聯繫成功", true],
    [1, -7, "聯繫成功", true],
    [2, -12, "聯繫成功", true],
    [2, -2, "未接電話", false],
    [3, -40, "聯繫成功", true],
    [5, -95, "聯繫成功", true],
    [8, -5, "聯繫成功", true],
    [9, -16, "聯繫成功", true],
    [9, -1, "已讀未回", false],
  ];
  for (const [ci, d, result, eff] of logs) {
    await saveContactLog({
      customerId: ids[ci],
      at: new Date(Date.parse(addDays(t, d) + "T10:00:00+08:00")).toISOString(),
      channel: "電話",
      result: result as never,
      effective: eff,
      content: "（示範）近況關心與需求確認",
      attachmentIds: [],
    });
  }

  // 商品
  const prod = async (p: Partial<ReturnType<typeof blankProduct>>) => (await saveProduct({ ...blankProduct(), ...p } as ReturnType<typeof blankProduct>)).id;
  const p1 = await prod({ name: "示範醫療保障方案", category: "保險", brand: "示範品牌", price: 2500, pricePeriod: "month", segmentTagIds: [T("上班族"), T("家庭族群")], needTagIds: [T("醫療保障"), T("意外保障")], lifeStages: ["育兒期", "新婚期", "單身工作期"], ageMin: 18, ageMax: 65, excludeTagIds: [smoker], intro: "示範用商品，非真實商品。", pros: "保障範圍廣\n理賠流程單純", cons: "保費隨年齡調整", risks: "條款以實際契約為準", status: "active" });
  const p2 = await prod({ name: "示範子女教育儲蓄計畫", category: "金融商品", price: 3000, pricePeriod: "month", segmentTagIds: [T("家庭族群"), T("上班族")], needTagIds: [T("教育基金"), T("資產累積")], lifeStages: ["育兒期", "子女成長期"], pros: "專款專用", cons: "提前解約有損失", status: "active" });
  const p3 = await prod({ name: "示範長照安心方案", category: "保險", price: 6000, pricePeriod: "month", segmentTagIds: [T("準退休族群"), T("退休族群")], needTagIds: [T("健康管理"), T("醫療保障")], lifeStages: ["準退休", "退休期"], ageMin: 40, ageMax: 75, status: "active" });
  const p4 = await prod({ name: "示範城市小休旅", category: "汽車", brand: "示範車廠", price: 1150000, pricePeriod: "once", segmentTagIds: [T("上班族"), T("新婚夫妻"), T("家庭族群")], needTagIds: [T("汽車換購"), T("交通通勤")], scenarioTagIds: [scenarioCommute, scenarioFamily], requiredTagIds: [hasCar], lifeStages: ["新婚期", "育兒期"], pros: "油耗低\n空間大", cons: "後座較窄", status: "active" });
  const p5 = await prod({ name: "示範退休理財顧問", category: "顧問服務", price: 12000, pricePeriod: "year", segmentTagIds: [T("上班族"), T("高資產客戶"), T("企業主")], needTagIds: [T("退休規劃"), T("資產累積")], lifeStages: ["單身工作期", "子女成長期", "準退休"], status: "active" });
  const p6 = await prod({ name: "示範理財入門課程", category: "課程", price: 2400, pricePeriod: "once", segmentTagIds: [T("學生"), T("社會新鮮人")], needTagIds: [T("資產累積"), T("學習成長")], lifeStages: ["求學期", "社會新鮮人"], status: "active" });
  await prod({ name: "示範舊款方案（已停售）", category: "保險", price: 1800, pricePeriod: "month", segmentTagIds: [T("上班族")], needTagIds: [T("醫療保障")], status: "inactive" });
  const p8 = await prod({ name: "示範企業傳承規劃", category: "顧問服務", price: 60000, pricePeriod: "year", segmentTagIds: [T("企業主")], needTagIds: [T("資產傳承"), T("稅務規劃"), T("資產累積")], lifeStages: ["子女成長期", "空巢期", "準退休"], status: "active" });

  // 銷售機會（含已成交、多機會同一客戶）
  const opp = async (customer: number, name: string, stage: number, amount: number, product: ID, extra: Record<string, unknown> = {}) =>
    saveOpportunity({ name, customerId: ids[customer], productId: product, stage, amount, currency: "TWD", status: "進行中", nextFollowUpDate: addDays(t, 2), ...extra } as never);
  await opp(0, "陳示範－子女教育規劃", 4, 36000, p2, { expectedCloseDate: addDays(t, 10) });
  await opp(0, "陳示範－家庭醫療保障", 2, 30000, p1);
  await opp(1, "林範例－企業傳承", 6, 60000, p8, { expectedCloseDate: addDays(t, 5) });
  const o4 = await opp(8, "趙示例－購車", 5, 1150000, p4);
  await opp(3, "張樣本－長照規劃", 3, 72000, p3, { nextFollowUpDate: addDays(t, -2) });
  await opp(5, "王匿名－退休顧問", 1, 12000, p5);
  // 成交：o4 一路推進到成交
  await moveStage(o4.id, 6);
  await moveStage(o4.id, 7);
  await setDealStatus(o4.id, "已成交");
  await opp(9, "孫測資－醫療保障", 7, 28000, p1, { status: "已成交" });
  await opp(2, "黃測試－理財課程", 3, 2400, p6, { status: "未成交", lostReason: "預算考量" });

  // 服務案件
  await saveServiceCase({ customerId: ids[1], title: "保單資料變更協助", stage: 2, priority: "P1", status: "處理中", openedAt: addDays(t, -1), dueDate: t, gifts: [], attachmentIds: [] });
  await saveServiceCase({ customerId: ids[3], title: "理賠文件準備", stage: 3, priority: "P2", status: "等待客戶", openedAt: addDays(t, -6), dueDate: addDays(t, -1), gifts: [], attachmentIds: [] });
  await saveServiceCase({ customerId: ids[7], title: "年度保障檢視（客戶拒絕行銷，仍提供售後服務）", stage: 1, priority: "P3", status: "待處理", openedAt: addDays(t, -2), dueDate: addDays(t, 3), gifts: [], attachmentIds: [] });
  await saveServiceCase({ customerId: ids[9], title: "交車後回訪", stage: 6, priority: "P4", status: "已完成", openedAt: addDays(t, -20), dueDate: addDays(t, -10), satisfaction: 5, feedback: "服務很細心", gifts: [{ kind: "感謝卡", date: addDays(t, -9), note: "手寫感謝卡" }], attachmentIds: [] });

  // 人脈與轉介
  await saveRelationship({ fromCustomerId: ids[0], toCustomerId: ids[9], type: "朋友" });
  await saveRelationship({ fromCustomerId: ids[1], toCustomerId: ids[7], type: "商業夥伴" });
  await saveRelationship({ fromCustomerId: ids[4], toCustomerId: ids[8], type: "同事" });
  await saveReferral({ referrerId: ids[0], referredCustomerId: ids[9], referredName: "孫測資", status: "已成交", consent: true });
  await saveReferral({ referrerId: ids[1], referredName: "（未建檔）示範友人甲", status: "尚未取得聯繫同意", consent: false });
  await saveReferral({ referrerId: ids[8], referredName: "（未建檔）示範同事乙", referredPhone: "0900-000-999", status: "待聯繫", consent: true });

  // 預約與自訂待辦
  await saveAppointment({ title: "需求訪談", customerId: ids[0], date: t, time: "14:00", durationMin: 60, location: "客戶公司附近咖啡廳" });
  await saveAppointment({ title: "方案說明", customerId: ids[1], date: addDays(t, 2), time: "10:30", durationMin: 90, location: "視訊" });
  await saveAppointment({ title: "年度檢視", customerId: ids[3], date: addMonths(t, 1), time: "15:00" });
  await saveCustomTask({ title: "準備下週講座資料", category: "自訂待辦", dueDate: addDays(t, 4), done: false });
  return ids.length;
}

export async function clearDemoData() {
  await clearWorkspace(DEMO_WS);
}


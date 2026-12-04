import { describe, expect, it } from "vitest";
import { convertPrice, levelOf, recommend, recommendForCustomer, customersForProduct } from "../lib/recommend";
import type { Customer, Product, Tag } from "../lib/types";

const tag = (id: string, group: Tag["group"], extra: Partial<Tag> = {}) => ({ id, name: id, group, active: true, ...extra }) as Tag;
const tags = [tag("上班族", "segment"), tag("學生", "segment"), tag("醫療", "need"), tag("意外", "need"), tag("退休", "need"), tag("吸菸", "custom"), tag("駕照", "custom"), tag("通勤", "scenario"), tag("停用", "need", { active: false })];

const cust = (p: Partial<Customer> = {}) =>
  ({
    id: "c",
    name: "c",
    grade: "B",
    birthday: "1990-01-01",
    segmentTagIds: ["上班族"],
    needTagIds: ["醫療", "意外"],
    primaryNeedTagIds: ["醫療"],
    interestTagIds: [],
    scenarioTagIds: ["通勤"],
    lifeStage: "育兒期",
    budgetMax: 3000,
    budgetPeriod: "month",
    budgetCurrency: "TWD",
    rejectedCategories: [],
    ...p,
  }) as Customer;

const prod = (p: Partial<Product> = {}) =>
  ({
    id: "p",
    name: "p",
    category: "健康商品",
    status: "active",
    price: 2500,
    pricePeriod: "month",
    currency: "TWD",
    segmentTagIds: ["上班族"],
    notSuitableSegmentTagIds: [],
    needTagIds: ["醫療", "意外"],
    excludeTagIds: [],
    requiredTagIds: [],
    scenarioTagIds: ["通勤"],
    lifeStages: ["育兒期"],
    photoIds: [],
    ...p,
  }) as Product;

const ON = "2026-12-04";

describe("推薦分數", () => {
  it("全部符合 = 100 分、高度符合", () => {
    const r = recommend(cust(), prod(), tags, ON);
    expect(r.score).toBe(100);
    expect(r.level).toBe("高度符合");
    expect(r.excluded).toBe(false);
  });
  it("需求加權：只符合主要需求得 30 分（3/4×40），只符合次要需求得 10 分", () => {
    expect(recommend(cust(), prod({ needTagIds: ["醫療"] }), tags, ON).parts.needs.points).toBe(30);
    expect(recommend(cust(), prod({ needTagIds: ["意外"] }), tags, ON).parts.needs.points).toBe(10);
  });
  it("預算未填不給分且標示待確認", () => {
    const r = recommend(cust({ budgetMax: null }), prod(), tags, ON);
    expect(r.parts.budget.points).toBe(0);
    expect(r.parts.budget.status).toBe("待確認");
    expect(r.score).toBe(80);
  });
  it("缺資料一律待確認，不當作符合", () => {
    const r = recommend(cust({ needTagIds: [], primaryNeedTagIds: [], segmentTagIds: [], lifeStage: "", scenarioTagIds: [] }), prod(), tags, ON);
    expect(r.score).toBe(20);
    expect(r.missing.length).toBeGreaterThanOrEqual(4);
  });
  it("預算略超 20% 內給一半，超過不給分", () => {
    expect(recommend(cust(), prod({ price: 3500 }), tags, ON).parts.budget.points).toBe(10);
    expect(recommend(cust(), prod({ price: 4000 }), tags, ON).parts.budget.points).toBe(0);
  });
  it("幣別不同或一次性 vs 月繳不可比較 → 待確認", () => {
    expect(recommend(cust(), prod({ currency: "USD" }), tags, ON).parts.budget.status).toBe("待確認");
    expect(recommend(cust(), prod({ pricePeriod: "once" }), tags, ON).parts.budget.status).toBe("待確認");
  });
  it("年繳換算成月繳比較", () => {
    expect(convertPrice(24000, "year", "month")).toBe(2000);
    expect(convertPrice(100, "month", "year")).toBe(1200);
    expect(convertPrice(100, "once", "month")).toBeNull();
    expect(recommend(cust(), prod({ price: 24000, pricePeriod: "year" }), tags, ON).parts.budget.status).toBe("符合");
  });
  it("停用的標籤不列入比對", () => {
    const r = recommend(cust({ needTagIds: ["停用"], primaryNeedTagIds: [] }), prod({ needTagIds: ["停用"] }), tags, ON);
    expect(r.parts.needs.status).toBe("待確認");
  });
  it("分級", () => {
    expect(levelOf(80)).toBe("高度符合");
    expect(levelOf(79)).toBe("值得了解");
    expect(levelOf(60)).toBe("值得了解");
    expect(levelOf(59)).toBe("需進一步確認");
    expect(levelOf(40)).toBe("需進一步確認");
    expect(levelOf(39)).toBe("暫不優先推薦");
  });
});

describe("硬性排除條件", () => {
  it("商品停用", () => expect(recommend(cust(), prod({ status: "inactive" }), tags, ON).excluded).toBe(true));
  it("排除標籤", () => expect(recommend(cust({ interestTagIds: ["吸菸"] }), prod({ excludeTagIds: ["吸菸"] }), tags, ON).exclusions[0]).toContain("吸菸"));
  it("不適合族群", () => expect(recommend(cust(), prod({ notSuitableSegmentTagIds: ["上班族"] }), tags, ON).excluded).toBe(true));
  it("必要資格", () => {
    expect(recommend(cust(), prod({ requiredTagIds: ["駕照"] }), tags, ON).excluded).toBe(true);
    expect(recommend(cust({ interestTagIds: ["駕照"] }), prod({ requiredTagIds: ["駕照"] }), tags, ON).excluded).toBe(false);
  });
  it("年齡限制；沒生日則待確認不排除", () => {
    expect(recommend(cust({ birthday: "2010-01-01" }), prod({ ageMin: 18 }), tags, ON).excluded).toBe(true);
    const r = recommend(cust({ birthday: "" }), prod({ ageMin: 18 }), tags, ON);
    expect(r.excluded).toBe(false);
    expect(r.missing.join()).toContain("生日");
  });
  it("客戶拒絕的類別", () => expect(recommend(cust({ rejectedCategories: ["健康商品"] }), prod(), tags, ON).excluded).toBe(true));
  it("排除即使 100 分也排在最後", () => {
    const list = recommendForCustomer(cust(), [prod({ id: "a", status: "inactive" }), prod({ id: "b", needTagIds: ["退休"] })], tags, ON);
    expect(list.map((x) => x.productId)).toEqual(["b", "a"]);
  });
  it("受監管商品提示需專業確認", () => {
    expect(recommend(cust(), prod({ category: "保險" }), tags, ON).regulated).toBe(true);
  });
});

describe("雙向比對與重算", () => {
  it("客戶資料變更後分數跟著變", () => {
    const p = prod();
    const before = recommend(cust({ segmentTagIds: ["學生"] }), p, tags, ON).score;
    const after = recommend(cust(), p, tags, ON).score;
    expect(after - before).toBe(25);
  });
  it("商品 → 適合客戶", () => {
    const list = customersForProduct(prod(), [cust({ id: "x", segmentTagIds: ["學生"] }), cust({ id: "y" })], tags, ON);
    expect(list[0].customerId).toBe("y");
  });
});

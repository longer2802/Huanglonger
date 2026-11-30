import { describe, expect, it } from "vitest";
import { chineseToNumber, duplicateNotes, parseSpokenMenu } from "../lib/voiceMenu";

const pairs = (t: string) => parseSpokenMenu(t).map((i) => [i.name, i.price]);

describe("中文數字", () => {
  it.each([
    ["一百一十", 110], ["一百一", 110], ["九十五", 95], ["十五", 15], ["兩百", 200], ["兩百五", 250],
    ["一千二", 1200], ["一百零五", 105], ["一一零", 110], ["九五", 95], ["三十", 30], ["六十五", 65],
  ])("%s → %d", (s, n) => expect(chineseToNumber(s)).toBe(n));
});

describe("單筆", () => {
  it.each([
    ["雞腿飯一百一十元", "雞腿飯", 110],
    ["排骨飯九十五", "排骨飯", 95],
    ["珍珠奶茶六十五塊", "珍珠奶茶", 65],
    ["大杯紅茶三十", "大杯紅茶", 30],
    ["中杯紅茶二十五", "中杯紅茶", 25],
    ["三杯雞飯一百二十元", "三杯雞飯", 120],
    ["四季春茶三十五元", "四季春茶", 35],
    ["八寶冰六十元", "八寶冰", 60],
    ["五穀飯八十塊錢", "五穀飯", 80],
    ["雞腿飯110元", "雞腿飯", 110],
    ["雞腿飯 110", "雞腿飯", 110],
    ["十全大補湯一百五十元", "十全大補湯", 150],
    ["那個雞排便當是九十元", "雞排便當", 90],
  ])("%s", (t, name, price) => expect(pairs(t)).toEqual([[name, price]]));
});

describe("多筆連續", () => {
  it("逗號分隔", () => {
    expect(pairs("雞腿飯一百一十元，排骨飯九十五元，滷肉飯六十五元，紅茶二十五元。")).toEqual([
      ["雞腿飯", 110], ["排骨飯", 95], ["滷肉飯", 65], ["紅茶", 25],
    ]);
  });
  it("語音沒有標點，靠單位切開", () => {
    expect(pairs("雞腿飯一百一十元排骨飯九十五元三杯雞飯一百二十元")).toEqual([["雞腿飯", 110], ["排骨飯", 95], ["三杯雞飯", 120]]);
  });
  it("沒有標點也沒有單位（阿拉伯數字）", () => {
    expect(pairs("雞腿飯110排骨飯95四季春茶35")).toEqual([["雞腿飯", 110], ["排骨飯", 95], ["四季春茶", 35]]);
  });
  it("沒有標點也沒有單位（中文數字）", () => {
    expect(pairs("雞腿飯一百一十排骨飯九十五")).toEqual([["雞腿飯", 110], ["排骨飯", 95]]);
  });
  it("連接詞「然後、還有」", () => {
    expect(pairs("珍珠奶茶六十五然後大杯紅茶三十還有八寶冰六十")).toEqual([["珍珠奶茶", 65], ["大杯紅茶", 30], ["八寶冰", 60]]);
  });
  it("空白分隔（鍵盤聽寫常見）", () => {
    expect(pairs("雞腿飯 110 排骨飯 95")).toEqual([["雞腿飯", 110], ["排骨飯", 95]]);
  });
});

describe("待確認", () => {
  it("沒有價格", () => {
    const r = parseSpokenMenu("牛肉麵");
    expect(r).toEqual([{ name: "牛肉麵", price: null, issues: ["沒有聽到價格"] }]);
  });
  it("只有價格", () => {
    const r = parseSpokenMenu("一百一十元");
    expect(r[0].name).toBe("");
    expect(r[0].issues).toContain("沒有聽到品名");
  });
  it("價格偏高", () => {
    expect(parseSpokenMenu("合菜三千元")[0].issues).toContain("價格偏高，請確認");
  });
});

describe("重複提醒", () => {
  it("同名同價／同名不同價", () => {
    const n = duplicateNotes([
      { id: "a", name: "紅茶", price: 30, issues: [] },
      { id: "b", name: "紅茶", price: 30, issues: [] },
      { id: "c", name: "綠茶", price: 25, issues: [] },
      { id: "d", name: "綠茶", price: 30, issues: [] },
    ]);
    expect(n.get("a")).toBe("重複的品項");
    expect(n.get("c")).toMatch(/同名但價格不同/);
  });
});

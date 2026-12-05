import { describe, expect, it } from "vitest";
import { cnToNumber, normalizeText, parseAmount } from "../voice/normalize";
import { parseTime, parseWhen } from "../voice/datetime";

// 2026-12-05 是星期六
const NOW = "2026-12-05";

describe("中文數字與金額", () => {
  it.each([
    ["四十五", 45], ["十五", 15], ["兩萬", 20000], ["一萬五", 15000], ["一萬五千", 15000], ["兩千五", 2500], ["三百五", 350], ["十萬", 100000], ["一百二十", 120], ["2萬", null],
  ])("%s → %s", (s, n) => {
    if (n === null) return;
    expect(cnToNumber(s)).toBe(n);
  });
  it.each([["每個月預算兩萬元", 20000], ["改成一萬五", 15000], ["2萬元", 20000], ["1.5萬", 15000], ["15000元", 15000], ["三千塊", 3000]])("%s → %s", (s, n) => {
    expect(parseAmount(s)).toBe(n);
  });
  it("簡體轉正體、周轉週但保留周姓", () => {
    expect(normalizeText("下周三约他见面")).toBe("下週三約他見面");
    expect(normalizeText("周小姐预算两万")).toBe("周小姐預算兩萬");
  });
});

describe("DateTimeParser", () => {
  const d = (s: string) => parseWhen(normalizeText(s), NOW);
  it.each([
    ["今天", "2026-12-05"], ["明天", "2026-12-06"], ["後天", "2026-12-07"], ["大後天", "2026-12-08"],
    ["下週一", "2026-12-07"], ["下禮拜三", "2026-12-09"], ["下週日", "2026-12-13"], ["這個星期五", "2026-12-04"],
    ["三天後", "2026-12-08"], ["兩週後", "2026-12-19"], ["月底", "2026-12-31"], ["每月15號", "2026-12-15"],
    ["12月20號", "2026-12-20"], ["1月3日", "2027-01-03"],
  ])("%s → %s", (s, date) => {
    expect(d(s)?.date).toBe(date);
  });
  it("這個星期五已過去要提醒", () => {
    expect(d("這個星期五")?.warnings.join()).toContain("已經過去");
  });
  it.each([["下午兩點", "14:00"], ["晚上七點半", "19:30"], ["上午九點", "09:00"], ["14點30分", "14:30"], ["14:30", "14:30"], ["下午3點", "15:00"]])("%s → %s", (s, t) => {
    expect(parseTime(normalizeText(s))?.time).toBe(t);
  });
  it("下週找時間只給區間，不指定日期", () => {
    const w = d("下週找時間聯繫李小姐");
    expect(w?.kind).toBe("window");
    expect(w?.date).toBeUndefined();
    expect([w?.windowStart, w?.windowEnd]).toEqual(["2026-12-07", "2026-12-13"]);
  });
  it("下個月是區間", () => {
    const w = d("下個月再聊");
    expect([w?.kind, w?.windowStart, w?.windowEnd]).toEqual(["window", "2027-01-01", "2027-01-31"]);
  });
  it("日期＋時間", () => {
    const w = d("下禮拜三下午兩點約他見面");
    expect([w?.date, w?.time]).toEqual(["2026-12-09", "14:00"]);
    expect(w?.label).toBe("2026/12/9（三） 14:00");
  });
  it("沒有時間標示時間待確認", () => {
    expect(d("下週三見面")?.label).toContain("時間待確認");
  });
});

import { describe, expect, it } from "vitest";
import { addCycle, applyContactLogs, computeNextContact, contactStatus, defaultEffective, DEFAULT_GRADE_CYCLES } from "../lib/contact";
import { addMonths, ageOn, nextBirthday } from "../lib/dates";
import type { ContactLog, Customer } from "../lib/types";

const base = { lastEffectiveContactAt: "", firstContactBase: "", createdAt: "2026-01-01T02:00:00.000Z" };

describe("ABCD 定聯週期", () => {
  it("A 級 = 有效聯繫後 7 天", () => {
    expect(computeNextContact({ ...base, grade: "A", lastEffectiveContactAt: "2026-12-04" })).toBe("2026-12-11");
  });
  it("B 級 = 14 天，跨年度", () => {
    expect(computeNextContact({ ...base, grade: "B", lastEffectiveContactAt: "2026-12-25" })).toBe("2027-01-08");
  });
  it("C 級 = 3 個日曆月，月底對齊", () => {
    expect(computeNextContact({ ...base, grade: "C", lastEffectiveContactAt: "2026-11-30" })).toBe("2027-02-28");
    expect(computeNextContact({ ...base, grade: "C", lastEffectiveContactAt: "2027-11-30" })).toBe("2028-02-29"); // 閏年
    expect(computeNextContact({ ...base, grade: "C", lastEffectiveContactAt: "2026-01-31" })).toBe("2026-04-30");
  });
  it("D 級 = 6 個日曆月，跨年度", () => {
    expect(computeNextContact({ ...base, grade: "D", lastEffectiveContactAt: "2026-08-31" })).toBe("2027-02-28");
    expect(computeNextContact({ ...base, grade: "D", lastEffectiveContactAt: "2026-12-15" })).toBe("2027-06-15");
  });
  it("沒有有效聯繫時以首次起算日，再沒有以建立日（台北時區）", () => {
    expect(computeNextContact({ ...base, grade: "A", firstContactBase: "2026-03-01" })).toBe("2026-03-08");
    // 2025-12-31T17:00Z 在台北已是 2026-01-01
    expect(computeNextContact({ ...base, grade: "A", createdAt: "2025-12-31T17:00:00.000Z" })).toBe("2026-01-08");
  });
  it("自訂週期", () => {
    expect(addCycle("2026-01-31", { unit: "month", n: 1 })).toBe("2026-02-28");
    expect(addCycle("2026-01-01", { unit: "day", n: 30 })).toBe("2026-01-31");
  });
  it("addMonths 負數也正確", () => {
    expect(addMonths("2026-03-31", -1)).toBe("2026-02-28");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
  });
});

describe("聯繫狀態", () => {
  const c = { doNotContact: false, marketingConsent: true, contactPaused: false, deletedAt: null };
  it("尚未到期／即將到期／今日／逾期", () => {
    expect(contactStatus({ ...c, nextContactDate: "2026-12-20" }, 3, "2026-12-04")).toBe("尚未到期");
    expect(contactStatus({ ...c, nextContactDate: "2026-12-07" }, 3, "2026-12-04")).toBe("即將到期");
    expect(contactStatus({ ...c, nextContactDate: "2026-12-04" }, 3, "2026-12-04")).toBe("今日應聯繫");
    expect(contactStatus({ ...c, nextContactDate: "2026-12-01" }, 3, "2026-12-04")).toBe("已逾期");
  });
  it("提醒天數可調整", () => {
    expect(contactStatus({ ...c, nextContactDate: "2026-12-10" }, 7, "2026-12-04")).toBe("即將到期");
  });
  it("暫停與拒絕", () => {
    expect(contactStatus({ ...c, contactPaused: true, nextContactDate: "2026-12-01" }, 3, "2026-12-04")).toBe("暫停聯繫");
    expect(contactStatus({ ...c, doNotContact: true, nextContactDate: "2026-12-01" }, 3, "2026-12-04")).toBe("拒絕聯繫");
    expect(contactStatus({ ...c, marketingConsent: false, nextContactDate: "2026-12-01" }, 3, "2026-12-04")).toBe("拒絕聯繫");
  });
});

describe("有效聯繫才重算", () => {
  const cust = { id: "c1", grade: "A", lastEffectiveContactAt: "", firstContactBase: "2026-11-01", createdAt: base.createdAt, nextContactDate: "2026-11-08" } as unknown as Customer;
  const log = (at: string, effective: boolean, result = "聯繫成功") => ({ customerId: "c1", at, effective, result }) as unknown as ContactLog;
  it("未接電話不重算", () => {
    expect(defaultEffective("未接電話")).toBe(false);
    expect(defaultEffective("已讀未回")).toBe(false);
    const r = applyContactLogs(cust, [log("2026-12-01T03:00:00Z", false, "未接電話")], { gradeCycles: DEFAULT_GRADE_CYCLES });
    expect(r.nextContactDate).toBe("2026-11-08");
  });
  it("有效聯繫重算，取最近一次", () => {
    const r = applyContactLogs(cust, [log("2026-11-20T03:00:00Z", true), log("2026-12-01T03:00:00Z", true), log("2026-12-03T03:00:00Z", false)], { gradeCycles: DEFAULT_GRADE_CYCLES });
    expect(r.lastEffectiveContactAt).toBe("2026-12-01");
    expect(r.nextContactDate).toBe("2026-12-08");
  });
});

describe("生日與年齡", () => {
  it("年齡依生日計算", () => {
    expect(ageOn("1990-12-05", "2026-12-04")).toBe(35);
    expect(ageOn("1990-12-04", "2026-12-04")).toBe(36);
  });
  it("2/29 生日在平年為 2/28", () => {
    expect(nextBirthday("1992-02-29", "2027-01-10")).toBe("2027-02-28");
    expect(nextBirthday("1992-02-29", "2027-12-10")).toBe("2028-02-29");
  });
});

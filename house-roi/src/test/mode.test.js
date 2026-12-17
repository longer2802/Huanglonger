import { describe, it, expect } from "vitest";
import { analyze, maxPrice, modeVerdict, MODE_INFO } from "../hr/finance.js";

// 匿名測試案例：一般收租物件與短期價差物件
const rental = {
  name: "測試物件", price: 10000000, downPayment: 3000000, loanRate: 2.2, loanYears: 30, graceYears: 0, repayType: "annuity",
  rent: 40000, vacancyMonths: 1, opex: { other: 30000 }, capex: 0, rentalTax: 0, rentGrowth: 0, expenseGrowth: 0, holdYears: 10,
  appreciation: 2, buyCosts: { other: 300000 }, initCosts: {}, targets: { netYield: 3, monthlyCF: 0, coc: 3, flipProfit: 500000, flipYield: 10 },
};
const flip = { ...rental, holdYears: 2, salePrice: 11500000, sellTax: 200000 };

describe("投資模式評估", () => {
  it("三種模式都有名稱與說明", () => {
    for (const k of ["A", "B", "C"]) expect(MODE_INFO[k].name && MODE_INFO[k].short).toBeTruthy();
  });
  it("獲利來源拆解加總等於第 H 年累計淨利", () => {
    for (const p of [rental, flip]) {
      const { m } = analyze(p);
      const b = m.breakdown;
      expect(b.cashflow + b.principal + b.appreciation + b.costs).toBeCloseTo(m.profitH, 0);
    }
  });
  it("輸入預估出售總價時，以第 H 年賣到該價推算隱含年漲跌", () => {
    const { m } = analyze(flip);
    expect(m.impliedGrowth).toBeCloseTo(Math.pow(1.15, 1 / 2) - 1, 6);
    expect(m.annualizedH).toBeCloseTo(Math.pow(1 + m.roiH, 1 / 2) - 1, 9);
  });
  it("不含增值 IRR 低於含增值 IRR（房價上漲時）", () => {
    const { m } = analyze(rental);
    expect(m.irrNoAppr).toBeLessThan(m.irr);
  });
  it("價差型：判斷出售淨利與年化報酬兩項目標", () => {
    const v = modeVerdict(analyze({ ...flip, mode: "A" }));
    expect(v.mode).toBe("A");
    expect(v.checks.map((c) => c.label).join()).toMatch(/出售淨利/);
    expect(v.checks.map((c) => c.label).join()).toMatch(/年化報酬/);
    expect(v.level).toBe(v.checks.every((c) => c.pass) ? "good" : "mid");
  });
  it("價差型：出售淨利為負時判為不適合", () => {
    const v = modeVerdict(analyze({ ...flip, salePrice: 9000000, mode: "A" }));
    expect(v.level).toBe("bad");
    expect(v.title).toMatch(/不適合/);
  });
  it("收租型：包含 DSCR 檢查，負現金流且 DSCR<1 判為不適合", () => {
    const ok = modeVerdict(analyze({ ...rental, mode: "B" }));
    expect(ok.checks.some((c) => /DSCR/.test(c.label))).toBe(true);
    const bad = modeVerdict(analyze({ ...rental, rent: 15000, mode: "B" }));
    expect(bad.level).toBe("bad");
  });
  it("雙收益：檢查 IRR 是否達折現率", () => {
    const v = modeVerdict(analyze({ ...rental, mode: "C" }));
    expect(v.checks.some((c) => /IRR/.test(c.label))).toBe(true);
  });
  it("價差型反推買價：出售淨利／年化報酬兩種目標", () => {
    const a = maxPrice(flip, "flipProfit", 500000);
    expect(a.ok).toBe(true);
    expect(a.profitH).toBeGreaterThanOrEqual(499000);
    const b = maxPrice(flip, "flipYield", 10);
    expect(b.ok).toBe(true);
    expect(b.annualizedH).toBeGreaterThanOrEqual(0.0999);
    const c = maxPrice({ ...flip, salePrice: 0 }, "flipProfit", 500000);
    expect(c.ok).toBe(false);
    expect(c.reason).toMatch(/預估出售總價/);
  });
});

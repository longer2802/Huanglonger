import { describe, it, expect } from "vitest";
import { analyze, stressTest } from "../hr/finance.js";

// 匿名測試案例：自備款購屋、額外貸款第 1 年主動提前還款
const base = {
  name: "測試物件", price: 9550000, downPayment: 5050000, loanRate: 2.88, loanYears: 30, graceYears: 0, repayType: "annuity",
  rent: 36000, vacancyMonths: 1, opex: { other: 1668 }, capex: 0, rentalTax: 0, rentGrowth: 0, expenseGrowth: 0, holdYears: 10,
  buyCosts: { other: 362500 }, initCosts: {}, lifeIns: { amount: 200000, years: 20, rate: 2.5 },
};
const withPre = (pp) => ({ ...base, extraLoans: [{ name: "額外貸款", amount: 2500000, rate: 2.88, years: 15, graceYears: 0, type: "annuity", prepayments: pp }] });
const A = analyze(withPre([{ year: 1, amount: 1200000 }]));
const B = analyze(withPre([]));

describe("主動提前還款：營運現金流與實際現金流分開", () => {
  it("第 1 年實際現金流＝營運現金流－提前還款", () => {
    expect(A.m.prepay1).toBe(1200000);
    expect(A.m.cfPre1).toBeCloseTo(A.m.cfOp1 - 1200000, 6);
    expect(Math.round(A.m.cfOp1)).toBe(-48019);
    expect(A.m.cfOp1).toBeCloseTo(B.m.cfOp1, 6); // 第 1 年營運現金流與沒提前還款相同
  });
  it("月現金流、現金報酬率用一般營運年，不含提前還款", () => {
    expect(Math.round(A.m.monthlyCF)).toBe(-4002);
    expect(Math.round(A.m.monthlyCFActual1)).toBe(-104002);
    expect((A.m.coc * 100).toFixed(2)).toBe("-1.65");
    expect(A.m.afterPrepayYear).toBe(2);
    expect(Math.round(A.m.monthlyCFAfterPrepay)).toBe(4686);
    expect((A.m.cocAfterPrepay * 100).toFixed(2)).toBe("1.93");
  });
  it("權益報酬率：提前還款同時算現金流出與本金償還", () => {
    expect(A.m.equityRoi).toBeCloseTo((A.years[0].cfPre + A.years[0].principal + A.years[0].prepay) / A.m.equity0, 10);
    expect(A.m.equityRoi).toBeCloseTo(B.m.equityRoi, 10);
  });
  it("DSCR 缺口與壓力測試不含提前還款", () => {
    expect(A.m.dscr.toFixed(2)).toBe("0.89");
    expect(Math.round(A.m.opGap1)).toBe(48019);
    expect(A.m.dscrAfterPrepay.toFixed(2)).toBe("1.17");
    expect(Math.round(stressTest(withPre([{ year: 1, amount: 1200000 }])).base.annualGap)).toBe(48019);
  });
  it("貸款餘額全額扣除 120 萬", () => {
    expect(Math.round(A.years[0].balance)).toBe(5761125);
    expect(B.years[0].balance - A.years[0].balance).toBeCloseTo(1200000, 4);
    expect(Math.round(A.years[9].cumPrincipal + A.years[9].balance)).toBe(7200000); // 含房貸壽險 20 萬
    expect(A.m.loan + A.m.extraTotal + A.m.lifeAmount).toBe(7200000);
  });
  it("提前還款影響：月付降低、年期不變、逐年與全期少付利息", () => {
    const i = A.m.prepayImpact;
    expect(i.firstYear).toBe(1);
    expect(Math.round(i.payBefore)).toBe(17121);
    expect(Math.round(i.payAfter)).toBe(8433);
    expect(i.loans[0].payoffWith).toBe(180);
    expect(i.loans[0].payoffWithout).toBe(180);
    expect(i.rows[0].saved).toBeCloseTo(0, 6);
    expect(Math.round(i.rows[1].saved)).toBe(33633);
    expect(Math.round(i.totalSaved)).toBe(259553);
    const intA = A.extraScheds[0].sched.rows.reduce((s, r) => s + r.interest, 0);
    const intB = B.extraScheds[0].sched.rows.reduce((s, r) => s + r.interest, 0);
    expect(i.totalSaved).toBeCloseTo(intB - intA, 4);
    expect(B.m.prepayImpact).toBeNull();
  });
  it("年度表欄位：營運現金流＝實際現金流＋提前還款", () => {
    for (const y of A.years) expect(y.opCF).toBeCloseTo(y.cf + y.prepay, 6);
    expect(Math.round(A.years[1].cf)).toBe(56234);
  });
});

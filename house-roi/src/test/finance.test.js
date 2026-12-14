import { describe, it, expect } from "vitest";
import { analyze, demoProperty, blankProperty, mortgageSchedule, yearlyLoan, pmt, irr, npv, maxPrice, breakEven, stressTest, singleTests, healthScore, withPrice, applyScenario } from "../hr/finance.js";

const near = (a, b, tol) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);

describe("規格 29 節標準測試案例", () => {
  const a = analyze(demoProperty());
  const m = a.m;
  it("無錯誤", () => expect(a.errors).toEqual([]));
  it("租金與 NOI", () => {
    expect(m.grossRent).toBe(384000);
    expect(m.effectiveRent).toBe(352000);
    expect(m.noi).toBe(322000);
  });
  it("投報率", () => {
    near(m.grossYield, 0.048, 1e-12);
    near(m.netYield, 0.04025, 1e-12);
    near(m.fullCostNetYield, 322000 / 8300000, 1e-12);
    expect((m.fullCostNetYield * 100).toFixed(2)).toBe("3.88");
  });
  it("初期投入與每月房貸", () => {
    expect(m.equity0).toBe(2700000);
    expect(Math.round(m.monthlyPayment)).toBe(22127);
  });
  it("現金流與報酬率", () => {
    near(m.cfPre1, 56500, 200);
    near(m.monthlyCF, 4700, 30);
    expect((m.coc * 100).toFixed(2)).toBe("2.09");
    near(m.principal1, 127000, 1000);
    expect((m.equityRoi * 100).toFixed(2)).toBe("6.79");
  });
  it("房價增值與出售", () => {
    near(m.valueH, 8000000 * Math.pow(1.02, 10), 1e-6);
    near(m.saleNetH, m.valueH * 0.98 - a.years[9].balance, 1e-6);
  });
  it("累計淨利不重複計入已償還本金", () => {
    const y = a.years[9];
    near(y.profit, y.cum + y.saleNet - 2700000, 1e-6);
  });
  it("IRR 與 NPV 一致", () => {
    expect(m.irr).not.toBeNull();
    near(npv(m.irr, a.flows), 0, 1e-3);
    near(m.npv, npv(0.03, a.flows), 1e-6);
  });
  it("DSCR", () => near(m.dscr, 322000 / (22127.4 * 12), 0.001));
});

describe("房貸引擎", () => {
  it("零利率", () => {
    const s = mortgageSchedule({ principal: 1200000, annualRate: 0, years: 10 });
    expect(s.rows[0].payment).toBe(10000);
    expect(s.rows.length).toBe(120);
    expect(s.rows[119].balance).toBe(0);
  });
  it("零利率 pmt", () => expect(pmt(1200, 0, 12)).toBe(100));
  it("寬限期只繳息，之後重新攤還", () => {
    const s = mortgageSchedule({ principal: 5600000, annualRate: 2.5, years: 30, graceYears: 2 });
    near(s.rows[0].payment, 5600000 * 0.025 / 12, 1e-6);
    expect(s.rows[23].principal).toBe(0);
    near(s.rows[24].payment, pmt(5600000, 0.025 / 12, 336), 1e-6);
    expect(s.rows.length).toBe(360);
    expect(s.rows[359].balance).toBe(0);
  });
  it("本金平均攤還", () => {
    const s = mortgageSchedule({ principal: 3600000, annualRate: 2, years: 30, type: "principal" });
    near(s.rows[0].principal, 10000, 1e-6);
    near(s.rows[0].payment, 10000 + 6000, 1e-6);
    expect(s.rows[359].balance).toBe(0);
  });
  it("提前清償", () => {
    const s = mortgageSchedule({ principal: 1000000, annualRate: 2, years: 20, prepayments: [{ year: 3, amount: 5000000 }] });
    expect(s.payoffMonth).toBe(36);
    const yl = yearlyLoan(s, 5);
    expect(yl[3].payment).toBe(0);
    expect(yl[4].balance).toBe(0);
  });
  it("部分提前還款後月付降低", () => {
    const s = mortgageSchedule({ principal: 1000000, annualRate: 2, years: 20, prepayments: [{ year: 1, amount: 200000 }] });
    expect(s.rows[12].payment).toBeLessThan(s.rows[0].payment);
  });
  it("利率變動", () => {
    const s = mortgageSchedule({ principal: 1000000, annualRate: 2, years: 20, rateChanges: [{ year: 3, rate: 3 }] });
    expect(s.rows[24].rate).toBe(3);
    expect(s.rows[24].payment).toBeGreaterThan(s.rows[23].payment);
    expect(s.rows[239].balance).toBe(0);
  });
  it("貸款期滿後持有：房貸歸零", () => {
    const a = analyze({ ...demoProperty(), loanYears: 5, holdYears: 8 });
    expect(a.years[5].debt).toBe(0);
    expect(a.years[5].balance).toBe(0);
    expect(a.years[4].balance).toBe(0);
  });
});

describe("邊界情境", () => {
  it("全額現金購屋", () => {
    const a = analyze({ ...demoProperty(), downPayment: 8000000 });
    expect(a.m.loan).toBe(0);
    expect(a.m.monthlyPayment).toBe(0);
    expect(a.m.dscr).toBeNull();
    near(a.m.cfPre1, 322000, 1e-6);
    near(a.m.coc, 322000 / 8300000, 1e-12);
  });
  it("全年空租 → 負現金流", () => {
    const a = analyze({ ...demoProperty(), vacancyMonths: 12 });
    expect(a.m.effectiveRent).toBe(0);
    expect(a.m.cfPre1).toBeLessThan(0);
    expect(breakEven({ ...demoProperty(), vacancyMonths: 12 }).rent).toBeNull();
  });
  it("租金 0", () => {
    const a = analyze({ ...demoProperty(), rent: 0 });
    expect(a.m.grossYield).toBe(0);
    expect(breakEven({ ...demoProperty(), rent: 0 }).maxVacancy).toBeNull();
  });
  it("輸入錯誤", () => {
    expect(analyze({ ...demoProperty(), price: 0 }).errors.length).toBeGreaterThan(0);
    expect(analyze({ ...demoProperty(), price: -1 }).errors.length).toBeGreaterThan(0);
    expect(analyze({ ...demoProperty(), downPayment: 9000000 }).errors).toContain("頭期款不可超過房屋總價");
    expect(analyze({ ...demoProperty(), loanYears: 0 }).errors.length).toBeGreaterThan(0);
    expect(analyze({ ...demoProperty(), graceYears: 30 }).errors).toContain("寬限期必須小於貸款年限");
  });
  it("初期投入為 0 → 報酬率不適用", () => {
    const a = analyze({ ...demoProperty(), downPayment: 0, buyCosts: {} });
    expect(a.m.equity0).toBe(0);
    expect(a.m.coc).toBeNull();
    expect(a.m.roiH).toBeNull();
  });
  it("負房價成長", () => {
    const a = analyze({ ...demoProperty(), appreciation: -3 });
    expect(a.m.valueH).toBeLessThan(8000000);
    expect(a.m.appreciationRate).toBeLessThan(0);
  });
  it("出售時仍有房貸 / 已清償", () => {
    const a = analyze(demoProperty());
    expect(a.years[9].balance).toBeGreaterThan(0);
    const b = analyze({ ...demoProperty(), loanYears: 5 });
    expect(b.years[9].balance).toBe(0);
    near(b.m.saleNetH, b.m.valueH * 0.98, 1e-6);
  });
  it("沒有 NaN / Infinity", () => {
    const cases = [{ ...demoProperty(), rent: 0, vacancyMonths: 12 }, { ...demoProperty(), downPayment: 0, buyCosts: {} }, { ...demoProperty(), loanRate: 0 }];
    for (const c of cases) {
      const a = analyze(c);
      for (const [k, v] of Object.entries(a.m)) if (typeof v === "number") expect(Number.isFinite(v), k).toBe(true);
    }
  });
});

describe("IRR", () => {
  it("簡單案例", () => {
    const r = irr([-100, 110]);
    near(r.value, 0.1, 1e-9);
  });
  it("無正負變化", () => expect(irr([100, 10]).ok).toBe(false));
  it("多重解", () => {
    const r = irr([-1, 5, -6]);
    expect(r.ok).toBe(false);
    expect(r.reason).toContain("多重解");
  });
  it("持有期間淨現金流為負仍可計算", () => {
    const r = irr([-100, -10, -10, 150]);
    expect(r.ok).toBe(true);
    near(npv(r.value, [-100, -10, -10, 150]), 0, 1e-6);
  });
});

describe("反推買價", () => {
  const p = demoProperty();
  it("目標淨租金投報率", () => {
    const r = maxPrice(p, "netYield", 4);
    near(r.price, 322000 / 0.04, 1e-6);
    near(r.gap, 8000000 - 8050000, 1e-6);
    expect(r.cut).toBe(0);
  });
  it("全成本投報率數值求解", () => {
    const r = maxPrice(p, "netYield", 3.5, { fullCost: true });
    const m = analyze(withPrice(p, r.price)).m;
    near(m.fullCostNetYield, 0.035, 1e-6);
  });
  it("目標每月現金流", () => {
    const r = maxPrice(p, "monthlyCF", 0);
    near(analyze(withPrice(p, r.price)).m.monthlyCF, 0, 1);
    expect(r.price).toBeGreaterThan(8000000);
  });
  it("目標現金報酬率", () => {
    const r = maxPrice(p, "coc", 4);
    expect(r.price).toBeLessThan(8000000);
    near(analyze(withPrice(p, r.price)).m.coc, 0.04, 1e-5);
    expect(r.cutPct).toBeGreaterThan(0);
  });
  it("無法達成", () => {
    const r = maxPrice({ ...p, rent: 0 }, "monthlyCF", 1000);
    expect(r.ok).toBe(false);
  });
});

describe("損益兩平", () => {
  const b = breakEven(demoProperty());
  const a = analyze(demoProperty());
  it("租金", () => near(b.rent, (a.m.annualDebt + 30000) / 11, 1e-6));
  it("最高空租", () => near(b.maxVacancy, 12 - (a.m.annualDebt + 30000) / 32000, 1e-9));
  it("最高利率使現金流為 0", () => {
    near(analyze({ ...demoProperty(), loanRate: b.maxRate }).m.cfPre1, 0, 1);
  });
  it("損益兩平出售價使淨利為 0", () => {
    const p = { ...demoProperty() };
    const y = a.years[9];
    const profit = y.cum + b.salePrice * 0.98 - y.balance - 2700000;
    near(profit, 0, 1e-3);
  });
  it("零利率仍無法打平", () => {
    const r = breakEven({ ...demoProperty(), rent: 5000 });
    expect(r.maxRate).toBeNull();
    expect(r.rateNote).toContain("零利率");
  });
  it("全額現金 → 利率不適用", () => expect(breakEven({ ...demoProperty(), downPayment: 8000000 }).rateNote).toContain("不適用"));
  it("預備金", () => near(b.reserves[1].amount, (a.m.annualDebt / 12 + 30000 / 12) * 6, 1e-6));
});

describe("壓力測試與健康度", () => {
  it("三情境排序合理", () => {
    const s = stressTest(demoProperty());
    expect(s.conservative.monthlyCF).toBeLessThan(s.base.monthlyCF);
    expect(s.optimistic.monthlyCF).toBeGreaterThan(s.base.monthlyCF);
    expect(s.conservative.profitH).toBeLessThan(s.optimistic.profitH);
  });
  it("單項測試", () => {
    const t = singleTests(demoProperty());
    expect(t.length).toBeGreaterThan(15);
    const shock = t.find((x) => x.label === "房價一次下跌 20%");
    const base = t[0];
    expect(shock.profitH).toBeLessThan(base.profitH);
    near(base.profitH - shock.profitH, 8000000 * 0.2 * Math.pow(1.02, 10) * 0.98, 1e-3);
    const rep = t.find((x) => x.label.includes("30 萬"));
    near(base.monthlyCF - rep.monthlyCF, 300000 / 12, 1e-6);
  });
  it("缺市場資料 → 評估未完成", () => {
    const h = healthScore(demoProperty());
    expect(h.complete).toBe(false);
    expect(h.level).toBe("評估未完成");
    expect(h.score).toBeNull();
  });
  it("完整資料可評分且可調權重", () => {
    const p = { ...demoProperty(), area: 30, reserve: 500000, market: { unitP50: 300000, sourceType: "official", samples: 25 } };
    const h = healthScore(p);
    expect(h.complete).toBe(true);
    expect(h.score).toBeGreaterThan(0);
    expect(h.score).toBeLessThanOrEqual(100);
    const h2 = healthScore(p, { price: 0, yield: 100, cashflow: 0, debt: 0, risk: 0, data: 0 });
    near(h2.score, Math.min(1, 0.04025 / 0.03) * 100, 1e-6);
  });
  it("新物件預設值無法分析時回報錯誤", () => expect(analyze(blankProperty()).errors.length).toBeGreaterThan(0));
});

describe("額外貸款（以其他房屋抵押增貸）", () => {
  const extra = (o = {}) => ({ ...demoProperty(), extraLoans: [{ name: "自住屋增貸", amount: 2000000, rate: 2.6, years: 20, graceYears: 0, type: "annuity", ...o }] });
  it("初期自有資金扣除額外貸款", () => {
    const a = analyze(extra());
    expect(a.errors).toEqual([]);
    expect(a.m.extraTotal).toBe(2000000);
    expect(a.m.equity0).toBe(700000); // 2,700,000 − 2,000,000
  });
  it("月付與現金流包含額外貸款", () => {
    const base = analyze(demoProperty()).m;
    const m = analyze(extra()).m;
    const pay = pmt(2000000, 0.026 / 12, 240);
    expect(m.extraMonthlyPayment).toBeCloseTo(pay, 6);
    expect(m.totalMonthlyPayment).toBeCloseTo(base.monthlyPayment + pay, 6);
    expect(m.annualDebt).toBeCloseTo(base.annualDebt + pay * 12, 4);
    expect(m.cfPre1).toBeCloseTo(base.cfPre1 - pay * 12, 4);
    expect(m.dscr).toBeLessThan(base.dscr);
  });
  it("出售時扣除額外貸款餘額，且累計淨利不重複計算", () => {
    const a = analyze(extra());
    const y = a.years[a.m.H - 1];
    expect(y.extraBalance).toBeGreaterThan(0);
    expect(y.balance).toBeCloseTo(y.mainBalance + y.extraBalance, 4);
    expect(a.m.saleNetH).toBeCloseTo(y.value - y.sellCost - a.m.sellTax - y.balance, 4);
    expect(a.m.profitH).toBeCloseTo(a.m.cumCF + a.m.saleNetH - a.m.equity0, 4);
  });
  it("只繳息、到期一次還本", () => {
    const a = analyze({ ...extra({ type: "interest", years: 5 }), holdYears: 10 });
    const y1 = a.years[0], y5 = a.years[4], y6 = a.years[5];
    expect(a.m.extraMonthlyPayment).toBeCloseTo(2000000 * 0.026 / 12, 6);
    expect(y1.extraBalance).toBe(2000000);
    expect(y5.extraBalance).toBe(0);
    expect(y5.extraDebt).toBeCloseTo(2000000 * 0.026 + 2000000, 2);
    expect(y6.extraDebt).toBe(0);
  });
  it("升息情境同時調整額外貸款", () => {
    const q = applyScenario(extra(), { rateDelta: 1 });
    expect(q.extraLoans[0].rate).toBeCloseTo(3.6);
  });
  it("額外貸款超過自備款 → 報酬率不適用、不出現 NaN", () => {
    const a = analyze(extra({ amount: 3000000 }));
    expect(a.m.equity0).toBe(-300000);
    expect(a.m.coc).toBeNull();
    expect(JSON.stringify(a.m)).not.toMatch(/NaN|Infinity/);
  });
  it("額外貸款提前還款：第 3 年底還 50 萬，之後月付降低、餘額與現金流一致", () => {
    const base = analyze(extra());
    const a = analyze(extra({ prepayments: [{ year: 3, amount: 500000 }] }));
    const rows = a.extraScheds[0].sched.rows;
    expect(rows[35].prepay).toBe(500000);
    expect(rows[36].payment).toBeLessThan(rows[35].payment);
    expect(rows.length).toBe(240); // 期限不變
    const y3 = a.years[2], b3 = base.years[2];
    expect(y3.extraPrepay).toBe(500000);
    expect(y3.extraBalance).toBeCloseTo(b3.extraBalance - 500000, 2);
    expect(y3.cfPre).toBeCloseTo(b3.cfPre - 500000, 2); // 提前還款當年現金流扣除
    expect(a.years[3].cfPre).toBeGreaterThan(base.years[3].cfPre); // 之後月付較低
    expect(a.m.profitH).toBeCloseTo(a.m.cumCF + a.m.saleNetH - a.m.equity0, 4);
    expect(a.m.profitH).toBeGreaterThan(base.m.profitH); // 省下利息
  });
  it("額外貸款提前還款：全額清償、只繳息型降低利息", () => {
    const a = analyze(extra({ prepayments: [{ year: 2, amount: 9e9 }] }));
    expect(a.extraScheds[0].sched.rows.length).toBe(24);
    expect(a.years[2].extraDebt).toBe(0);
    const io = analyze({ ...extra({ type: "interest", years: 5, prepayments: [{ year: 2, amount: 1000000 }] }), holdYears: 10 });
    const r = io.extraScheds[0].sched.rows;
    expect(r[24].interest).toBeCloseTo(1000000 * 0.026 / 12, 6);
    expect(r[59].principal).toBeCloseTo(1000000, 6);
    expect(io.years[4].extraBalance).toBe(0);
  });
  it("額外貸款輸入錯誤", () => {
    expect(analyze(extra({ prepayments: [{ year: 25, amount: 100 }] })).errors[0]).toMatch(/提前還款年份/);
    expect(analyze(extra({ prepayments: [{ year: 2, amount: -1 }] })).errors[0]).toMatch(/提前還款金額/);
    expect(analyze(extra({ years: 0 })).errors[0]).toMatch(/自住屋增貸.*年限/);
    expect(analyze(extra({ graceYears: 20 })).errors[0]).toMatch(/寬限期/);
    expect(analyze(extra({ amount: 0, years: 0 })).errors).toEqual([]);
  });
});

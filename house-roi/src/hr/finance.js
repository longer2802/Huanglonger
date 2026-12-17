// House ROI 財務引擎（確定性計算，不使用 AI）。金額單位：新台幣元；利率/成長率輸入為「百分比數字」(2.5 = 2.5%)。
export const CALC_VERSION = "1.2.0";
const PING = 3.305785;
export const sqm2ping = (m2) => m2 / PING;
const num = (v, d = 0) => (Number.isFinite(+v) && v !== "" && v !== null ? +v : d);
const sum = (o) => Object.values(o || {}).reduce((a, b) => a + num(b), 0);
const ok = (v) => Number.isFinite(v);

export function blankProperty() {
  return {
    name: "", county: "", district: "", address: "", type: "電梯大樓", age: "", area: "", mainArea: "", landArea: "",
    floor: "", layout: "", parking: "", url: "", notes: "", photos: [], mode: "C", status: "評估中",
    askingPrice: 0, price: 0, downPayment: 0, loanRate: 2.2, loanYears: 30, graceYears: 0, repayType: "annuity",
    prepayments: [], rateChanges: [],
    lifeIns: { amount: 0, years: 20, rate: 2.2 }, // 房貸壽險：保費以貸款支付（金額、年期、年利率），本息平均攤還
    extraLoans: [], // 額外貸款：{ name, amount, rate, years, graceYears, type: annuity|principal|interest, prepayments: [{ year, amount }] }
    buyCosts: { agent: 0, deedTax: 0, stampTax: 0, registration: 0, scrivener: 0, loanSetup: 0, other: 0 },
    initCosts: { renovation: 0, furniture: 0, repair: 0 },
    reserve: 0,
    rent: 0, rentLow: 0, rentHigh: 0, useRooms: false, rooms: [], vacancyMonths: 1, rentGrowth: 0, depositMonths: 2,
    opex: { houseTax: 0, landTax: 0, mgmt: 0, insurance: 0, repair: 0, agency: 0, utilities: 0, other: 0 },
    capex: 0, rentalTax: 0, expenseGrowth: 0,
    holdYears: 10, appreciation: 0, salePrice: 0, sellCostPct: 2, sellTax: 0, discountRate: 3, // salePrice：預估出售總價（選填，價差型用）；有填時以此推算隱含年漲跌
    market: null, // {unitP50, unitP25, unitP75, rentP50, samples, source, period, sourceType}
    targets: { netYield: 3, monthlyCF: 0, coc: 3, flipProfit: 500000, flipYield: 10 },
  };
}

// 標準財務測試案例（規格 29 節），示範資料
export function demoProperty() {
  return {
    ...blankProperty(), name: "示範資料｜標準測試案例", county: "臺北市", district: "中山區", type: "電梯大樓",
    askingPrice: 8000000, price: 8000000, downPayment: 2400000, loanRate: 2.5, loanYears: 30, graceYears: 0,
    buyCosts: { ...blankProperty().buyCosts, other: 300000 }, rent: 32000, vacancyMonths: 1,
    opex: { ...blankProperty().opex, other: 30000 }, holdYears: 10, appreciation: 2, demo: true,
  };
}

export function pmt(P, r, n) {
  if (n <= 0) return P;
  if (r === 0) return P / n;
  const f = Math.pow(1 + r, n);
  return (P * r * f) / (f - 1);
}

export function validate(p) {
  const e = [];
  const price = num(p.price), down = num(p.downPayment);
  if (!(price > 0)) e.push("房屋購入價格必須大於 0");
  if (down < 0) e.push("頭期款不可為負數");
  if (down > price && price > 0) e.push("頭期款不可超過房屋總價");
  const loan = price - down;
  if (loan > 0) {
    if (!(num(p.loanYears) > 0)) e.push("有貸款時，貸款年限必須大於 0");
    if (num(p.loanRate) < 0) e.push("貸款利率不可為負數");
    if (num(p.graceYears) < 0 || (num(p.graceYears) >= num(p.loanYears) && num(p.loanYears) > 0)) e.push("寬限期必須小於貸款年限");
  }
  (p.extraLoans || []).forEach((x, i) => {
    const nm = x.name || `額外貸款 ${i + 1}`;
    if (num(x.amount) < 0) e.push(`${nm}：金額不可為負數`);
    if (!(num(x.amount) > 0)) return;
    if (!(num(x.years) > 0)) e.push(`${nm}：貸款年限必須大於 0`);
    if (num(x.rate) < 0) e.push(`${nm}：利率不可為負數`);
    for (const q of x.prepayments || []) {
      if (num(q.amount) < 0) e.push(`${nm}：提前還款金額不可為負數`);
      if (num(q.amount) > 0 && (num(q.year) < 1 || num(q.year) > num(x.years))) e.push(`${nm}：提前還款年份須介於 1～${num(x.years)}`);
    }
    if (x.type !== "interest" && (num(x.graceYears) < 0 || (num(x.graceYears) >= num(x.years) && num(x.years) > 0))) e.push(`${nm}：寬限期必須小於貸款年限`);
  });
  const li = p.lifeIns || {};
  if (num(li.amount) < 0) e.push("房貸壽險：貸款金額不可為負數");
  if (num(li.amount) > 0) {
    if (!(num(li.years) > 0)) e.push("房貸壽險：年期必須大於 0");
    if (num(li.rate) < 0) e.push("房貸壽險：年利率不可為負數");
  }
  if (num(p.vacancyMonths) < 0 || num(p.vacancyMonths) > 12) e.push("空租月數須介於 0～12");
  if (num(p.rent) < 0) e.push("租金不可為負數");
  if (num(p.sellCostPct) < 0 || num(p.sellCostPct) >= 100) e.push("出售成本比例須介於 0～100%");
  return e;
}

// 逐月攤還表。type: annuity 本息平均／principal 本金平均／interest 只繳息、到期一次還本。寬限期只繳息；之後依剩餘本金與剩餘期數重新攤還。提前還款於該年度最後一期期末扣除，之後重新攤還（期限不變）。
export function mortgageSchedule({ principal, annualRate, years, graceYears = 0, type = "annuity", prepayments = [], rateChanges = [] }) {
  const n = Math.round(num(years) * 12), g = Math.round(num(graceYears) * 12);
  const rows = [];
  let bal = num(principal);
  if (bal <= 0 || n <= 0) return { rows, payoffMonth: 0, n };
  const rc = [...rateChanges].filter((x) => num(x.year) >= 1).sort((a, b) => a.year - b.year);
  const pp = {};
  for (const x of prepayments) if (num(x.year) >= 1 && num(x.amount) > 0) pp[Math.round(x.year) * 12] = (pp[Math.round(x.year) * 12] || 0) + num(x.amount);
  let payoffMonth = n;
  for (let m = 1; m <= n; m++) {
    const year = Math.ceil(m / 12);
    let rate = num(annualRate);
    for (const x of rc) if (year >= x.year) rate = num(x.rate);
    const r = rate / 100 / 12, interest = bal * r, k = n - m + 1;
    let principalPart = 0, payment;
    if (type === "interest") { principalPart = m === n ? bal : 0; payment = principalPart + interest; }
    else if (m <= g) payment = interest;
    else {
      if (type === "principal") principalPart = bal / k;
      else principalPart = pmt(bal, r, k) - interest;
      payment = principalPart + interest;
    }
    bal -= principalPart;
    let prepay = 0;
    if (pp[m] && bal > 0) { prepay = Math.min(pp[m], bal); bal -= prepay; }
    if (bal < 0.005) bal = 0;
    rows.push({ m, year, rate, payment, interest, principal: principalPart, prepay, balance: bal });
    if (bal === 0) { payoffMonth = m; break; }
  }
  return { rows, payoffMonth, n };
}

export function yearlyLoan(sched, years) {
  const out = [];
  let bal = sched.rows.length ? sched.rows[0].balance + sched.rows[0].principal + sched.rows[0].prepay : 0;
  for (let y = 1; y <= years; y++) {
    const rs = sched.rows.filter((r) => r.year === y);
    const a = { year: y, payment: 0, interest: 0, principal: 0, prepay: 0 };
    for (const r of rs) { a.payment += r.payment; a.interest += r.interest; a.principal += r.principal; a.prepay += r.prepay; }
    if (rs.length) bal = rs[rs.length - 1].balance;
    else if (sched.rows.length && y > sched.rows[sched.rows.length - 1].year) bal = 0;
    a.balance = bal;
    out.push(a);
  }
  return out;
}

export function npv(rate, flows) {
  return flows.reduce((s, f, t) => s + f / Math.pow(1 + rate, t), 0);
}

// IRR：掃描找出所有符號變化區間；無解或多解 → 無法可靠計算
export function irr(flows) {
  if (!flows.length || flows.some((f) => !ok(f))) return { ok: false, reason: "現金流資料不完整" };
  const pos = flows.some((f) => f > 0), neg = flows.some((f) => f < 0);
  if (!pos || !neg) return { ok: false, reason: "現金流沒有正負變化，IRR 不存在" };
  const grid = [];
  for (let x = -0.99; x < -0.5; x += 0.01) grid.push(x);
  for (let x = -0.5; x < 1; x += 0.0025) grid.push(x);
  for (let x = 1; x <= 10; x += 0.05) grid.push(x);
  const roots = [];
  let pr = grid[0], pv = npv(pr, flows);
  for (let i = 1; i < grid.length; i++) {
    const r = grid[i], v = npv(r, flows);
    if (pv === 0) roots.push(pr);
    else if (ok(pv) && ok(v) && pv * v < 0) {
      let lo = pr, hi = r, flo = pv;
      for (let j = 0; j < 200; j++) {
        const mid = (lo + hi) / 2, fm = npv(mid, flows);
        if (flo * fm <= 0) hi = mid; else { lo = mid; flo = fm; }
        if (hi - lo < 1e-12) break;
      }
      roots.push((lo + hi) / 2);
    }
    pr = r; pv = v;
  }
  if (roots.length === 0) return { ok: false, reason: "計算無法收斂，IRR 無法可靠計算" };
  if (roots.length > 1) return { ok: false, reason: "存在多重解，IRR 無法可靠計算" };
  return { ok: true, value: roots[0] };
}

function rentInfo(p) {
  if (p.useRooms && p.rooms && p.rooms.length) {
    const monthly = p.rooms.reduce((a, r) => a + num(r.rent), 0);
    const effective = p.rooms.reduce((a, r) => a + num(r.rent) * (12 - Math.min(12, Math.max(0, num(r.vacancyMonths)))), 0);
    const roomCost = p.rooms.reduce((a, r) => a + num(r.cost), 0);
    return { monthly, gross: monthly * 12, effective, roomCost };
  }
  const monthly = num(p.rent), v = Math.min(12, Math.max(0, num(p.vacancyMonths)));
  return { monthly, gross: monthly * 12, effective: monthly * (12 - v), roomCost: 0 };
}

// 提前還款影響：同一筆貸款「有／沒有」提前還款的逐年利息、月付與餘額比較（年期不變、月付降低）
export function prepayImpact(p, loan, sched, extraScheds, H = 10) {
  const items = [];
  if ((p.prepayments || []).some((x) => num(x.amount) > 0)) items.push({ name: "主房貸", with: sched, without: mortgageSchedule({ principal: loan, annualRate: p.loanRate, years: p.loanYears, graceYears: p.graceYears, type: p.repayType, prepayments: [], rateChanges: p.rateChanges }) });
  for (const x of extraScheds || []) {
    if (x.src.life || !(x.src.prepayments || []).some((q) => num(q.amount) > 0)) continue;
    items.push({ name: x.name || "額外貸款", with: x.sched, without: mortgageSchedule({ principal: x.amount, annualRate: x.rate, years: x.years, graceYears: x.type === "interest" ? 0 : x.src.graceYears, type: x.type, prepayments: [] }) });
  }
  const total = items.reduce((s, it) => s + it.with.rows.reduce((a, r) => a + r.prepay, 0), 0);
  if (!(total > 0)) return null;
  let firstMonth = Infinity;
  for (const it of items) for (const r of it.with.rows) if (r.prepay > 0) { firstMonth = Math.min(firstMonth, r.m); break; }
  const firstYear = Math.ceil(firstMonth / 12);
  const N = Math.max(...items.map((it) => Math.ceil(it.without.rows.length / 12)));
  const rows = [];
  for (let y = 1; y <= N; y++) {
    const yi = (s) => s.rows.reduce((a, r) => a + (r.year === y ? r.interest : 0), 0);
    const w = items.reduce((a, it) => a + yi(it.with), 0), wo = items.reduce((a, it) => a + yi(it.without), 0);
    rows.push({ year: y, withInterest: w, withoutInterest: wo, saved: wo - w });
  }
  const payAt = (s, mm) => s.rows[mm - 1]?.payment || 0;
  const balAt = (s, mm) => (s.rows.length >= mm ? s.rows[mm - 1].balance : 0);
  const mm = firstMonth + 1;
  const payBefore = items.reduce((a, it) => a + payAt(it.without, mm), 0), payAfter = items.reduce((a, it) => a + payAt(it.with, mm), 0);
  const balWithout = items.reduce((a, it) => a + balAt(it.without, firstMonth), 0), balWith = items.reduce((a, it) => a + balAt(it.with, firstMonth), 0);
  return {
    loans: items.map((it) => ({ name: it.name, prepay: it.with.rows.reduce((a, r) => a + r.prepay, 0), payoffWith: it.with.payoffMonth, payoffWithout: it.without.payoffMonth })),
    total, firstYear, rows, totalSaved: rows.reduce((a, r) => a + r.saved, 0), savedH: rows.slice(0, H).reduce((a, r) => a + r.saved, 0),
    payBefore, payAfter, monthlyDrop: payBefore - payAfter, balWith, balWithout,
  };
}

// 主要分析
export function analyze(p0, opts = {}) {
  const p = { ...blankProperty(), ...p0 };
  const errors = validate(p);
  if (errors.length) return { errors };
  const price = num(p.price), down = num(p.downPayment), loan = Math.max(0, price - down);
  const H = Math.min(40, Math.max(1, Math.round(num(p.holdYears, 10))));
  const simYears = Math.max(H, Math.min(40, num(opts.simYears, H)));
  const txCosts = sum(p.buyCosts), initCosts = sum(p.initCosts);
  const extras = (p.extraLoans || []).filter((x) => num(x.amount) > 0);
  const extraTotal = extras.reduce((s, x) => s + num(x.amount), 0);
  const equity0 = down + txCosts + initCosts - extraTotal; // 額外貸款支應的自備款不算自有資金
  const lifeAmt = num(p.lifeIns?.amount);
  const life = lifeAmt > 0 ? { name: "房貸壽險（保費貸款）", amount: lifeAmt, rate: num(p.lifeIns.rate), years: num(p.lifeIns.years), graceYears: 0, type: "annuity", life: true } : null; // 保費由貸款支付，不影響初期投入
  const extraScheds = [...extras, ...(life ? [life] : [])].map((x) => ({ src: x, name: x.name || "", amount: num(x.amount), rate: num(x.rate), years: num(x.years), type: x.type || "annuity", sched: mortgageSchedule({ principal: x.amount, annualRate: x.rate, years: x.years, graceYears: x.type === "interest" ? 0 : x.graceYears, type: x.type || "annuity", prepayments: x.prepayments || [] }) }));
  const sched = mortgageSchedule({ principal: loan, annualRate: p.loanRate, years: p.loanYears, graceYears: p.graceYears, type: p.repayType, prepayments: p.prepayments, rateChanges: p.rateChanges });
  const lyMain = yearlyLoan(sched, simYears);
  const lyExtra = extraScheds.map((x) => yearlyLoan(x.sched, simYears));
  const ly = lyMain.map((L, i) => {
    const E = lyExtra.reduce((s, e) => ({ interest: s.interest + e[i].interest, principal: s.principal + e[i].principal, prepay: s.prepay + e[i].prepay, balance: s.balance + e[i].balance }), { interest: 0, principal: 0, prepay: 0, balance: 0 });
    return { ...L, interest: L.interest + E.interest, principal: L.principal + E.principal, prepay: L.prepay + E.prepay, balance: L.balance + E.balance, extraPrepay: E.prepay, mainBalance: L.balance, extraBalance: E.balance, extraDebt: E.interest + E.principal };
  });
  const ri = rentInfo(p);
  const opex0 = sum(p.opex) + ri.roomCost, capex0 = num(p.capex), tax0 = num(p.rentalTax);
  const salePrice = num(p.salePrice);
  const rg = num(p.rentGrowth) / 100, eg = num(p.expenseGrowth) / 100;
  const g = salePrice > 0 ? Math.pow(salePrice / price, 1 / H) - 1 : num(p.appreciation) / 100; // 有預估出售價時，以「第 H 年賣到該價」推算隱含年漲跌
  const sc = num(p.sellCostPct) / 100, sellTax = num(p.sellTax), shock = num(opts.priceShock) / 100;
  const extraCapex = opts.extraCapex || {};
  const years = [];
  let cum = 0, cumPrin = 0;
  const cfs = [];
  for (let y = 1; y <= simYears; y++) {
    const gf = Math.pow(1 + rg, y - 1), ef = Math.pow(1 + eg, y - 1);
    const gross = ri.gross * gf, effective = ri.effective * gf, vacancyLoss = gross - effective;
    const opex = opex0 * ef, capex = capex0 * ef + num(extraCapex[y]), tax = tax0;
    const noi = effective - opex;
    const L = ly[y - 1];
    const debt = L.interest + L.principal;
    const cfPre = noi - L.principal - L.interest - L.prepay - capex;
    const cf = cfPre - tax;
    cum += cf; cumPrin += L.principal + L.prepay; cfs.push(cf);
    const value = price * (1 - shock) * Math.pow(1 + g, y);
    const sellCost = value * sc;
    const saleNet = value - sellCost - sellTax - L.balance;
    const profit = cum + saleNet - equity0;
    const flows = [-equity0, ...cfs.slice(0, -1), cf + saleNet];
    const ir = opts.lite ? { ok: false, reason: "" } : irr(flows);
    years.push({
      year: y, valueStart: y === 1 ? price : years[y - 2].value, value, gross, vacancyLoss, effective, opex, capex, noi,
      interest: L.interest, principal: L.principal, prepay: L.prepay, debt, cfPre, tax, cf, cum, balance: L.balance,
      opCFPre: cfPre + L.prepay, opCF: cf + L.prepay, // 營運現金流：不含主動提前還款
      mainBalance: L.mainBalance, extraBalance: L.extraBalance, extraDebt: L.extraDebt, extraPrepay: L.extraPrepay, cumPrincipal: cumPrin, equity: value - L.balance, sellCost, saleNet, profit, roi: equity0 > 0 ? profit / equity0 : null,
      irr: ir.ok ? ir.value : null, irrReason: ir.ok ? "" : ir.reason, dscr: debt > 0 ? noi / debt : null,
    });
  }
  const y1 = years[0], yH = years[H - 1];
  const firstPay = sched.rows.length ? sched.rows[0].payment : 0;
  const graceM = Math.round(num(p.graceYears) * 12);
  const afterGracePay = graceM > 0 && sched.rows[graceM] ? sched.rows[graceM].payment : null;
  const extraFirstPay = extraScheds.filter((x) => !x.src.life).reduce((s, x) => s + (x.sched.rows[0]?.payment || 0), 0);
  const lifeFirstPay = extraScheds.filter((x) => x.src.life).reduce((s, x) => s + (x.sched.rows[0]?.payment || 0), 0);
  const flowsH = [-equity0, ...years.slice(0, H).map((r, i) => r.cf + (i === H - 1 ? r.saleNet : 0))];
  const irrH = opts.lite ? { ok: false, reason: "未計算" } : irr(flowsH);
  const d = num(p.discountRate) / 100;
  const impact = prepayImpact(p, loan, sched, extraScheds, H);
  // 不含增值：房價維持購入價（仍套用價格衝擊），用來看「只靠收租」的報酬
  const value0 = price * (1 - shock), saleNet0 = value0 - value0 * sc - sellTax - yH.balance;
  const profitNoAppr = yH.cum + saleNet0 - equity0;
  const irrNoAppr = opts.lite ? { ok: false, reason: "未計算" } : irr([-equity0, ...years.slice(0, H).map((r, i) => r.cf + (i === H - 1 ? saleNet0 : 0))]);
  const roiH = equity0 > 0 ? yH.profit / equity0 : null;
  // 累計淨利拆解：現金流＋本金償還＋房價增值－交易成本（買進＋出售＋稅）－房貸壽險保費
  const breakdown = { cashflow: yH.cum, principal: yH.cumPrincipal, appreciation: yH.value - price, costs: -(txCosts + initCosts + yH.sellCost + sellTax + (lifeAmt > 0 ? lifeAmt : 0)) };
  const yA = impact && impact.firstYear < years.length ? years[impact.firstYear] : null; // 提前還款後的下一年
  const m = {
    price, loan, down, ltv: price > 0 ? loan / price : 0, txCosts, initCosts, equity0, reserve: num(p.reserve), totalCashNeed: equity0 + num(p.reserve),
    monthlyRent: ri.monthly, grossRent: ri.gross, effectiveRent: ri.effective, vacancyLoss: ri.gross - ri.effective,
    opex: opex0, capex: capex0, rentalTax: tax0, noi: ri.effective - opex0,
    grossYield: ri.gross / price, netYield: (ri.effective - opex0) / price, fullCostNetYield: (ri.effective - opex0) / (price + txCosts + initCosts),
    monthlyPayment: firstPay, extraTotal, extraMonthlyPayment: extraFirstPay, extraMonthlyPaymentEach: (p.extraLoans || []).map((x) => { const e = extraScheds.find((z) => z.src === x); return e ? e.sched.rows[0]?.payment || 0 : 0; }), lifeAmount: lifeAmt > 0 ? lifeAmt : 0, lifeMonthlyPayment: lifeFirstPay, totalMonthlyPayment: firstPay + extraFirstPay + lifeFirstPay, extraBalanceH: yH.extraBalance, afterGracePayment: afterGracePay, annualDebt: y1.debt, principal1: y1.principal, interest1: y1.interest,
    // 第 1 年實際現金流（含主動提前還款）與營運現金流（不含）分開；報酬率、DSCR 缺口、壓力測試一律用營運現金流
    cfPre1: y1.cfPre, cf1: y1.cf, prepay1: y1.prepay, cfOp1: y1.opCFPre, cfOpPost1: y1.opCF,
    monthlyCF: y1.opCFPre / 12, monthlyCFPost: y1.opCF / 12, monthlyCFActual1: y1.cfPre / 12,
    coc: equity0 > 0 ? y1.opCFPre / equity0 : null, cocPost: equity0 > 0 ? y1.opCF / equity0 : null,
    equityRoi: equity0 > 0 ? (y1.opCFPre + y1.principal) / equity0 : null, // ＝(實際現金流＋本金＋提前還款)÷初期投入
    dscr: y1.debt > 0 ? y1.noi / y1.debt : null, opGap1: Math.max(0, -y1.opCFPre),
    prepayImpact: impact, afterPrepayYear: yA ? yA.year : null, monthlyCFAfterPrepay: yA ? yA.opCFPre / 12 : null,
    cfAfterPrepay: yA ? yA.opCFPre : null, cocAfterPrepay: yA && equity0 > 0 ? yA.opCFPre / equity0 : null, dscrAfterPrepay: yA ? yA.dscr : null,
    deposit: ri.monthly * num(p.depositMonths),
    H, valueH: yH.value, appreciationAmt: yH.value - price, appreciationRate: (yH.value - price) / price,
    sellCostH: yH.sellCost, sellTax, balanceH: yH.balance, saleNetH: yH.saleNet, cumCF: yH.cum, cumPrincipalH: yH.cumPrincipal,
    profitH: yH.profit, roiH, annualizedH: roiH !== null && roiH > -1 ? Math.pow(1 + roiH, 1 / H) - 1 : null,
    salePrice, impliedGrowth: g, profitNoAppr, irrNoAppr: irrNoAppr.ok ? irrNoAppr.value : null, irrNoApprReason: irrNoAppr.ok ? "" : irrNoAppr.reason, breakdown,
    irr: irrH.ok ? irrH.value : null, irrReason: irrH.ok ? "" : irrH.reason,
    npv: npv(d, flowsH), discountRate: d, payoffMonth: sched.payoffMonth, loanMonths: sched.n,
  };
  return { errors: [], p, m, years, sched, extraScheds, flows: flowsH };
}

// 以新價格重建物件：貸款成數固定、交易成本依原比例（可選）縮放
export function withPrice(p, price, { scaleCosts = true } = {}) {
  const P = num(p.price);
  const ltv = P > 0 ? (P - num(p.downPayment)) / P : 0;
  const k = P > 0 ? price / P : 1;
  const buyCosts = {};
  for (const [key, v] of Object.entries(p.buyCosts || {})) buyCosts[key] = scaleCosts ? num(v) * k : num(v);
  return { ...p, price, downPayment: price * (1 - ltv), buyCosts };
}

function bisectMax(test, hi0) {
  // 找出 test(price) 為真的最大價格（test 對價格單調遞減）
  let lo = 1, hi = hi0;
  if (!test(lo)) return null;
  let guard = 0;
  while (test(hi) && guard++ < 60) hi *= 2;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (test(mid)) lo = mid; else hi = mid;
    if (hi - lo < 1) break;
  }
  return lo;
}

export function maxPrice(p0, mode, target, { fullCost = false, scaleCosts = true } = {}) {
  const p = { ...blankProperty(), ...p0 };
  const base = analyze(p);
  if (base.errors.length) return { ok: false, reason: base.errors[0] };
  const t = num(target);
  const hi0 = Math.max(num(p.price), 1e6) * 2;
  let price = null;
  const A = (pr) => analyze(withPrice(p, pr, { scaleCosts }), { lite: true }).m;
  if (mode === "netYield") {
    if (!(t > 0)) return { ok: false, reason: "目標淨租金投報率必須大於 0" };
    if (base.m.noi <= 0) return { ok: false, reason: "NOI 小於或等於 0，無法達成任何正的淨租金投報率" };
    if (!fullCost) price = base.m.noi / (t / 100);
    else price = bisectMax((pr) => { const m = A(pr); return m.fullCostNetYield >= t / 100; }, hi0);
  } else if (mode === "monthlyCF") {
    price = bisectMax((pr) => A(pr).monthlyCF >= t, hi0);
  } else if (mode === "coc") {
    price = bisectMax((pr) => { const m = A(pr); return m.coc !== null && m.coc >= t / 100; }, hi0);
  } else if (mode === "flipProfit" || mode === "flipYield") {
    if (!(num(p.salePrice) > 0)) return { ok: false, reason: "價差型反推需先在「5 出售」輸入預估出售總價" };
    price = mode === "flipProfit"
      ? bisectMax((pr) => A(pr).profitH >= t, hi0)
      : bisectMax((pr) => { const m = A(pr); return m.annualizedH !== null && m.annualizedH >= t / 100; }, hi0);
  }
  if (price === null || !ok(price)) return { ok: false, reason: "在目前租金與持有成本下，任何價格都無法達成此目標" };
  const m = A(price);
  const asking = num(p.askingPrice) || num(p.price);
  const gap = asking - price;
  return {
    ok: true, price, asking, gap, cut: Math.max(0, gap), cutPct: asking > 0 ? Math.max(0, gap) / asking : null,
    down: m.down, monthlyPayment: m.monthlyPayment, monthlyCF: m.monthlyCF, netYield: m.netYield, coc: m.coc, profitH: m.profitH, annualizedH: m.annualizedH, H: m.H,
  };
}

export function breakEven(p0) {
  const a = analyze(p0);
  if (a.errors.length) return { ok: false, reason: a.errors[0] };
  const { m, p } = a;
  const vac = Math.min(12, Math.max(0, num(p.vacancyMonths)));
  const outflow = m.annualDebt + m.opex + m.capex + m.rentalTax;
  const rentedMonths = 12 - vac;
  const rent = p.useRooms ? null : rentedMonths > 0 ? outflow / rentedMonths : null;
  let maxVacancy = null, vacNote = "";
  if (m.monthlyRent > 0) {
    const mv = 12 - outflow / m.monthlyRent;
    if (mv < 0) vacNote = "即使全年滿租仍為負現金流"; else maxVacancy = Math.min(12, mv);
  } else vacNote = "租金為 0，無法計算";
  let maxRate = null, rateNote = "";
  if (m.loan <= 0) rateNote = "全額現金購屋，不適用";
  else {
    const cfAt = (r) => analyze({ ...p, loanRate: r, rateChanges: [] }, { lite: true }).m.cfOp1;
    if (cfAt(0) < 0) rateNote = "即使零利率仍無法打平";
    else if (cfAt(30) >= 0) { maxRate = 30; rateNote = "超過 30% 仍可打平"; }
    else {
      let lo = 0, hi = 30;
      for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (cfAt(mid) >= 0) lo = mid; else hi = mid; }
      maxRate = lo;
    }
  }
  const yH = a.years[m.H - 1];
  const sc = num(p.sellCostPct) / 100;
  const salePrice = (m.equity0 + yH.balance + m.sellTax - yH.cum) / (1 - sc);
  const monthlyNeed = m.annualDebt / 12 + (m.opex + m.capex) / 12;
  const reserves = [3, 6, 12].map((k) => ({ months: k, amount: monthlyNeed * k }));
  return { ok: true, rent, rentNote: p.useRooms ? "分租模式請參考整體現金流" : rentedMonths > 0 ? "" : "全年空租，無法計算", maxVacancy, vacNote, maxRate, rateNote, salePrice, monthlyNeed, reserves, H: m.H };
}

export const SCENARIOS = {
  conservative: { label: "保守", appreciation: -2, rentFactor: 0.8, vacancyMonths: 3, rateDelta: 1, costFactor: 1.2 },
  base: { label: "基準", appreciation: null, rentFactor: 1, vacancyMonths: null, rateDelta: 0, costFactor: 1 },
  optimistic: { label: "樂觀", appreciation: 4, rentFactor: 1.1, vacancyMonths: 0, rateDelta: -0.5, costFactor: 1 },
};

const scaleObj = (o, k) => Object.fromEntries(Object.entries(o || {}).map(([a, b]) => [a, num(b) * k]));

export function applyScenario(p, s) {
  const q = { ...p };
  if (s.appreciation !== null && s.appreciation !== undefined && s.appreciation !== "") q.appreciation = num(s.appreciation);
  const rf = num(s.rentFactor, 1);
  q.rent = num(p.rent) * rf;
  q.rooms = (p.rooms || []).map((r) => ({ ...r, rent: num(r.rent) * rf, vacancyMonths: s.vacancyMonths !== null && s.vacancyMonths !== undefined && s.vacancyMonths !== "" ? num(s.vacancyMonths) : r.vacancyMonths }));
  if (s.vacancyMonths !== null && s.vacancyMonths !== undefined && s.vacancyMonths !== "") q.vacancyMonths = num(s.vacancyMonths);
  const rd = num(s.rateDelta);
  q.loanRate = Math.max(0, num(p.loanRate) + rd);
  q.rateChanges = (p.rateChanges || []).map((x) => ({ ...x, rate: Math.max(0, num(x.rate) + rd) }));
  q.extraLoans = (p.extraLoans || []).map((x) => ({ ...x, rate: Math.max(0, num(x.rate) + rd) }));
  if (p.lifeIns) q.lifeIns = { ...p.lifeIns, rate: Math.max(0, num(p.lifeIns.rate) + rd) };
  const cf = num(s.costFactor, 1);
  q.opex = scaleObj(p.opex, cf); q.capex = num(p.capex) * cf;
  return q;
}

function summary(a) {
  if (a.errors.length) return null;
  const { m, years } = a;
  const worst = Math.min(0, ...years.slice(0, m.H).map((y) => y.opCF)); // 主動提前還款不列為營運缺口
  return {
    monthlyCF: m.monthlyCF, annualGap: m.opGap1, minReserve: -worst, equityH: years[m.H - 1].equity,
    profitH: m.profitH, irr: m.irr, irrReason: m.irrReason, dscr: m.dscr, saleNetH: m.saleNetH,
  };
}

export function stressTest(p0, scenarios = SCENARIOS) {
  const p = { ...blankProperty(), ...p0 };
  const out = {};
  for (const [k, s] of Object.entries(scenarios)) out[k] = { label: s.label, ...summary(analyze(applyScenario(p, s))) };
  return out;
}

export function singleTests(p0) {
  const p = { ...blankProperty(), ...p0 };
  const base = analyze(p);
  if (base.errors.length) return [];
  const H = base.m.H;
  const T = [];
  const add = (group, label, q, opts) => T.push({ group, label, ...summary(analyze(q, opts)) });
  add("基準", "目前條件", p);
  for (const d of [0.5, 1, 2]) add("升息", `房貸升息 ${d}%`, applyScenario(p, { rateDelta: d }));
  for (const d of [10, 20, 30]) add("房價下跌", `房價一次下跌 ${d}%`, p, { priceShock: d });
  for (const d of [10, 20, 30]) add("租金下降", `租金下降 ${d}%`, applyScenario(p, { rentFactor: 1 - d / 100 }));
  for (const v of [1, 3, 6, 12]) add("空租", `空租 ${v} 個月`, applyScenario(p, { vacancyMonths: v }));
  for (const c of [100000, 300000, 500000]) add("突發修繕", `第 1 年突發修繕 ${c / 10000} 萬`, p, { extraCapex: { 1: c } });
  if (H > 3) add("提前出售", "第 3 年提前出售", { ...p, holdYears: 3 });
  if (num(p.graceYears) > 0) {
    const g = Math.ceil(num(p.graceYears)) + 1;
    const a = analyze(p, { simYears: Math.max(H, g) });
    const y = a.years[g - 1];
    T.push({ group: "寬限期結束", label: `寬限期結束後（第 ${g} 年）`, monthlyCF: y.opCFPre / 12, annualGap: Math.max(0, -y.opCFPre), minReserve: null, equityH: null, profitH: null, irr: null, irrReason: "此情境僅顯示當年度現金流", dscr: y.dscr });
  }
  add("多項同時", "升息 1%＋租金 −20%＋空租 3 月＋房價 −10%", applyScenario(p, { rateDelta: 1, rentFactor: 0.8, vacancyMonths: 3 }), { priceShock: 10 });
  return T;
}

export const DEFAULT_WEIGHTS = { price: 20, yield: 20, cashflow: 25, debt: 15, risk: 15, data: 5 };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (x, x0, x1) => clamp01((x - x0) / (x1 - x0));

export function healthScore(p0, weights = DEFAULT_WEIGHTS) {
  const p = { ...blankProperty(), ...p0 };
  const a = analyze(p);
  if (a.errors.length) return { complete: false, items: [], reason: a.errors[0] };
  const { m } = a;
  const st = stressTest(p);
  const items = [];
  const mk = (key, label, ratio, rule, why) => items.push({ key, label, weight: num(weights[key]), ratio, rule, why });
  const mk2 = p.market || {};
  const unitP50 = num(mk2.unitP50), area = num(p.area);
  if (unitP50 > 0 && area > 0) {
    const ref = unitP50 * area, r = m.price / ref;
    mk("price", "市場買入價格", 1 - lerp(r, 0.9, 1.2), "購入價 ÷ (區域每坪中位數 × 坪數)：≤0.9 滿分，≥1.2 為 0 分", `購入價為行情參考的 ${(r * 100).toFixed(2)}%`);
  } else mk("price", "市場買入價格", null, "需輸入區域每坪成交單價中位數及建物坪數", "缺少市場行情或坪數，無法評分");
  const ty = num(p.targets?.netYield, 3) / 100;
  mk("yield", "淨租金投報率", ty > 0 ? clamp01(m.netYield / ty) : null, `淨租金投報率 ÷ 目標 ${(ty * 100).toFixed(2)}%，達標即滿分`, `目前 ${(m.netYield * 100).toFixed(2)}%`);
  const c = st.conservative, cfr = m.monthlyCF >= 0 ? (c && c.monthlyCF >= 0 ? 1 : 0.6) : clamp01(0.5 + m.monthlyCF / Math.max(1, m.monthlyRent));
  mk("cashflow", "現金流穩定性", m.monthlyRent > 0 ? cfr : 0, "基準與保守情境皆為正現金流滿分；僅基準為正 60%；基準為負依缺口比例扣分", m.monthlyCF >= 0 ? (c && c.monthlyCF >= 0 ? "基準與保守情境皆為正現金流" : "保守情境出現負現金流") : "基準情境即為負現金流");
  mk("debt", "貸款及償債能力", m.dscr === null ? 1 : lerp(m.dscr, 0.8, 1.25), "DSCR ≥ 1.25 滿分，≤ 0.8 為 0 分；無貸款滿分", m.dscr === null ? "無房貸" : `DSCR ${m.dscr.toFixed(2)}`);
  const need = breakEven(p).monthlyNeed, months = need > 0 ? m.reserve / need : 99;
  mk("risk", "風險承受能力", need > 0 ? lerp(months, 0, 12) : 1, "預備金可支應「零租金時每月房貸＋持有成本」的月數：12 個月以上滿分", need > 0 ? `預備金約可支應 ${months.toFixed(1)} 個月` : "無固定支出");
  const srcType = mk2.sourceType;
  const dr = srcType === "official" || srcType === "licensed" ? (num(mk2.samples) >= 10 ? 1 : 0.5) : srcType === "user" ? 0.4 : null;
  mk("data", "市場資料可信度", dr, "官方統計或授權資料且樣本 ≥ 10 滿分；樣本不足 50%；使用者自填 40%", srcType ? `資料來源：${{ official: "官方統計", licensed: "授權平台", user: "使用者輸入" }[srcType] || srcType}` : "尚無市場資料");
  const totalW = items.reduce((s, i) => s + i.weight, 0);
  const complete = items.every((i) => i.ratio !== null) && totalW > 0;
  for (const i of items) i.score = i.ratio === null ? null : (i.ratio * i.weight * 100) / (totalW || 1);
  const score = complete ? items.reduce((s, i) => s + i.score, 0) : null;
  const level = score === null ? "評估未完成" : score >= 80 ? "符合多數設定目標" : score >= 60 ? "部分符合設定目標" : score >= 40 ? "需要進一步評估" : "與設定目標落差較大";
  return { complete, score, level, items };
}

export function compareRows(list) {
  return list.map((p) => {
    const a = analyze(p);
    if (a.errors.length) return { p, error: a.errors[0] };
    const mp = maxPrice(p, "netYield", num(p.targets?.netYield, 3));
    const st = stressTest(p);
    const at = (y) => { const b = analyze(p, { simYears: Math.max(y, a.m.H), lite: true }); return b.years[y - 1]?.profit ?? null; };
    return {
      p, m: a.m, target: mp.ok ? mp.price : null, gap: mp.ok ? mp.gap : null,
      p5: at(5), p10: at(10), p20: at(20), stressGap: st.conservative?.annualGap ?? null, stressCF: st.conservative?.monthlyCF ?? null,
      unitPrice: num(p.market?.unitP50) || null, dataSource: p.market?.sourceType || null,
    };
  });
}

// 投資模式評估：依使用者設定的目標與假設，判斷此物件是否適合所選投資模式（透明規則，非投資建議）
export const MODE_INFO = {
  A: { name: "價差型", short: "低買高賣，重點看出售淨利與年化報酬" },
  B: { name: "收租型", short: "長期收租，重點看每月現金流、投報率與償債能力" },
  C: { name: "雙收益", short: "收租＋增值，重點看 IRR 與獲利來源組成" },
};
export const DSCR_OK = 1.2;

export function modeVerdict(a) {
  if (!a || a.errors?.length) return null;
  const { m, p } = a;
  const mode = MODE_INFO[p.mode] ? p.mode : "C";
  const t = { ...blankProperty().targets, ...(p.targets || {}) };
  const checks = [], notes = [];
  const add = (label, value, target, pass, fmt) => checks.push({ label, value, target, pass, fmt });
  const stableCF = m.monthlyCFAfterPrepay ?? m.monthlyCF; // 有提前還款時以還款後的穩定期判斷
  const stableDscr = m.dscrAfterPrepay ?? m.dscr;
  const stableCoc = m.cocAfterPrepay ?? m.coc;
  const stableTag = m.prepayImpact && m.afterPrepayYear ? `（提前還款後第 ${m.afterPrepayYear} 年起）` : "";
  let level;
  if (mode === "A") {
    add(`第 ${m.H} 年出售淨利`, m.profitH, num(t.flipProfit), m.profitH >= num(t.flipProfit), "money");
    add("年化報酬率", m.annualizedH, num(t.flipYield) / 100, m.annualizedH !== null && m.annualizedH >= num(t.flipYield) / 100, "pct");
    if (!(m.salePrice > 0)) notes.push(`尚未輸入預估出售總價，出售價依房價年漲跌 ${num(p.appreciation)}% 推估；價差型建議在「5 出售」輸入預估出售總價。`);
    else notes.push(`預估出售總價 ${Math.round(m.salePrice).toLocaleString("zh-TW")} 元，相當於年漲 ${(m.impliedGrowth * 100).toFixed(2)}%。`);
    if (m.H > 5) notes.push(`目前持有 ${m.H} 年；價差型通常持有 1～3 年，持有越久利息與持有成本越高。`);
    if (!(num(p.sellTax) > 0)) notes.push("尚未輸入出售稅負估計。短期出售的房地合一稅可能較高，請手動估計後輸入（本系統不自動計稅）。");
    level = m.profitH <= 0 ? "bad" : checks.every((c) => c.pass) ? "good" : "mid";
  } else if (mode === "B") {
    add(`每月營運現金流${stableTag}`, stableCF, num(t.monthlyCF), stableCF >= num(t.monthlyCF), "money");
    add("淨租金投報率", m.netYield, num(t.netYield) / 100, m.netYield >= num(t.netYield) / 100, "pct");
    add(`現金報酬率${stableTag}`, stableCoc, num(t.coc) / 100, stableCoc !== null && stableCoc >= num(t.coc) / 100, "pct");
    add(`DSCR${stableTag}`, stableDscr, DSCR_OK, stableDscr === null || stableDscr >= DSCR_OK, "ratio");
    if (num(p.appreciation) > 0 || m.salePrice > 0) notes.push(`收租型不建議把房價上漲當成收益：含增值 IRR ${m.irr === null ? "無法計算" : (m.irr * 100).toFixed(2) + "%"}，不含增值 IRR ${m.irrNoAppr === null ? m.irrNoApprReason || "無法計算" : (m.irrNoAppr * 100).toFixed(2) + "%"}。`);
    if (m.prepayImpact) notes.push(`第 1 年含主動提前還款 ${Math.round(m.prepayImpact.total).toLocaleString("zh-TW")} 元，不列為營運虧損。`);
    level = stableCF < 0 && stableDscr !== null && stableDscr < 1 ? "bad" : checks.every((c) => c.pass) ? "good" : "mid";
  } else {
    add(`IRR（持有 ${m.H} 年）`, m.irr, m.discountRate, m.irr !== null && m.irr >= m.discountRate, "pct");
    add(`累計投資淨利（${m.H} 年）`, m.profitH, 0, m.profitH > 0, "money");
    add(`每月營運現金流${stableTag}`, stableCF, num(t.monthlyCF), stableCF >= num(t.monthlyCF), "money");
    const b = m.breakdown, gain = b.cashflow + b.principal + Math.max(0, b.appreciation);
    if (b.appreciation > 0 && gain > 0 && b.appreciation / gain > 0.7) notes.push(`獲利有 ${Math.round((b.appreciation / gain) * 100)}% 來自房價增值假設，若房價不漲，不含增值 IRR 為 ${m.irrNoAppr === null ? m.irrNoApprReason || "無法計算" : (m.irrNoAppr * 100).toFixed(2) + "%"}。`);
    if (m.irr === null) notes.push("IRR " + (m.irrReason || "無法可靠計算") + "。");
    level = m.profitH <= 0 || m.irr === null || m.irr < 0 ? "bad" : checks.every((c) => c.pass) ? "good" : "mid";
  }
  const name = MODE_INFO[mode].name;
  const title = level === "good" ? `適合以${name}投資` : level === "mid" ? `以${name}投資需再評估` : `不適合以${name}投資`;
  const passN = checks.filter((c) => c.pass).length;
  const summary = level === "good" ? `${checks.length} 項目標全部達成。` : `${checks.length} 項目標達成 ${passN} 項：未達成「${checks.filter((c) => !c.pass).map((c) => c.label).join("」「")}」。`;
  return { mode, name, short: MODE_INFO[mode].short, level, title, summary, checks, notes };
}

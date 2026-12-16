import { describe, it, expect } from "vitest";
import { parseMoiRecords, statsFromRecords, seasonCandidates, seasonLabel, fetchLatestCounty, moiSeasonUrl, COUNTY_CODE, prevSeason } from "../hr/market.js";
import { topoFeatures, breaks, colorFor, PALETTE } from "../hr/map.jsx";
import { calcLoan } from "../hr/mortgage.jsx";
import { SNAPSHOT } from "../hr/marketData.js";
import { pmt } from "../hr/finance.js";

// 匿名測試資料（虛構行政區交易，非真實個資）
const H1 = "鄉鎮市區,交易標的,土地位置建物門牌,土地移轉總面積平方公尺,都市土地使用分區,非都市土地使用分區,非都市土地使用編定,交易年月日,交易筆棟數,移轉層次,總樓層數,建物型態,主要用途,主要建材,建築完成年月,建物移轉總面積平方公尺,建物現況格局-房,建物現況格局-廳,建物現況格局-衛,建物現況格局-隔間,有無管理組織,總價元,單價元平方公尺,車位類別,車位移轉總面積平方公尺,車位總價元,備註,編號";
const H2 = "The villages and towns urban district,transaction sign,land sector position building sector house number plate,x,x,x,x,transaction year month and day,x,x,x,building state,x,x,x,building shifting total area,x,x,x,x,x,total price NTD,the unit price (NTD / square meter),x,x,x,the note,serial number";
const row = (d, date, type, area, total, note = "", id) => `${d},房地(土地+建物),測試路${id}號,10,住,,,${date},土地1建物1車位0,三層,十層,${type},住家用,鋼筋混凝土造,1000101,${area},2,1,1,有,有,${total},0,,0,0,${note},T${id}`;
function csv(n = 12) {
  const rows = [H1, H2];
  for (let i = 0; i < n; i++) rows.push(row("甲區", "1150701", "住宅大樓(11層含以上有電梯)", 33.05785, 10000000 + i * 100000, "", i));
  rows.push(row("甲區", "1150701", "店面(店鋪)", 33.05785, 50000000, "", 900));
  rows.push(row("甲區", "1150701", "公寓(5樓含以下無電梯)", 33.05785, 9000000, "親友間交易", 901));
  return rows.join("\n");
}

describe("v0.3.0 行情：住宅合計與線上取得", () => {
  it("住宅合計排除店面，特殊交易排除", () => {
    const r = parseMoiRecords(csv());
    expect(r.ok).toBe(true);
    expect(r.log.special).toBe(1);
    const st = statsFromRecords(r.recs, { county: "臺北市" });
    const res = st.find((x) => x.type === "住宅"), all = st.find((x) => x.type === "全部");
    expect(res.samples).toBe(12);
    expect(all.samples).toBe(13);
    expect(res.unitP50).toBeCloseTo(10550000 / 10, -2); // 10 坪
  });
  it("季別候選由新到舊、跨年", () => {
    expect(seasonCandidates(new Date(2026, 11, 15), 4)).toEqual(["115S4", "115S3", "115S2", "115S1"]);
    expect(seasonCandidates(new Date(2027, 0, 5), 2)).toEqual(["116S1", "115S4"]);
    expect(seasonLabel("115S3")).toBe("民國 115 年第 3 季");
    expect(moiSeasonUrl("新北市", "115S3")).toContain("fileName=f_lvr_land_a.csv");
    expect(Object.keys(COUNTY_CODE).length).toBe(22);
  });
  it("跳過尚未發布（回傳 HTML）的季別，從最新可用季往回合併 4 季", async () => {
    const calls = [];
    const fetchImpl = async (u) => { calls.push(u); return { ok: true, text: async () => (u.includes("115S4") ? "<html>系統訊息</html>" : "\uFEFF" + csv()) }; };
    const r = await fetchLatestCounty("臺北市", { fetchImpl, today: new Date(2026, 11, 15) });
    expect(r.ok).toBe(true);
    expect(r.season).toBe("115S3");
    expect(r.seasons).toEqual(["114S4", "115S1", "115S2", "115S3"]);
    expect(calls.length).toBe(5);
    // 四季檔案內容相同（同編號）→ 跨季去重後仍為 12 筆住宅
    expect(r.log.crossDup).toBe(13 * 3);
    expect(r.stats.some((x) => x.type === "住宅" && x.samples === 12)).toBe(true);
  });
  it("四季合併：不同季的成交累加，缺少的季別略過", async () => {
    const seasonCsv = (s) => {
      const rows = [H1, H2];
      const base = { "115S3": ["1150801", 0], "115S2": ["1150501", 100], "115S1": ["1150201", 200] }[s];
      if (!base) return "<html>尚未提供</html>";
      for (let i = 0; i < 5; i++) rows.push(row("乙區", base[0], "透天厝", 33.05785, 9000000 + i * 1000000, "", base[1] + i));
      return rows.join("\n");
    };
    const progress = [];
    const fetchImpl = async (u) => ({ ok: true, text: async () => seasonCsv(/season=(\w+)/.exec(u)[1]) });
    const r = await fetchLatestCounty("臺北市", { fetchImpl, today: new Date(2026, 8, 20), onProgress: (t) => progress.push(t) });
    expect(r.ok).toBe(true);
    expect(r.seasons).toEqual(["115S1", "115S2", "115S3"]);
    const z = r.stats.find((x) => x.district === "乙區" && x.type === "住宅");
    expect(z.samples).toBe(15);
    expect(z.unitP50).toBeCloseTo(11000000 / 10, -2);
    expect(progress.length).toBeGreaterThan(3);
  });
  it("標記同一天、同總價、同坪數的多筆成交", () => {
    const rows = [H1, H2];
    for (let i = 0; i < 4; i++) rows.push(row("丙區", "1150917", "透天厝", 163.06, 12600000, "", 500 + i));
    for (let i = 0; i < 3; i++) rows.push(row("丙區", "1150301", "透天厝", 100 + i * 20, 8000000 + i * 500000, "", 600 + i));
    const st = statsFromRecords(parseMoiRecords(rows.join("\n")).recs, { county: "臺北市" });
    const z = st.find((x) => x.type === "住宅");
    expect(z.samples).toBe(7);
    expect(z.batchRecs).toBe(4);
    expect(z.batchGroups).toBe(1);
    expect(prevSeason("115S1")).toBe("114S4");
    expect(prevSeason("115S3")).toBe("115S2");
  });
  it("連線失敗回傳明確原因、不支援的縣市", async () => {
    const r = await fetchLatestCounty("臺北市", { fetchImpl: async () => { throw new Error("offline"); } });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain("無法連線");
    expect((await fetchLatestCounty("火星市")).ok).toBe(false);
  });
  it("內建快照涵蓋 22 縣市且數值合理", () => {
    expect(new Set(SNAPSHOT.map((x) => x.county)).size).toBe(22);
    for (const x of SNAPSHOT) { expect(x.unitP25).toBeLessThanOrEqual(x.unitP50); expect(x.unitP50).toBeLessThanOrEqual(x.unitP75); expect(x.samples).toBeGreaterThan(0); }
  });
});

describe("v0.3.0 地圖工具", () => {
  it("TopoJSON 解碼（量化座標、反向弧）", () => {
    const topo = { type: "Topology", transform: { scale: [1, 1], translate: [100, 20] }, arcs: [[[0, 0], [1, 0], [0, 1]], [[1, 1], [-1, 0], [0, -1]]],
      objects: { t: { type: "GeometryCollection", geometries: [{ type: "Polygon", arcs: [[0, 1]], properties: { TOWNNAME: "甲區" } }, { type: "MultiPolygon", arcs: [[[~1, ~0]]], properties: {} }] } } };
    const f = topoFeatures(topo, "t");
    expect(f[0].geometry.coordinates[0]).toEqual([[100, 20], [101, 20], [101, 21], [100, 21], [100, 20]]);
    expect(f[0].properties.TOWNNAME).toBe("甲區");
    expect(f[1].geometry.type).toBe("MultiPolygon");
    expect(f[1].geometry.coordinates[0][0][0]).toEqual([100, 20]);
  });
  it("分級色彩", () => {
    const br = breaks([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(br).toEqual([3, 5, 7, 9]);
    expect(colorFor(1, br)).toBe(PALETTE[0]);
    expect(colorFor(10, br)).toBe(PALETTE[4]);
    expect(colorFor(null, br)).toBe("#cbd5e1");
    expect(breaks([])).toEqual([]);
  });
});

describe("v0.3.0 房貸試算", () => {
  it("房價×成數、本息平均攤還", () => {
    const r = calcLoan({ mode: "price", price: 10000000, ltv: 80, rate: 2, years: 30, grace: 0, type: "annuity" });
    expect(r.principal).toBe(8000000);
    expect(r.down).toBe(2000000);
    expect(r.after).toBeCloseTo(pmt(8000000, 0.02 / 12, 360), 6);
    expect(r.totalPaid).toBeCloseTo(r.after * 360, 0);
    expect(r.totalInterest).toBeCloseTo(r.totalPaid - 8000000, 0);
    expect(r.yearly.length).toBe(30);
    expect(r.yearly[29].balance).toBe(0);
  });
  it("寬限期：期間只繳利息、之後月付增加", () => {
    const r = calcLoan({ mode: "loan", loan: 6000000, rate: 2.4, years: 20, grace: 2, type: "annuity" });
    expect(r.first).toBeCloseTo(6000000 * 0.024 / 12, 6);
    expect(r.after).toBeCloseTo(pmt(6000000, 0.024 / 12, 216), 6);
    expect(r.down).toBeNull();
  });
  it("本金平均攤還：首期最高、逐月遞減", () => {
    const r = calcLoan({ mode: "loan", loan: 3600000, rate: 3, years: 30, grace: 0, type: "principal" });
    expect(r.maxPay).toBeCloseTo(10000 + 9000, 6);
    expect(r.after).toBe(r.maxPay);
  });
  it("無效輸入", () => {
    expect(calcLoan({ mode: "loan", loan: 0, rate: 2, years: 30 }).ok).toBe(false);
  });
});

import { validateRange, seasonsForRange, fetchCountyRange, seasonOf, monthsBetween } from "../hr/marketRange.js";
describe("v0.4.0 自訂交易期間", () => {
  const today = new Date(2026, 11, 15);
  it("期間驗證與季別換算", () => {
    expect(seasonOf("2024-01")).toBe("113S1");
    expect(seasonOf("2024-12")).toBe("113S4");
    expect(monthsBetween("2024-01", "2024-12")).toBe(12);
    expect(seasonsForRange("2024-01", "2024-12")).toEqual(["113S1", "113S2", "113S3", "113S4", "114S1"]);
    expect(seasonsForRange("2012-01", "2012-12")).toEqual(["101S4", "102S1"]);
    expect(validateRange("2024-01", "2024-12", today)).toBeNull();
    expect(validateRange("2024-12", "2024-01", today)).toContain("不能晚於結束");
    expect(validateRange("2011-01", "2012-12", today)).toContain("2012 年 8 月");
    expect(validateRange("2026-01", "2027-01", today)).toContain("不能晚於本月");
    expect(validateRange("2020-01", "2024-01", today)).toContain("最長 36");
  });
  it("依交易日期篩選，略過尚未發布的季別", async () => {
    const seasonCsv = (s) => {
      const map = { "115S2": ["1150415", "1150520", "1150301"], "115S3": ["1150801", "1150630"] };
      if (!map[s]) return "<html>尚未提供</html>";
      const rows = [H1, H2];
      map[s].forEach((d, i) => rows.push(row("丁區", d, "華廈", 33.05785, 10000000 + i * 1000000, "", s + i)));
      return rows.join("\n");
    };
    const fetchImpl = async (u) => ({ ok: true, text: async () => seasonCsv(/season=(\w+)/.exec(u)[1]) });
    const r = await fetchCountyRange("臺北市", { from: "2026-04", to: "2026-07", fetchImpl, today });
    expect(r.ok).toBe(true);
    expect(r.seasons).toEqual(["115S2", "115S3"]);
    expect(r.missing).toEqual(["115S4"]);
    const z = r.stats.find((x) => x.district === "丁區" && x.type === "住宅");
    expect(z.samples).toBe(3); // 3/1 與 8/1 在期間外
    expect(r.log.outOfRange).toBe(2);
    expect(r.dataEnd).toBe("2026-06-30");
    expect((await fetchCountyRange("臺北市", { from: "2026-07", to: "2026-04", fetchImpl, today })).ok).toBe(false);
  });
});

describe("v0.4.2 房貸壽險", () => {
  it("保費貸款以本息平均攤還，計入月付與現金流，不影響初期投入", async () => {
    const { analyze, demoProperty } = await import("../hr/finance.js");
    const base = analyze(demoProperty(), { lite: true }).m;
    const a = analyze({ ...demoProperty(), lifeIns: { amount: 1000000, years: 20, rate: 2.2 } }, { lite: true });
    const r = 0.022 / 12, n = 240, pay = (1000000 * r) / (1 - Math.pow(1 + r, -n));
    expect(a.m.lifeMonthlyPayment).toBeCloseTo(pay, 2);
    expect(a.m.totalMonthlyPayment).toBeCloseTo(base.totalMonthlyPayment + pay, 2);
    expect(a.m.extraMonthlyPayment).toBe(base.extraMonthlyPayment);
    expect(a.m.equity0).toBe(base.equity0);
    expect(a.m.monthlyCF).toBeLessThan(base.monthlyCF);
    expect(a.m.lifeAmount).toBe(1000000);
    expect(a.extraScheds.some((x) => x.name.startsWith("房貸壽險"))).toBe(true);
    expect(base.lifeMonthlyPayment).toBe(0);
  });
  it("驗證：金額為負或年期為 0 時提示", async () => {
    const { analyze, demoProperty } = await import("../hr/finance.js");
    expect(analyze({ ...demoProperty(), lifeIns: { amount: -1, years: 20, rate: 2 } }).errors).toContain("房貸壽險：貸款金額不可為負數");
    expect(analyze({ ...demoProperty(), lifeIns: { amount: 500000, years: 0, rate: 2 } }).errors).toContain("房貸壽險：年期必須大於 0");
  });
  it("初學者房貸試算加入房貸壽險", async () => {
    const { calcLoan } = await import("../hr/mortgage.jsx");
    const r = calcLoan({ mode: "loan", loan: 10000000, rate: 2, years: 30, grace: 0, type: "annuity", lifeAmt: 600000, lifeYears: 20, lifeRate: 2.2 });
    const q = 0.022 / 12, pay = (600000 * q) / (1 - Math.pow(1 + q, -240));
    expect(r.life.pay).toBeCloseTo(pay, 2);
    expect(calcLoan({ mode: "loan", loan: 10000000, rate: 2, years: 30, grace: 0, type: "annuity" }).life).toBe(null);
  });
});

import { toRgba } from "../hr/pngfix.js";
describe("v0.5.1 PNG 匯出色彩轉換", () => {
  it("color(srgb …) 轉為 rgba()", () => {
    expect(toRgba("color(srgb 0.5 0.25 1 / 0.14)")).toBe("rgba(128, 64, 255, 0.14)");
    expect(toRgba("color(srgb 1 1 1)")).toBe("rgba(255, 255, 255, 1)");
    expect(toRgba("0px 1px 2px color(srgb 0 0 0 / 0.5)")).toBe("0px 1px 2px rgba(0, 0, 0, 0.5)");
  });
  it("一般顏色不變、無法換算的色彩空間改為透明", () => {
    expect(toRgba("rgb(1, 2, 3)")).toBe("rgb(1, 2, 3)");
    expect(toRgba("oklch(0.7 0.1 200)")).toBe("rgba(0, 0, 0, 0)");
  });
});

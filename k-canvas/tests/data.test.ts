import { describe, it, expect } from "vitest";
import { num, rocToIso, parseTwseStockDay, parseTpexTradingStock, parseFinMind, normalizeBars } from "../src/data/parse";
import { aggregate, weekKey, monthsBetween, taipeiToday } from "../src/data/aggregate";
import { parseCsv } from "../src/data/csv";

describe("格式解析", () => {
  it("千分位、無成交符號", () => {
    expect(num("1,234.50")).toBe(1234.5);
    expect(num("--")).toBeNull();
    expect(num("")).toBeNull();
    expect(num("X0.00")).toBe(0);
    expect(num("+5.00")).toBe(5);
  });
  it("民國日期", () => {
    expect(rocToIso("115/12/01")).toBe("2026-12-01");
    expect(rocToIso("99/01/05")).toBe("2010-01-05");
    expect(rocToIso("1151201")).toBe("2026-12-01");
    expect(rocToIso("2026/02/30")).toBeNull();
    expect(rocToIso("2026-01-02")).toBe("2026-01-02");
  });
  it("TWSE STOCK_DAY：跳過無成交日", () => {
    const r = parseTwseStockDay({
      stat: "OK",
      fields: ["日期", "成交股數", "成交金額", "開盤價", "最高價", "最低價", "收盤價", "漲跌價差", "成交筆數"],
      data: [
        ["115/12/01", "25,000,123", "1", "1,010.00", "1,025.00", "1,005.00", "1,020.00", "+10.00", "1"],
        ["115/12/02", "0", "0", "--", "--", "--", "--", " 0.00", "0"],
      ],
    });
    expect(r.bars).toEqual([{ time: "2026-12-01", open: 1010, high: 1025, low: 1005, close: 1020, volume: 25000123 }]);
    expect(r.skipped[0].date).toBe("2026-12-02");
  });
  it("TWSE 查無資料", () => {
    expect(parseTwseStockDay({ stat: "很抱歉，沒有符合條件的資料!" }).bars).toEqual([]);
  });
  it("TPEx：張數換算成股數", () => {
    const r = parseTpexTradingStock({ tables: [{ fields: ["日 期", "成交張數", "成交仟元", "開盤", "最高", "最低", "收盤", "漲跌", "筆數"], data: [["115/12/01", "1,234", "1", "400.0", "410.5", "398.0", "405.0", "5.0", "10"]] }] });
    expect(r.bars[0]).toEqual({ time: "2026-12-01", open: 400, high: 410.5, low: 398, close: 405, volume: 1234000 });
  });
  it("FinMind", () => {
    const r = parseFinMind({ data: [{ date: "2026-12-01", open: 10, max: 11, min: 9, close: 10.5, Trading_Volume: 1000 }, { date: "2026-12-02", open: 0, max: 0, min: 0, close: 0, Trading_Volume: 0 }] });
    expect(r.bars.length).toBe(1);
    expect(r.skipped.length).toBe(1);
  });
  it("排序去重", () => {
    const b = (t: string, c: number) => ({ time: t, open: c, high: c, low: c, close: c, volume: 1 });
    expect(normalizeBars([b("2026-01-03", 1), b("2026-01-02", 2), b("2026-01-03", 3)]).map((x) => x.close)).toEqual([2, 3]);
  });
});

describe("週K／月K聚合", () => {
  const d = (time: string, o: number, h: number, l: number, c: number, v: number) => ({ time, open: o, high: h, low: l, close: c, volume: v });
  const daily = [
    d("2026-11-27", 10, 12, 9, 11, 100), // 週五
    d("2026-11-30", 11, 15, 10, 14, 200), // 週一
    d("2026-12-01", 14, 16, 13, 13, 300),
    d("2026-12-04", 13, 14, 8, 9, 400), // 週五
  ];
  it("週一為週的起點、跨月同一週", () => {
    expect(weekKey("2026-11-30")).toBe("2026-11-30");
    expect(weekKey("2026-12-06")).toBe("2026-11-30");
    const w = aggregate(daily, "W");
    expect(w.length).toBe(2);
    expect(w[1]).toEqual(d("2026-11-30", 11, 16, 8, 9, 900));
  });
  it("月K：開＝第一筆、高＝最高、低＝最低、收＝最後一筆、量加總", () => {
    const m = aggregate(daily, "M");
    expect(m).toEqual([d("2026-11-27", 10, 15, 9, 14, 300), d("2026-12-01", 14, 16, 8, 9, 700)]);
  });
  it("月份清單", () => {
    expect(monthsBetween("2025-11-15", "2026-02-01")).toEqual(["2025-11-01", "2025-12-01", "2026-01-01", "2026-02-01"]);
  });
  it("台北時區今天", () => {
    expect(taipeiToday(new Date("2026-12-31T17:00:00Z"))).toBe("2027-01-01");
  });
});

describe("CSV 匯入", () => {
  it("標題列與千分位", () => {
    const r = parseCsv('日期,開盤,最高,最低,收盤,成交量\n2026/12/01,"1,010",1025,1005,1020,"25,000"\nbad,1,2,3,4,5\n');
    expect(r.bars.length).toBe(1);
    expect(r.bars[0].volume).toBe(25000);
    expect(r.skipped).toBe(1);
  });
  it("沒有標題列、民國日期", () => {
    const r = parseCsv("115/12/02,10,11,9,10.5,100\n115/12/01,10,11,9,10,100");
    expect(r.bars.map((b) => b.time)).toEqual(["2026-12-01", "2026-12-02"]);
  });
  it("缺少必要欄位", () => {
    expect(parseCsv("a,b\n1,2").errors.length).toBe(1);
  });
});

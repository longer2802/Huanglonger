import { describe, it, expect } from "vitest";
import { COUNTIES, importMoiCSV, rocDate, quantile, parseCSV, typeOf } from "../hr/market.js";

const H = "鄉鎮市區,交易標的,土地位置建物門牌,交易年月日,建物型態,建物移轉總面積平方公尺,總價元,單價元平方公尺,車位總價元,車位移轉總面積平方公尺,備註,編號";
const E = "The villages and towns urban district,transaction sign,address,date,building state,building shifting total area,total price NTD,unit price,berth total price,berth area,note,serial";
const row = (d, date, type, area, total, parkP = 0, parkA = 0, note = "", id) => [d, "房地(土地+建物)", "某路一段1~50號", date, type, area, total, "", parkP, parkA, note, id].join(",");

describe("行政區", () => {
  it("22 縣市", () => expect(Object.keys(COUNTIES).length).toBe(22));
  it("行政區數量", () => expect(Object.values(COUNTIES).flat().length).toBe(368));
});

describe("實價登錄 CSV", () => {
  it("民國年轉換", () => {
    expect(rocDate("1130512")).toBe("2024-05-12");
    expect(rocDate("990101")).toBe("2010-01-01");
    expect(rocDate("abc")).toBeNull();
  });
  it("四分位數", () => {
    expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
    expect(quantile([], 0.5)).toBeNull();
  });
  it("CSV 引號", () => expect(parseCSV('a,"b,c","d""e"\n1,2,3')).toEqual([["a", "b,c", 'd"e'], ["1", "2", "3"]]));
  it("型態", () => expect(typeOf("住宅大樓(11層含以上有電梯)")).toBe("電梯大樓"));
  it("清洗、車位扣除與統計", () => {
    const lines = [H, E];
    for (let i = 0; i < 12; i++) lines.push(row("中山區", "11301" + String(10 + i), "住宅大樓(11層含以上有電梯)", 33.05785, 10000000 + i * 100000, 0, 0, "", "A" + i));
    lines.push(row("中山區", "1130301", "住宅大樓(11層含以上有電梯)", 66.1157, 22000000, 2000000, 33.05785, "", "P1"));
    lines.push(row("中山區", "1130301", "住宅大樓(11層含以上有電梯)", 66.1157, 22000000, 2000000, 33.05785, "", "P1"));
    lines.push(row("中山區", "1130302", "公寓(5樓含以下無電梯)", 33.05785, 5000000, 0, 0, "親友間交易", "S1"));
    lines.push(["中山區", "土地", "x", "1130303", "其他", "0", "3000000", "", "0", "0", "", "L1"].join(","));
    const r = importMoiCSV(lines.join("\n"), "台北市");
    expect(r.ok).toBe(true);
    expect(r.log).toMatchObject({ header2: 1, dup: 1, special: 1, landOnly: 1, kept: 13 });
    const s = r.stats.find((x) => x.type === "電梯大樓");
    expect(s.county).toBe("臺北市");
    expect(s.samples).toBe(13);
    expect(s.insufficient).toBe(false);
    expect(s.periodStart).toBe("2024-01-10");
    expect(Math.round(Math.max(...[s.unitP75]))).toBeGreaterThan(1000000);
    const units = r.stats.find((x) => x.type === "全部");
    expect(units.samples).toBe(13);
  });
  it("車位扣除後每坪單價", () => {
    const r = importMoiCSV([H, row("大安區", "1130301", "住宅大樓", 66.1157, 22000000, 2000000, 33.05785, "", "1")].join("\n"));
    expect(Math.round(r.stats[0].unitP50)).toBe(2000000);
    expect(r.stats[0].insufficient).toBe(true);
  });
  it("非官方格式", () => expect(importMoiCSV("a,b\n1,2").ok).toBe(false));
});

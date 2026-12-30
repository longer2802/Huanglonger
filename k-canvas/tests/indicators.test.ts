import { describe, it, expect } from "vitest";
import { sma, ema, boll, rsi, kd, macd, atr, obv, bias, willr, zigzag } from "../src/indicators/calc";

const bars = Array.from({ length: 60 }, (_, i) => {
  const c = 100 + Math.sin(i / 5) * 10 + i * 0.2;
  return { time: `2026-01-${String(i + 1).padStart(2, "0")}`, open: c - 0.5, high: c + 1, low: c - 1, close: c, volume: 1000 + i };
});

describe("技術指標", () => {
  it("SMA 暖機期為 null", () => {
    const s = sma([1, 2, 3, 4, 5], 3);
    expect(s).toEqual([null, null, 2, 3, 4]);
  });
  it("EMA 以 SMA 為初值", () => {
    const e = ema([1, 2, 3, 4, 5], 3);
    expect(e[2]).toBe(2);
    expect(e[3]).toBeCloseTo(3);
  });
  it("布林通道：中軌＝MA20，上下軌對稱", () => {
    const b = boll(bars, 20, 2);
    expect(b.mid[18]).toBeNull();
    const m = sma(bars.map((x) => x.close), 20)[30]!;
    expect(b.mid[30]).toBeCloseTo(m);
    expect(b.up[30]! - b.mid[30]!).toBeCloseTo(b.mid[30]! - b.dn[30]!);
  });
  it("RSI 在 0~100、全漲為 100", () => {
    const up = Array.from({ length: 20 }, (_, i) => ({ time: "", open: i, high: i, low: i, close: i + 1, volume: 1 }));
    expect(rsi(up, 6)[19]).toBe(100);
    for (const v of rsi(bars, 14)) if (v != null) expect(v >= 0 && v <= 100).toBe(true);
  });
  it("KD 在 0~100、暖機期為 null", () => {
    const r = kd(bars);
    expect(r.K[7]).toBeNull();
    for (const v of r.K) if (v != null) expect(v >= 0 && v <= 100).toBe(true);
  });
  it("MACD：柱狀體＝(DIF-DEA)×2", () => {
    const m = macd(bars);
    const i = 50;
    expect(m.hist[i]).toBeCloseTo((m.dif[i]! - m.dea[i]!) * 2);
    expect(m.dea[30]).toBeNull();
  });
  it("最高＝最低時不除以零", () => {
    const flat = Array.from({ length: 30 }, () => ({ time: "", open: 10, high: 10, low: 10, close: 10, volume: 0 }));
    expect(kd(flat).K[29]).toBe(50);
    expect(willr(flat)[29]).toBeNull();
    expect(rsi(flat)[29]).toBe(50);
    expect(atr(flat)[29]).toBe(0);
  });
  it("OBV、BIAS、ZigZag", () => {
    expect(obv(bars.slice(0, 3))).toEqual([0, 1001, 2003]);
    expect(bias(bars, 6)[4]).toBeNull();
    expect(zigzag(bars, 5).length).toBeGreaterThan(1);
  });
});

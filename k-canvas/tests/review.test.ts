import { describe, it, expect } from "vitest";
import { review, summarize } from "../src/lib/review";

const mk = (start: number, closes: number[], hl = 1) => closes.map((c, i) => ({ time: `2026-03-${String(start + i).padStart(2, "0")}`, open: c, high: c + hl, low: c - hl, close: c, volume: 1 }));

describe("歷史驗證", () => {
  const bars = [...mk(1, [100, 100]), ...mk(3, [101, 103, 105, 104, 108])];
  it("只用截止日之後的資料", () => {
    const r = review({ cutoffDate: "2026-03-02", cutoffPrice: 100, direction: "up", horizon: 5, target: 106, stop: 95 }, bars);
    expect(r.outcome).toBe("符合預期");
    expect(r.endDate).toBe("2026-03-07");
    expect(r.target).toBe("達成");
    expect(r.targetDate).toBe("2026-03-05");
    expect(r.mfePct).toBeCloseTo(9);
  });
  it("期限未到不計入", () => {
    const r = review({ cutoffDate: "2026-03-05", cutoffPrice: 105, direction: "up", horizon: 5 }, bars);
    expect(r.outcome).toBe("尚未到期");
  });
  it("同一根K棒同時碰到目標與停損：順序不明", () => {
    const b = [{ time: "2026-04-01", open: 100, high: 120, low: 80, close: 100, volume: 1 }];
    const r = review({ cutoffDate: "2026-03-31", cutoffPrice: 100, direction: "up", horizon: 1, target: 110, stop: 90 }, b);
    expect(r.target).toBe("順序不明");
  });
  it("沒有方向＝資料不足", () => {
    expect(review({ cutoffDate: "2026-03-02", cutoffPrice: 100, direction: "", horizon: 5 }, bars).outcome).toBe("資料不足");
  });
  it("統計：尚未到期與資料不足不進分母", () => {
    const s = summarize([
      { group: "W底", r: { outcome: "符合預期", reason: "", target: "達成", stopHit: false } },
      { group: "W底", r: { outcome: "未符合預期", reason: "", target: "未達成", stopHit: true } },
      { group: "M頭", r: { outcome: "尚未到期", reason: "", target: "未設定", stopHit: false } },
      { group: "M頭", r: { outcome: "資料不足", reason: "", target: "未設定", stopHit: false } },
    ]);
    expect(s.total.n).toBe(2);
    expect(s.total.ok).toBe(1);
    expect(s.pending).toBe(1);
    expect(s.insufficient).toBe(1);
  });
});

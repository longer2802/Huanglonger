import { describe, it, expect } from "vitest";
import { Mapper, snap } from "../src/draw/coords";
import { evaluatePattern } from "../src/draw/patterns";
import type { Drawing } from "../src/draw/types";

const bars = Array.from({ length: 10 }, (_, i) => ({ time: `2026-05-${String(i + 4).padStart(2, "0")}`, open: 100, high: 105, low: 95, close: 100 + i, volume: 1000 }));
const view = (x0: number, bs: number) => ({ x0, bs, w: 800, h: 400, p2y: (p: number) => 400 - p * 2, y2p: (y: number) => (400 - y) / 2 });

describe("座標綁定日期與價格", () => {
  it("縮放、平移後同一錨點回到相同日期與價格", () => {
    const m1 = new Mapper(bars, view(10, 8));
    const a = m1.fromPx(m1.x(3.5), 400 - 101 * 2)!;
    expect(a.d).toBe("2026-05-07");
    expect(a.o).toBeCloseTo(0.5);
    expect(a.p).toBeCloseTo(101);
    const m2 = new Mapper(bars, view(-300, 20)); // 另一種縮放與平移
    const px = m2.toPx(a)!;
    expect(m2.i(px.x)).toBeCloseTo(3.5);
  });
  it("未來區域：最後已知交易日＋交易序號，新增行情後對應到實際那根K棒", () => {
    const m1 = new Mapper(bars, view(0, 10));
    const a = m1.fromPx(m1.x(12), 200)!; // 最後一根是 9，未來第 3 根
    expect(a.d).toBe("2026-05-13");
    expect(a.o).toBeCloseTo(3);
    const more = [...bars, ...["2026-05-14", "2026-05-15", "2026-05-18"].map((t) => ({ time: t, open: 1, high: 1, low: 1, close: 1, volume: 1 }))];
    const m2 = new Mapper(more, view(0, 10));
    expect(m2.anchorIdx(a)).toBe(12);
    expect(m2.dates[12]).toBe("2026-05-18");
  });
  it("磁吸到最近的開高低收", () => {
    const m = new Mapper(bars, view(0, 10));
    const s = snap(m, m.x(2) + 2, 400 - 104 * 2, "strong");
    expect(s.y).toBe(400 - 105 * 2);
    expect(snap(m, m.x(2), 400 - 150 * 2, "weak").snapped).toBe(false);
  });
});

describe("W底判定", () => {
  const mk = (closes: number[]) => closes.map((c, i) => ({ time: `2026-06-${String(i + 1).padStart(2, "0")}`, open: c, high: c + 0.5, low: c - 0.5, close: c, volume: 1000 }));
  const d = (pts: [number, number][], params = {}): Drawing => ({ id: "x", kind: "pattern", layer: "main", style: { color: "#f00", width: 2, opacity: 1, dash: "solid" }, createdAt: 0, meta: { pattern: "wbottom", params }, pts: pts.map(([i, p]) => ({ d: `2026-06-${String(i + 1).padStart(2, "0")}`, o: 0, p })) });
  it("收盤突破頸線＝符合確認條件，目標＝頸線＋高度", () => {
    const b = mk([100, 90, 95, 100, 95, 91, 96, 101, 103]);
    const m = new Mapper(b, view(0, 10));
    const r = evaluatePattern(d([[1, 90], [3, 100], [5, 91]]), m)!;
    expect(r.height).toBe(10);
    expect(r.target).toBe(110);
    expect(r.status).toBe("符合確認條件");
    expect(r.statusDate).toBe("2026-06-08");
  });
  it("跌破兩底低點＝符合失效條件", () => {
    const b = mk([100, 90, 95, 100, 95, 91, 89]);
    const r = evaluatePattern(d([[1, 90], [3, 100], [5, 91]]), new Mapper(b, view(0, 10)))!;
    expect(r.status).toBe("符合失效條件");
  });
  it("尚未突破＝等待確認；第二底在未來＝手動假設", () => {
    const b = mk([100, 90, 95, 100, 95, 91, 96]);
    expect(evaluatePattern(d([[1, 90], [3, 100], [5, 91]]), new Mapper(b, view(0, 10)))!.status).toBe("等待確認");
    const fut = d([[1, 90], [3, 100], [5, 91]]);
    fut.pts[2] = { d: "2026-06-07", o: 3, p: 91 }; // 最後已知交易日＋未來第 3 根
    expect(evaluatePattern(fut, new Mapper(b, view(0, 10)))!.status).toBe("手動假設");
  });
  it("連續 2 天確認", () => {
    const b = mk([100, 90, 95, 100, 95, 91, 96, 101, 99, 101, 102]);
    const r = evaluatePattern(d([[1, 90], [3, 100], [5, 91]], { confirmDays: 2 }), new Mapper(b, view(0, 10)))!;
    expect(r.statusDate).toBe("2026-06-11");
  });
});

import { describe, expect, it } from "vitest";
import { analyzeLayout, rectOf, suggestLayout, suggestedMoveSec, type FloorLayout } from "../src/engine/layout";
import { preset } from "../src/engine/presets";

describe("工作區規劃", () => {
  it("早餐店 6m×4m 建議配置：每站一台、全部在場地內、不重疊，依站別順序沿牆排列", () => {
    const c = preset("breakfast");
    const { layout, overflow } = suggestLayout(c, 600, 400);
    expect(overflow).toBe(0);
    expect(layout.items).toHaveLength(c.stations.length);
    const m = analyzeLayout(layout, c);
    expect(m.issues.filter((x) => x.kind !== "narrow")).toEqual([]);
    expect(m.legs).toHaveLength(c.stations.length - 1);
    expect(m.totalFlowCm).toBeGreaterThan(0);
  });

  it("設備數 2 的站放 2 台；場地太小時放不下的會被標示", () => {
    const c = preset("breakfast");
    c.stations[2] = { ...c.stations[2], equipment: 2 };
    expect(suggestLayout(c, 600, 400).layout.items.filter((it) => it.stationId === c.stations[2].id)).toHaveLength(2);
    const tiny = suggestLayout(c, 150, 150);
    expect(tiny.overflow).toBeGreaterThan(0);
    expect(analyzeLayout(tiny.layout, c).issues.some((x) => x.kind === "overlap")).toBe(true);
  });

  it("偵測重疊、超出場地、走道過窄，旋轉會交換寬深", () => {
    const c = preset("breakfast");
    const base = { type: "custom", w: 100, d: 50, rot: 0 as const, stationId: null };
    const l: FloorLayout = {
      widthCm: 300,
      depthCm: 300,
      aisleCm: 90,
      items: [
        { ...base, id: "a", name: "A", x: 0, y: 0 },
        { ...base, id: "b", name: "B", x: 50, y: 20 }, // 和 A 重疊
        { ...base, id: "c", name: "C", x: 250, y: 0 }, // 超出右牆
        { ...base, id: "d", name: "D", x: 0, y: 100 }, // 和 A 面對面，間距 50（< 90）
      ],
    };
    const kinds = analyzeLayout(l, c).issues.map((x) => `${x.kind}:${x.ids.join("")}`);
    expect(kinds).toContain("overlap:ab");
    expect(kinds).toContain("outside:c");
    expect(kinds).toContain("narrow:ad");
    expect(rectOf({ ...base, id: "r", name: "R", x: 0, y: 0, rot: 90 })).toEqual({ x1: 0, y1: 0, x2: 50, y2: 100 });
  });

  it("動線距離換算移動秒數（每秒 1 公尺）", () => {
    const c = preset("breakfast");
    const s = c.stations;
    const it = (id: string, st: number, x: number) => ({ id, type: "custom", name: id, w: 100, d: 100, x, y: 0, rot: 0 as const, stationId: s[st].id });
    const l: FloorLayout = { widthCm: 1000, depthCm: 300, aisleCm: 90, items: [it("1", 0, 0), it("2", 1, 300)] };
    const m = analyzeLayout(l, c);
    expect(m.legs[0].distanceCm).toBe(300);
    expect(suggestedMoveSec(m, 0)).toBe(3);
    expect(suggestedMoveSec(m, 1)).toBeNull(); // 第 3 站沒有機具
  });
});
